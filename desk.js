const $ = (id) => document.getElementById(id),
  db = chrome.storage.local
const portals = {
  LinkedIn:
    'https://www.linkedin.com/jobs/search/?keywords=Software%20Engineer&location=Bengaluru%2C%20Karnataka%2C%20India&f_E=1%2C2',
  Naukri: 'https://www.naukri.com/',
  Wellfound: 'https://wellfound.com/location/bangalore',
}
const defaults = {
  first: '',
  last: '',
  email: '',
  phone: '',
  github: '',
  linkedin: '',
  city: '',
  college: '',
  year: '2027',
  introduction: '',
  availability: '',
}
let shownJobs = []
let limit = 10
$('openMore').onclick = () => {
  limit += 10
  draw()
}
let mode = 'open',
  data = {},
  logs = []
function el(tag, text, parent) {
  const e = document.createElement(tag)
  e.textContent = text
  parent.append(e)
  return e
}
function link(p, text, url) {
  const a = el('a', text, p)
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  return a
}
function button(p, text, fn) {
  const b = el('button', text, p)
  b.onclick = fn
  return b
}
function notice(t) {
  $('notice').textContent = t
}
for (const k of ['Introduction', 'Availability'])
  button($('answers'), k, async () => {
    const v = data.profile?.[k.toLowerCase()]?.trim()
    if (!v) {
      focusPanel('setup')
      return notice('Save ' + k + ' in Applicant details first.')
    }
    $('answer').textContent = v
    await navigator.clipboard.writeText(v)
    notice('Copied ' + k)
  })
