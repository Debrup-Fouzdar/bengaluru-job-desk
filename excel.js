async function workbook(db = chrome.storage.local) {
  const rows = Object.entries(await db.get(null))
    .filter(([k]) => k.startsWith('log:'))
    .map(([, j]) => j)
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('Applications', { views: [{ state: 'frozen', ySplit: 1 }] })
  const header = [
    'Company',
    'Role',
    'Applied on (IST)',
    'Status',
    'Updated (IST)',
    'Source',
    'Method',
    'Location',
    'Work mode',
    'Job link',
    'Recruiter email',
    'Résumé',
    'Notes',
    'Salary',
  ]
  sheet.addRow(header)
  const dateCell = (d) => (d ? new Date(d + 'T00:00:00Z') : '')
  for (const j of rows) {
    const row = sheet.addRow([
      j.company,
      j.title,
      dateCell(applicationDate(j)),
      j.status,
      dateCell(j.date),
      j.source,
      j.via || 'Portal / form',
      j.loc,
      isHybrid(j) ? 'Hybrid' : String(j.workplace || 'Unspecified'),
      j.url || '',
      j.to || '',
      j.resume || '',
      j.note || '',
      formatPay(j),
    ])
    row.height = 30
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', wrapText: true }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: row.number % 2 ? 'FFFFFFFF' : 'FFEFF6F6' },
      }
    })
    row.getCell(4).font = { bold: true, color: { argb: applicationDate(j) ? 'FF086855' : 'FF994821' } }
  }
  sheet.autoFilter = 'A1:N' + Math.max(1, rows.length + 1)
  ;[24, 38, 19, 21, 19, 18, 18, 28, 20, 52, 36, 30, 42, 25].forEach(
    (w, i) => (sheet.getColumn(i + 1).width = w),
  )
  for (const i of [3, 5]) sheet.getColumn(i).numFmt = 'dd mmm yyyy'
  sheet.getRow(1).height = 26
  sheet.getRow(1).eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF153443' } }
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.alignment = { vertical: 'middle' }
  })
  const daily = book.addWorksheet('Daily progress', { views: [{ state: 'frozen', ySplit: 1 }] })
  const names = ['LinkedIn', 'Naukri', 'Wellfound']
  daily.addRow(['Date (IST)', ...names, 'Other', 'Total', 'Goals met'])
  const days = [...new Set([day(), ...rows.map(applicationDate).filter(Boolean)])].sort().reverse()
  for (const date of days) {
    const submitted = rows.filter((j) => applicationDate(j) === date)
    const counts = names.map((name) => submitted.filter((j) => j.source === name).length)
    const other = submitted.filter((j) => !names.includes(j.source)).length
    const row = daily.addRow([
      dateCell(date),
      ...counts,
      other,
      submitted.length,
      counts.filter((n) => n >= 10).length + ' / 3',
    ])
    row.height = 23
    counts.forEach((n, i) => {
      if (n >= 10) row.getCell(i + 2).font = { bold: true, color: { argb: 'FF086855' } }
    })
  }
  daily.getColumn(1).numFmt = 'dd mmm yyyy'
  daily.columns.forEach((c) => (c.width = 18))
  daily.getRow(1).height = 26
  daily.getRow(1).eachCell((c) => {
    c.style = { ...sheet.getRow(1).getCell(1).style }
  })
  return book.xlsx.writeBuffer()
}
async function digest(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}

// FileSystemFileHandle is structured-cloneable in IndexedDB, unlike chrome.storage.
async function excelHandle(action = 'read', file) {
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open('job-desk-excel', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('handles')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction('handles', action === 'read' ? 'readonly' : 'readwrite')
      const store = tx.objectStore('handles')
      const request =
        action === 'read'
          ? store.get('tracker')
          : action === 'stop'
            ? store.delete('tracker')
            : store.put(file, 'tracker')
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    database.close()
  }
}
const excelLock = (fn) => navigator.locks.request('job-desk-excel', fn)
async function stopExcel() {
  return excelLock(async () => {
    await chrome.storage.local.set({
      excelEnabled: false,
      excelMessage: 'Sync stopped. Your workbook stays on disk.',
    })
    await excelHandle('stop')
  })
}
async function connectExcel(file, expected) {
  await excelLock(async () => {
    await excelHandle('store', file)
    await chrome.storage.local.set({
      excelEnabled: true,
      workbookHash: expected,
      excelMessage: 'Updating ' + file.name + '…',
    })
  })
  await syncExcel()
}
function syncExcel() {
  return excelLock(async () => {
    const db = chrome.storage.local
    const state = await db.get(['excelEnabled', 'workbookHash'])
    if (!state.excelEnabled) return
    try {
      const file = await excelHandle()
      if (
        !file ||
        (file.queryPermission && (await file.queryPermission({ mode: 'readwrite' })) !== 'granted')
      )
        throw Error('File access expired.')
      const output = await workbook()
      const hash = await digest(output)
      const current = await file.getFile()
      if (
        current.size > 25000000 ||
        (state.workbookHash
          ? (await digest(await current.arrayBuffer())) !== state.workbookHash
          : current.size !== 0)
      )
        throw Error('Workbook edited outside Job Desk. Start a new file.')
      const writer = await file.createWritable()
      try {
        await writer.write(output)
        await writer.close()
      } catch (e) {
        await writer.abort().catch(() => {})
        throw e
      }
      await db.set({
        workbookHash: hash,
        excelMessage:
          'Auto-sync on · ' +
          file.name +
          ' · ' +
          new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
          ' IST. Edit statuses here.',
      })
    } catch (err) {
      await db.set({
        excelEnabled: false,
        excelMessage:
          'Excel paused. ' +
          err.message +
          ' Records are safe here. Close Excel and resume sync or choose a new file.',
      })
      await excelHandle('stop').catch(() => {})
    }
  })
}
if (typeof document === 'undefined') {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((k) => k.startsWith('log:'))) syncExcel()
  })
  chrome.runtime.onStartup.addListener(() => syncExcel())
  chrome.runtime.onInstalled.addListener(() => syncExcel())
}
