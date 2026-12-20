const prefForm = $('prefs'),
  prefField = (k) => prefForm.elements.namedItem(k)
let manualTerms = ''
function prefsLoad(p = {}) {
  ++analysisId
  manualTerms = p.roles || ''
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
  const resume = prefField('mode').value === 'resume'
  const field = prefField('roles')
  $('rolesLabel').textContent = resume ? 'Roles & skills from your résumé' : 'Roles, separated by commas'
  field.readOnly = resume
  field.placeholder = resume
    ? 'Upload a text PDF to suggest roles and skills'
    : 'Frontend, Java, QA · blank for all'
  if (resume) field.value = resumeTerms(tags).join(', ')
  $('skills').textContent = tags.length
    ? 'Detected ' + tags.join(', ') + ' · Switch to My roles to enter your own list.'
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
  if (prefField('mode').value === 'resume') {
    manualTerms = prefField('roles').value
    showTags([])
    analyse()
  } else {
    ++analysisId
    prefField('roles').value = manualTerms
    showTags(analysis)
  }
}
prefForm.onsubmit = async (e) => {
  e.preventDefault()
  const p = Object.fromEntries(new FormData(prefForm))
  if (p.max && +p.min > +p.max) return alert('Minimum salary exceeds maximum.')
  if (p.mode === 'resume' && !analysis.length)
    return alert('Read a text PDF first or switch to your own roles.')
  if (p.mode === 'resume') p.roles = manualTerms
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
  const internship = p.kind === 'internships' || (p.kind !== 'jobs' && !Number(p.experience))
  const baseRole = role.replace(/\s+(intern(ship)?|fresher)$/i, '')
  const keyword = [
    baseRole,
    internship ? 'Intern' : Number(p.experience) ? 'Junior' : 'Fresher',
    'Bengaluru',
  ].join(' ')
  if (name === 'LinkedIn')
    return (
      'https://www.linkedin.com/jobs/search-results/?' +
      new URLSearchParams({
        keywords: keyword,
        sortBy: 'DD',
        ...($('age').value ? { f_TPR: 'r' + Number($('age').value) * 3600 } : {}),
        location: 'Bengaluru, Karnataka, India',
        f_E: internship ? '1' : '2',
        ...($('work').value ? { f_WT: '3' } : {}),
      })
    )
  if (name === 'Naukri') {
    // Campus uses explicit keyword, location and product flags for direct page loads.
    const internship = p.kind === 'internships'
    const base = normalized(role).replace(/\s+intern(ship)?$/, '') || 'software developer'
    const query = base + (internship ? ' internship' : '')
    const slug = query.replaceAll(' ', '-')
    return (
      'https://www.naukri.com/' +
      slug +
      '-jobs-in-bangalore?k=' +
      encodeURIComponent(query) +
      '&l=bangalore&experience=' +
      Math.floor(Number(p.experience || 0)) +
      '&qproductJobSource=2' +
      (internship ? '&qinternshipFlag=true' : '') +
      '&naukriCampus=true'
    )
  }
  if (name === 'Wellfound') {
    const slug = [
      [/backend|back.end/i, 'backend-engineer'],
      [/data analyst/i, 'data-analyst'],
      [/^qa/i, 'qa-engineer'],
      [/machine learning/i, 'machine-learning-engineer'],
      [/software engineer/i, 'software-engineer'],
    ].find(([pattern]) => pattern.test(role))?.[1]
    return 'https://wellfound.com/role/l/' + (slug || 'software-engineer') + '/bangalore#jobdesk-filter'
  }
  return portals[name]
}
const activePortalIds = new Set()
let previousOnly = false
function nextPortalBatch() {
  activePortalIds.clear()
  previousOnly = false
}
$('freshPortals').onclick = async () => {
  nextPortalBatch()
  await render()
}
$('previousPortals').onclick = () => {
  previousOnly = !previousOnly
  draw()
}
function portalColumns() {
  const pendingSeen = {}
  $('previousPortals').textContent = previousOnly ? 'Back to new jobs' : 'Previously shown'

  const displayed = []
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
    el('b', today.length + ' / 10 applied', top)
    if (name === 'LinkedIn' && (!p.kind || p.kind === 'both')) {
      link(col, 'Internships ↗', portalAddress(name, { ...p, kind: 'internships' }))
      link(col, 'Entry-level jobs ↗', portalAddress(name, { ...p, kind: 'jobs' }))
    }
    if (name === 'Wellfound')
      el(
        'small',
        'Job Desk filters loaded roles. Click the extension to import. Experience: ' +
          (p.experience || 0) +
          ' yr.',
        col,
      )
    if (
      name === 'Wellfound' &&
      chrome.runtime?.getManifest &&
      !chrome.runtime.getManifest().content_scripts?.some((c) => c.js.includes('wellfound.js'))
    ) {
      el(
        'small',
        'Your old manifest needs the Wellfound filter. Replace manifest.json with the file below and reload.',
        col,
      )
      button(col, 'Download updated manifest', downloadManifest)
    }
    const saved = all.filter((j) => j.status === 'Saved' && !blocked(j, logs))
    const applied = all
      .filter(applicationDate)
      .sort((a, b) => applicationDate(b).localeCompare(applicationDate(a)))
    const pool = [
      ...(data['cards:' + name] || []),
      ...(data.alerts || []).filter((j) => j.source === name),
    ]
    const eligible = portalPicks(pool, logs, p, $('age').value, $('work').value).filter((job) => {
      if (displayed.some((other) => matchJob(job, other))) return false
      if (previousOnly) return wasShown(job, data) && !activePortalIds.has(job.id)
      return activePortalIds.has(job.id) || !wasShown(job, data)
    })
    const alerts = eligible.slice(0, 10)
    displayed.push(...alerts)
    if (!previousOnly)
      for (const job of alerts) {
        activePortalIds.add(job.id)
        for (const k of portalKeys(job)) if (!data[k]) pendingSeen[k] = true
      }
    el(
      'small',
      alerts.length +
        ' / 10 matches' +
        (eligible.length > 10 ? ' · ' + (eligible.length - 10) + ' more in reserve' : ''),
      col,
    ).className = 'portalCount'
    if (alerts.length < 10) {
      el(
        'small',
        pool.length
          ? 'Only ' + eligible.length + ' qualify. Import more results or check filters.'
          : 'Import results from a search page to get started.',
        col,
      )
    }
    const meter = el('progress', '', col)
    meter.max = 10
    meter.value = today.length
    meter.setAttribute('aria-label', name + ' daily goal')
    el('small', saved.length + ' saved · ' + applied.length + ' applied', col)
    const entries = el('div', '', col)
    entries.className = 'portalRows'
    const history = el('details', '', col)
    el('summary', 'Tracked jobs (' + (saved.length + applied.length) + ')', history)
    const past = el('div', '', history)
    past.className = 'portalRows'
    history.hidden = !saved.length && !applied.length
    for (const j of [...alerts, ...saved, ...applied]) {
      const line = el('div', '', j.status ? past : entries)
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
            : j.status ||
              (j.imported
                ? j.loc +
                  ' · ' +
                  (j.posted
                    ? (j.approximate ? 'Around ' : 'Posted ') +
                      new Date(j.posted).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
                    : 'Undated') +
                  ' · ' +
                  formatPay(j) +
                  ' · ' +
                  experienceLabel(j)
                : 'Email lead · verify on portal')),
        line,
      )
      if (!j.status) button(line, 'Save', () => record(j, 'Saved'))
      if (!applicationDate(j))
        button(line, '✓ Applied', () => {
          if (confirm('Confirm submission to ' + j.company + '?')) record(j, 'Confirmed')
        })
    }
    if (name === 'Naukri' && (!p.kind || p.kind === 'both')) {
      link(col, 'Search internships ↗', portalAddress(name, { ...p, kind: 'internships' })).className =
        'more'
    } else link(col, 'Find more on ' + name + ' ↗', portalAddress(name, p)).className = 'more'
  }
  if (Object.keys(pendingSeen).length) {
    Object.assign(data, pendingSeen)
    db.set(pendingSeen).catch(() => notice('Could not save seen jobs. Check Chrome storage.'))
  }
  return displayed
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

// Carry over local Gmail settings without sending them anywhere.
function downloadManifest() {
  const manifest = chrome.runtime.getManifest()
  manifest.version = '2.1.5'
  manifest.content_scripts ??= []
  manifest.content_scripts.push({
    matches: ['https://wellfound.com/role/l/*/bangalore*'],
    js: ['core.js', 'portal.js', 'wellfound.js'],
  })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }),
  )
  link.download = 'manifest.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