async function start() {
  const { profile } = await db.get('profile')
  $('setup').open = !profile
  const cleaned = { ...profile }
  for (const [k, v] of Object.entries(defaults)) {
    const input = el('input', '', el('label', k.toUpperCase(), $('fields')))
    input.name = k
    input.value = (profile?.[k] ?? v).trim()
    if (profile && typeof profile[k] === 'string') cleaned[k] = input.value
    input.addEventListener('input', () => {
      const clean = input.value.trimStart()
      if (clean === input.value) return
      const pos = input.selectionStart
      const removed = input.value.length - clean.length
      input.value = clean
      if (pos !== null) input.setSelectionRange(Math.max(0, pos - removed), Math.max(0, pos - removed))
    })
    input.required = !['linkedin', 'github', 'introduction', 'availability'].includes(k)
    input.type = k === 'email' ? 'email' : ['linkedin', 'github'].includes(k) ? 'url' : 'text'
  }
  if (profile && Object.keys(cleaned).some((k) => profile[k] !== cleaned[k]))
    await db.set({ profile: cleaned })
  await render()
  prefsLoad(data.prefs)
  $('searchBox').open = !data.prefs
}
$('profile').onsubmit = async (e) => {
  e.preventDefault()
  const profile = Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()]))
  await db.set({ profile })
  $('setup').open = false
  notice('Saved on this device.')
}
$('update').onclick = () => $('pdf').click()
$('view').onclick = async () => {
  const b = atob(data.pdf.content.split(',')[1])
  const url = URL.createObjectURL(
    new Blob([Uint8Array.from(b, (c) => c.charCodeAt(0))], { type: 'application/pdf' }),
  )
  await chrome.tabs.create({ url })
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
$('remove').onclick = () => {
  if (confirm('Remove the saved PDF from Job desk?')) clearPdf(false)
}
$('pdf').onchange = async () => {
  const f = $('pdf').files[0]
  $('pdf').value = ''
  let update = {}
  if (f) {
    if (f.size > 4194304 || (await f.slice(0, 5).text()) !== '%PDF-')
      return alert('Choose a valid PDF up to 4 MB')
    const reader = new FileReader()
    const content = await new Promise((resolve) => {
      reader.onload = () => resolve(reader.result)
      reader.readAsDataURL(f)
    })
    update.pdf = { revision: crypto.randomUUID(), name: f.name, content, date: day() }
  }
  if (update.pdf) {
    ++analysisId
    showTags([])
    if (data.prefs?.mode === 'resume') update.prefs = { ...data.prefs, tags: [] }
    await db.set(update)
    await render()
    if (prefField('mode').value === 'resume') {
      await analyse()
      notice('Save your refreshed résumé preferences.')
    } else notice('Résumé updated locally.')
  }
}
$('clear').onclick = async () => {
  if (confirm('Remove saved details and PDF? This stops any active queue.')) {
    await clearPdf(true)
    location.reload()
  }
}
$('manual').onsubmit = async (e) => {
  e.preventDefault()
  try {
    const j = Object.fromEntries(new FormData(e.target)),
      u = new URL(j.url)
    j.id = key(j.url)
    j.source = Object.keys(portals).find((k) =>
      [k.toLowerCase() + '.com', 'www.' + k.toLowerCase() + '.com'].includes(u.hostname),
    )
    if (!j.source || u.pathname.length < 4 || !city(j.loc))
      throw Error(
        'Use a LinkedIn, Naukri or Wellfound job link with Bengaluru or Bangalore in the location.',
      )
    if (blocked(j, logs) || data['log:' + j.id]) throw Error('Already tracked')
    await record(j, 'Saved')
    e.target.reset()
    mode = 'saved'
    await render()
  } catch (err) {
    notice(err.message)
  }
}
async function record(j, status) {
  const current = await db.get(null)
  if (
    !applicationDate(j) &&
    blocked(
      j,
      jobHistory(current).filter((x) => x.id !== j.id || applicationDate(x)),
    )
  )
    return notice('Already applied. Check Applications.')
  await db.set({ ['log:' + j.id]: { ...changed(j, status, j.attempt || day()) } })
}
async function render() {
  data = await db.get(null)
  logs = Object.keys(data)
    .filter((k) => k.startsWith('log:'))
    .map((k) => data[k])
  $('file').textContent = data.pdf
    ? data.pdf.name + ' · Updated ' + data.pdf.date + ' IST'
    : 'Choose a PDF up to 4 MB before applying.'
  $('view').disabled = $('remove').disabled = !data.pdf
  $('stats').replaceChildren()
  const today = dailyApplications(logs)
  $('info').textContent =
    'Direct applications today: ' +
    today.filter((j) => !portals[j.source] && j.via !== 'Gmail').length +
    ' · Gmail: ' +
    today.filter((j) => j.via === 'Gmail').length +
    ' · ' +
    (data.checked
      ? new Date(data.checked).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
        ' IST · ' +
        (data.total - data.failed.length) +
        '/' +
        data.total +
        ' feeds reached. ' +
        (data.failed.length === data.total
          ? 'Offline. Matches hidden until a successful refresh. '
          : '') +
        (data.failed.length ? 'Unavailable: ' + data.failed.join(', ') : '')
      : 'Waiting for first scan.')
  draw()
}
function draw() {
  const portalMatches = portalColumns()
  $('mailSync').textContent = data.portalSync ? 'Check Gmail now' : 'Enable Gmail checks'
  $('mailOff').hidden = !data.portalSync
  $('mailState').textContent =
    data.portalMessage ||
    (data.portalSync
      ? 'Last check ' +
        new Date(data.portalLast).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) +
        ' IST · matching receipts only'
      : 'Optional Gmail alerts and confirmation checks are off.')

  for (const m of ['open', 'saved', 'past']) $(m).classList.toggle('active', mode === m)
  const allowed = (j) => !$('work').value || isHybrid(j)
  const matches = [],
    p = data.prefs || {}
  for (const j of freshScan(data) ? [...(data.jobs || [])].sort(newest) : []) {
    const why = reasonsFor(j, p)
    if (
      !supported(j) ||
      !allowed(j) ||
      !withinAge(j, $('age').value) ||
      !why ||
      data['log:' + j.id] ||
      blocked(j, logs) ||
      matches.some((x) => matchJob(x, j))
    )
      continue
    matches.push({ ...j, why })
  }
  matches.sort((a, b) => newest(a, b) || b.why.length - a.why.length || b.score - a.score)
  const rows = (
    mode === 'open'
      ? matches
      : logs.filter((j) =>
          mode === 'saved' ? j.status === 'Saved' && !blocked(j, logs) : j.status !== 'Saved',
        )
  )
    .filter(allowed)
    .filter((j) =>
      (j.company + ' ' + j.title + ' ' + j.loc)
        .toLowerCase()
        .includes($('q').value.trim().toLowerCase()),
    )
  dashboardMetrics([...portalMatches, ...matches])
  const visible = mode === 'open' ? rows.slice(0, limit) : rows
  $('openMore').hidden = mode !== 'open' || visible.length === rows.length
  $('matchStatus').textContent =
    mode === 'open'
      ? visible.length +
        ' of ' +
        rows.length +
        ' matching forms' +
        (rows.length < 10
          ? !freshScan(data)
            ? ' · Refresh to check employer feeds.'
            : ' · Fewer than 10 qualify. Check your filters or try again after the next scan.'
          : '')
      : ''
  shownJobs = visible
  summary()
  $('open').textContent = 'Matches · ' + matches.length
  $('list').replaceChildren()
  if (!rows.length)
    el(
      'section',
      mode === 'open'
        ? 'No matching openings here yet. Try the portal searches above or refresh the employer feeds.'
        : 'No jobs here yet.',
      $('list'),
    )
  for (const j of visible) {
    const a = el('article', '', $('list')),
      d = el('div', '', a),
      tools = el('div', '', a)
    tools.className = 'row'
    el('b', j.company + ' · ' + j.source, d)
    el('h2', j.title, d)
    el(
      'small',
      j.loc +
        (isHybrid(j) ? ' · Hybrid' : '') +
        (j.status ? ' · ' + j.status + ' · ' + (applicationDate(j) || j.date) : ''),
      d,
    )
    el(
      'small',
      (j.posted
        ? 'Posted ' +
          new Date(j.posted).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Kolkata',
          }) +
          ' IST · '
        : 'Posting date unavailable · ') +
        formatPay(j) +
        ' · ' +
        experienceLabel(j) +
        (j.why?.length ? ' · Matches ' + j.why.join(', ') : ''),
      d,
    ).style.display = 'block'
    if (j.note && j.status === 'Saved') el('p', j.note, d)
    queueControls(tools, j)
    if (j.url) link(tools, 'Open ↗', j.url)
    if (!j.status || j.status === 'Saved' || j.status === 'Draft') {
      if (supported(j) && j.status !== 'Draft')
        button(tools, 'Open & autofill', () => launch(j)).className = 'go'
      button(tools, 'Gmail draft', () => compose(j))
    }
    if (applicationDate(j)) {
      const select = el('select', '', tools)
      select.setAttribute('aria-label', 'Application status')
      for (const v of [
        'Confirmed',
        'Screening',
        'Assessment',
        'Interview',
        'Offer',
        'Rejected',
        'Withdrawn',
      ])
        el('option', v, select)
      select.value = j.status
      select.onchange = () => record(j, select.value)
    }
    if (j.status === 'Check receipt')
      button(tools, 'Not submitted', () => record({ ...j, attempt: '' }, 'Saved'))
    if (!j.status) button(tools, 'Save', () => record(j, 'Saved'))
    if (!applicationDate(j))
      button(tools, j.status === 'Draft' ? 'Mark sent' : 'Mark applied', () => {
        if (confirm('Did you send or confirm the application for ' + j.title + ' at ' + j.company + '?'))
          record(j, 'Confirmed')
      })
    if (j.status && !applicationDate(j) && j.status !== 'Check receipt')
      button(tools, 'Remove', () => {
        if (confirm('Remove this saved item?')) db.remove('log:' + j.id)
      })
  }
}
for (const m of ['open', 'saved', 'past'])
  $(m).onclick = () => {
    mode = m
    draw()
  }
