const prefForm = $('prefs'),
  prefField = (k) => prefForm.elements.namedItem(k)
function prefsLoad(p = {}) {
  for (const x of prefForm.elements) {
    if (!x.name) continue
    if (x.type === 'checkbox') x.checked = !!p[x.name]
    else x.value = p[x.name] || x.defaultValue || x.options?.[0]?.value || ''
  }
  showTags(p.tags || [])
}
let analysis = [],
  analysisId = 0
function showTags(tags) {
  analysis = tags
  $('skills').textContent = tags.length
    ? 'Detected ' + tags.join(', ') + ' · Suggested roles include ' + suggested(tags).join(', ')
    : 'Choose résumé matching to analyse your saved PDF on this device.'
}
async function analyse() {
  const serial = ++analysisId
  if (!data.pdf) {
    showTags([])
    $('skills').textContent = 'Upload your PDF under My résumé first.'
    return
  }
  $('skills').textContent = 'Reading your résumé locally…'
  try {
    const lib = await import('./pdf.min.mjs')
    lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', location.href).href
    const doc = await lib.getDocument({
      data: Uint8Array.from(atob(data.pdf.content.split(',')[1]), (c) => c.charCodeAt(0)),
      isEvalSupported: false,
      useWorkerFetch: false,
      disableFontFace: true,
    }).promise
    let text = ''
    try {
      for (let i = 1; i <= Math.min(8, doc.numPages); i++)
        text += ' ' + (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ')
    } finally {
      await doc.destroy()
    }
    if (serial !== analysisId) return
    showTags(resumeSkills(text))
    if (!analysis.length)
      $('skills').textContent = 'No recognised skills. Use a text PDF or type your preferred roles.'
  } catch {
    if (serial === analysisId) {
      showTags([])
      $('skills').textContent = 'Could not read that PDF. Try a text PDF or enter roles manually.'
    }
  }
}
$('readPdf').onclick = analyse
prefField('mode').onchange = () => {
  if (prefField('mode').value === 'resume') analyse()
}
prefForm.onsubmit = async (e) => {
  e.preventDefault()
  const p = Object.fromEntries(new FormData(prefForm))
  if (p.max && +p.min > +p.max) return alert('Minimum salary exceeds maximum.')
  if (p.mode === 'resume' && !analysis.length)
    return alert('Read a text PDF first or switch to your own roles.')
  p.tags = analysis
  await db.set({ prefs: p })
  selected.clear()
  mode = 'open'
  await render()
  $('prefResult').textContent = 'Preferences saved · ' + $('open').textContent
}
$('resetPrefs').onclick = async () => {
  await db.set({ prefs: {} })
  prefsLoad()
  selected.clear()
  mode = 'open'
  await render()
  $('prefResult').textContent = 'Showing all early-career roles.'
}
function portalAddress(name, p) {
  const role =
    (p.mode === 'resume' ? suggested(p.tags || [])[0] : (p.roles || '').split(',')[0])?.trim() ||
    'Software Developer'
  const keyword = role + (p.kind === 'internships' ? ' Intern' : '')
  if (name === 'LinkedIn')
    return (
      'https://www.linkedin.com/jobs/search/?' +
      new URLSearchParams({
        keywords: keyword,
        sortBy: 'DD',
        ...($('age').value ? { f_TPR: 'r' + Number($('age').value) * 3600 } : {}),
        location: 'Bengaluru, Karnataka, India',
        f_E: p.kind === 'internships' ? '1' : p.kind === 'jobs' ? '2' : '1,2',
        ...($('work').value ? { f_WT: '3' } : {}),
      })
    )
  if (name === 'Naukri')
    return (
      'https://www.naukri.com/' +
      normalized(keyword).replaceAll(' ', '-') +
      '-jobs-in-bangalore?experience=0&sort=date' +
      ($('age').value ? '&jobAge=' + Number($('age').value) / 24 : '')
    )
  return portals[name]
}
function portalColumns() {
  $('stats').replaceChildren()
  for (const name of ['LinkedIn', 'Naukri', 'Wellfound']) {
    const col = el('section', '', $('stats')),
      p = data.prefs || {}
    col.dataset.portal = name
    const today = dailyApplications(logs).filter((j) => j.source === name)
    const all = logs.filter((j) => j.source === name)
    const top = el('div', '', col)
    top.className = 'portalTop'
    link(top, name + ' ↗', portalAddress(name, p))
    el('b', today.length + ' / 10', top)
    const saved = all.filter((j) => j.status === 'Saved' && !blocked(j, logs))
    const applied = all
      .filter(applicationDate)
      .sort((a, b) => applicationDate(b).localeCompare(applicationDate(a)))
    const alerts = (data.alerts || []).filter(
      (j) =>
        j.source === name &&
        j.date === day() &&
        !$('age').value &&
        !blocked(j, logs) &&
        !all.some((l) => matchJob(l, j)) &&
        reasonsFor(j, p) &&
        (!$('work').value || isHybrid(j)),
    )
    const meter = el('progress', '', col)
    meter.max = 10
    meter.value = today.length
    meter.setAttribute('aria-label', name + ' daily goal')
    el(
      'small',
      alerts.length + ' from alerts · ' + saved.length + ' saved · ' + applied.length + ' applied',
      col,
    )
    const entries = el('div', '', col)
    entries.className = 'portalRows'
    for (const j of [...alerts, ...saved, ...applied]) {
      const line = el('div', '', entries)
      line.className = 'portalJob'
      if (j.url) link(line, j.title, j.url)
      else el('strong', j.title, line)
      if (applicationDate(j)) line.classList.add('applied')
      el(
        'small',
        j.company +
          ' · ' +
          (applicationDate(j)
            ? '✓ ' + j.status + ' ' + applicationDate(j)
            : j.status || 'Email lead · verify on portal'),
        line,
      )
      if (!j.status) button(line, 'Save', () => record(j, 'Saved'))
      if (!applicationDate(j))
        button(line, '✓ Applied', () => {
          if (confirm('Confirm submission to ' + j.company + '?')) record(j, 'Confirmed')
        })
    }
    if (!entries.children.length)
      el('p', 'Search above, save listings or import matching Gmail alerts.', entries)
  }
}
async function clearPdf(profile) {
  ++analysisId
  showTags([])
  if (data.prefs) await db.set({ prefs: { ...data.prefs, tags: [] } })
  await db.remove(
    profile ? ['profile', 'pdf', 'portalSync', 'alerts', 'portalLast', 'portalMessage'] : ['pdf'],
  )
}
$('mailSync').onclick = async () => {
  if (!data.profile) return alert('Save your applicant details first.')
  if (
    !data.portalSync &&
    !confirm(
      'Optional Gmail check. Google grants read-only access to your entire mailbox. Job desk searches the last 14 days for LinkedIn, Naukri and Wellfound mail (up to 60 messages). It saves matching job fields and status locally. Run now and hourly while Chrome is active?',
    )
  )
    return
  $('mailSync').disabled = true
  $('mailState').textContent = 'Checking portal mail…'
  try {
    const r = await chrome.runtime.sendMessage('portalSync')
    await render()
    if (r?.error) $('mailState').textContent = r.error
  } finally {
    $('mailSync').disabled = false
  }
}
$('mailOff').onclick = async () => {
  await db.remove(['portalSync', 'alerts', 'portalLast', 'portalMessage'])
  notice('Checks stopped. To revoke Google permissions, use your Google Account connections page.')
}
function focusPanel(id) {
  const target = $(id)
  if (target.tagName === 'DETAILS') target.open = true
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
$('addJob').onclick = () => focusPanel('tracking')
$('settings').onclick = () => {
  $('setup').open = true
  focusPanel('resumePanel')
}
$('goTracker').onclick = () => {
  $('gmailSettings').open = true
  focusPanel('gmailSettings')
}
$('editPrefs').onclick = () => focusPanel('searchBox')
function dashboardMetrics(matches) {
  const p = data.prefs || {},
    labels = p.mode === 'resume' ? suggested(p.tags || []).join(', ') : p.roles
  $('brief').textContent =
    (labels || 'All early-career roles') +
    '  ·  ' +
    (p.kind === 'jobs' ? 'Jobs' : p.kind === 'internships' ? 'Internships' : 'Jobs & internships') +
    (p.min || p.max ? '  ·  ₹' + (p.min || '0') + '–' + (p.max || 'any') + ' LPA' : '')
  $('metrics').replaceChildren()
  const counts = [
    ['Matches', matches.length],
    ['Saved', logs.filter((j) => j.status === 'Saved' && !blocked(j, logs)).length],
    ['Applied today', dailyApplications(logs).length],
    [
      'In progress',
      logs.filter((j) => ['Interview', 'Screening', 'Assessment'].includes(j.status)).length,
    ],
  ]
  for (const [label, count] of counts) {
    const tile = el('div', '', $('metrics'))
    el('small', label, tile)
    el('strong', String(count).padStart(2, '0'), tile)
  }
}