$('q').oninput = () => {
  limit = 10
  draw()
}
$('scan').onclick = async () => {
  const b = $('scan')
  b.disabled = true
  b.textContent = 'Searching…'
  try {
    await chrome.runtime.sendMessage('scan')
    await render()
  } finally {
    b.disabled = false
    b.textContent = 'Find openings'
  }
}
$('csv').onclick = () => {
  const cols = ['applied', 'date', 'status', 'source', 'company', 'title', 'loc', 'url']
  const quote = (x) =>
    '"' +
    String(x)
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"'
  const str = [
    cols.join(','),
    ...logs.map((j) =>
      cols.map((k) => quote(k === 'applied' ? applicationDate(j) : j[k] || '')).join(','),
    ),
  ].join('\r\n')
  const a = document.createElement('a')
  a.download = 'Applications-' + day() + '.csv'
  a.href = URL.createObjectURL(new Blob(['\ufeff' + str], { type: 'text/csv' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
chrome.storage.onChanged.addListener((c, area) => {
  if (area === 'local') render()
})
window.addEventListener('DOMContentLoaded', start)
$('age').onchange = () => {
  limit = 10
  selected.clear()
  mode = 'open'
  draw()
}
$('work').onchange = () => {
  limit = 10
  draw()
}
async function launch(j) {
  if (!data.profile || !data.pdf) {
    $('setup').open = true
    return alert('Save Applicant details and a PDF résumé first.')
  }
  const url = new URL(j.url)
  if (!hosts.includes(url.hostname) || url.protocol !== 'https:')
    return alert('Use Open and complete this external form manually.')
  const tab = await chrome.tabs.create({ url: 'about:blank', active: false })
  await chrome.storage.session.set({
    ['fill' + tab.id]: { id: j.id, time: Date.now(), origin: url.origin },
  })
  await chrome.tabs.update(tab.id, { url: j.url, active: true })
}
const mail = $('emailForm'),
  field = (k) => mail.elements.namedItem(k)
let target
function template() {
  const p = data.profile,
    c = field('company').value.trim() || '[Company]',
    t = field('title').value.trim() || '[Role]'
  field('subject').value = 'Application for ' + t + ' at ' + c + ' | ' + p.first + ' ' + p.last
  field('body').value = `Dear ${c} Hiring Team,

I’m applying for the ${t} position in Bengaluru. I’m part of the ${p.year} class at ${p.college}.

${[p.introduction, p.availability].filter(Boolean).join(' ')}
I’ve attached my résumé and would welcome the chance to discuss my work.

Best regards,
${p.first} ${p.last}
${p.phone}
${p.email}
${p.github || ''}`.trim()
}
function compose(j = {}) {
  if (!data.profile) {
    focusPanel('setup')
    return alert('Save your applicant details first.')
  }
  target = j
  mail.reset()
  for (const k of ['company', 'title', 'loc', 'to']) {
    field(k).value = j[k] || ''
    field(k).readOnly = !!j.id && k !== 'to'
  }
  template()
  if (j.message) {
    field('subject').value = j.subject
    field('body').value = j.message
  }
  $('attach').textContent =
    'Send with PDF uses ' +
    (data.pdf?.name || 'a saved résumé (upload one first)') +
    '. For Gmail drafts, click the extension in the compose tab to attach, or attach manually. Check the message and recipient before sending.'
  $('compose').showModal()
}
$('newmail').onclick = () => compose()
$('cancel').onclick = () => $('compose').close()
$('resetText').onclick = template
for (const k of ['company', 'title'])
  field(k).oninput = () => {
    if (!mail.dataset.edited) template()
  }
for (const k of ['subject', 'body']) field(k).oninput = () => (mail.dataset.edited = 'yes')
$('compose').onclose = () => delete mail.dataset.edited
mail.onsubmit = async (e) => {
  e.preventDefault()
  const { company, title, loc, to, subject, body } = Object.fromEntries(new FormData(mail))
  if (!city(loc) || !company.trim() || !title.trim())
    return alert('Check the company, role and Bengaluru location.')
  const id = target.id || 'gmail:' + company.trim().toLowerCase() + '|' + title.trim().toLowerCase()
  const prev = (await db.get('log:' + id))['log:' + id]
  if (blocked({ id, company, title }, logs))
    return alert('Already applied or pending. Check Applications.')
  if (prev && (!target.id || !['Draft', 'Saved'].includes(prev.status)))
    return alert('Already tracked. Check Applications or Shortlist.')
  if (e.submitter === $('sendPdf'))
    return sendGmail({
      ...target,
      id,
      company,
      title,
      loc,
      to,
      subject,
      message: body,
      source: target.source || 'Gmail',
      via: 'Gmail',
    })
  const url =
    'https://mail.google.com/mail/?' +
    new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body })
  await record(
    {
      ...target,
      id,
      company,
      title,
      loc,
      to,
      subject,
      message: body,
      source: target.source || 'Gmail',
      via: 'Gmail',
    },
    'Draft',
  )
  $('compose').close()
  mode = 'past'
  await render()
  const opened = await chrome.tabs.create({ url })
  if (opened?.id)
    await chrome.storage.session.set({ ['draft' + opened.id]: { to, subject, time: Date.now() } })
}
async function workbook() {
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
  const names = Object.keys(portals)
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
$('excel').onclick = async () => {
  try {
    const a = document.createElement('a')
    a.download = 'Job-desk-' + day() + '.xlsx'
    a.href = URL.createObjectURL(
      new Blob([await workbook()], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    )
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  } catch (err) {
    notice('Excel export failed. Try Export CSV. ' + err.message)
  }
}
let handle,
  queue = Promise.resolve(),
  lastModified
function sync() {
  const file = handle
  if (!file) return
  queue = queue
    .then(async () => {
      if (file !== handle) return
      const out = await workbook()
      if ((await file.getFile()).lastModified !== lastModified)
        throw Error('Workbook changed outside Job desk. Start a new workbook.')
      const writer = await file.createWritable()
      await writer.write(out)
      await writer.close()
      lastModified = (await file.getFile()).lastModified
      await db.set({ workbookHash: await digest(out) })
      $('syncInfo').textContent =
        'Synced to ' +
        file.name +
        ' at ' +
        new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }) +
        ' IST. Keep this tab open and edit statuses here.'
    })
    .catch((err) => {
      handle = null
      $('sync').textContent = 'Start Excel sync'
      $('syncInfo').textContent = 'Sync stopped. ' + err.message + ' Your records are still in Job desk.'
    })
}
$('sync').onclick = async () => {
  if (handle) {
    handle = null
    $('sync').textContent = 'Start Excel sync'
    $('syncInfo').textContent = 'Sync stopped.'
    return
  }
  if (!window.showSaveFilePicker) return alert('Use Export Excel in this browser.')
  try {
    const f = await window.showSaveFilePicker({
      suggestedName: 'Bengaluru-applications-' + day() + '-' + Date.now() + '.xlsx',
      types: [
        {
          description: 'Excel',
          accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
        },
      ],
    })
    const current = await f.getFile()
    if (current.size) return alert('Choose a new empty file. Existing workbooks are protected.')
    handle = f
    lastModified = current.lastModified
    $('sync').textContent = 'Stop Excel sync'
    sync()
  } catch (err) {
    if (err.name !== 'AbortError') notice('Use Export Excel. ' + err.message)
  }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && Object.keys(changes).some((k) => k.startsWith('log:'))) sync()
})
async function digest(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
}
$('resumeSync').onclick = async () => {
  if (handle) return alert('Stop the current sync first.')
  try {
    const [f] = await window.showOpenFilePicker({
      multiple: false,
      types: [
        {
          description: 'Excel tracker',
          accept: { 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
        },
      ],
    })
    if ((await f.requestPermission({ mode: 'readwrite' })) !== 'granted') return
    const original = await f.getFile()
    if (
      original.size > 25000000 ||
      (await digest(await original.arrayBuffer())) !== (await db.get('workbookHash')).workbookHash
    )
      return alert('This is not the last unchanged synced file. Start a new file to avoid losing edits.')
    handle = f
    lastModified = original.lastModified
    $('sync').textContent = 'Stop Excel sync'
    sync()
  } catch (e) {
    if (e.name !== 'AbortError') notice('Could not resume. Use Start Excel sync or Export Excel.')
  }
}

let displayedDay = day()
function updateClock() {
  const next = day()
  if (
    next !== displayedDay ||
    (data.checked && !freshScan(data) && shownJobs.length && mode === 'open')
  ) {
    if (next !== displayedDay && handle) sync()
    displayedDay = next
    render()
  }
}
function scheduleDay() {
  const period = 86400000
  setTimeout(
    () => {
      updateClock()
      scheduleDay()
    },
    period - ((Date.now() + 19800000) % period) + 50,
  )
}
scheduleDay()
setInterval(updateClock, 30000)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) updateClock()
})
