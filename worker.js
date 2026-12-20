let chain = Promise.resolve()
function serialize(fn) {
  const result = chain.then(fn)
  chain = result.catch(() => {})
  return result
}
importScripts('core.js', 'inbox.js', 'exceljs.min.js', 'excel.js')
let pending
async function boardJobs(site, slug, company) {
  const lev = site === 'lever'
  const res = await fetch(
    lev
      ? 'https://api.lever.co/v0/postings/' + slug + '?mode=json'
      : 'https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs?pay_transparency=true&content=true',
    { signal: AbortSignal.timeout(13000), credentials: 'omit', cache: 'no-store', redirect: 'error' },
  )
  if (!res.ok) throw Error('Board unavailable')
  const data = await res.json()
  const jobs = []
  for (const raw of lev ? data : data.jobs) {
    try {
      if (!openPosting(raw)) continue
      const j = parseJob(raw, company, site)
      if (j && hosts.includes(new URL(j.url).hostname)) jobs.push({ ...j, posted: publication(raw) })
    } catch {
      /* Ignore malformed postings without discarding the board. */
    }
  }
  return jobs
}
async function stillListed(job) {
  const site = job.source === 'Lever' ? 'lever' : 'greenhouse'
  const slug = Object.keys(sources[site]).find((k) => sources[site][k] === job.company)
  if (!slug) return false
  try {
    const list = await boardJobs(site, slug, job.company)
    return list.some(
      (j) =>
        j.id === job.id &&
        j.url === job.url &&
        j.title === job.title &&
        j.loc === job.loc &&
        JSON.stringify(j.pay) === JSON.stringify(job.pay),
    )
  } catch {
    return false
  }
}
async function scan() {
  const jobs = new Map(),
    failed = [],
    list = []
  for (const [site, boards] of Object.entries(sources))
    for (const [slug, company] of Object.entries(boards)) list.push({ site, slug, company })
  const total = list.length
  async function run() {
    while (list.length) {
      const { site, slug, company } = list.shift()
      try {
        for (const j of await boardJobs(site, slug, company)) jobs.set(j.id, j)
      } catch {
        failed.push(company)
      }
    }
  }
  await Promise.all(Array.from({ length: 5 }, run))
  const result = { failed, total, checked: Date.now() }
  result.jobs = [...jobs.values()].sort((a, b) => b.score - a.score)
  await chrome.storage.local.set(result)
}
function refresh() {
  return (pending ??= scan().finally(() => (pending = null)))
}
chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create('jobs', { periodInMinutes: 15 })
  refresh()
  chrome.tabs.create({ url: 'desk.html' })
})
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'jobs') refresh()
})
let importing
function syncPortals(interactive) {
  return (importing ??= importPortalMail(interactive).finally(() => {
    importing = null
  }))
}
chrome.runtime.onInstalled.addListener(() => chrome.alarms.create('portalMail', { periodInMinutes: 60 }))
chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name === 'portalMail' && (await chrome.storage.local.get('portalSync')).portalSync)
    syncPortals(false).catch(() =>
      chrome.storage.local.set({
        portalMessage: 'Gmail checks paused. Click Check Gmail now to reconnect.',
      }),
    )
})
chrome.runtime.onMessage.addListener((m, s, reply) => {
  if (m === 'portalSync' && s.url === chrome.runtime.getURL('desk.html')) {
    syncPortals(true).then(
      () => reply({ ok: true }),
      (e) => reply({ error: e.message }),
    )
    return true
  }
  if (['waiting', 'answered'].includes(m?.type) && s.tab && s.frameId === 0) {
    serialize(async () => {
      const k = 'fill' + s.tab.id,
        session = chrome.storage.session,
        t = (await session.get(k))[k]
      if (
        !t ||
        !t.used ||
        t.submitted ||
        key(s.url) !== t.id ||
        (t.run && !(await session.get(t.run))[t.run])
      )
        return false
      await session.set({
        [k]: { ...t, waiting: m.type === 'waiting' ? m.text : '', stop: m.action === 'stop' },
      })
      if (m.type === 'waiting') await chrome.tabs.update(s.tab.id, { active: true })
      return true
    }).then(reply, () => reply(false))
    return true
  }
  if (m === 'scan') {
    refresh().then(
      () => reply('done'),
      () => reply('failed'),
    )
    return true
  }
  if (m?.type === 'report' && s.tab && s.frameId === 0) {
    const k = 'fill' + s.tab.id
    serialize(async () => {
      const t = (await chrome.storage.session.get(k))[k]
      if (t && !t.submitted && t.id === key(s.url))
        await chrome.storage.session.set({ [k]: { ...t, done: String(m.text).slice(0, 250) } })
    }).then(
      () => reply(true),
      () => reply(false),
    )
    return true
  }
  if (!s.tab || s.frameId !== 0 || !['prepare', 'begin', 'submitted', 'receipt'].includes(m)) return
  serialize(() => handle(m, s)).then(
    (v) => reply(v || null),
    () => reply(null),
  )
  return true
})
async function handle(m, s) {
  const token = 'fill' + s.tab.id,
    session = chrome.storage.session,
    db = chrome.storage.local
  const a = (await session.get(token))[token],
    url = new URL(s.url)
  if (!a || a.origin !== url.origin || !hosts.includes(url.hostname) || Date.now() - a.time > 3600000)
    return
  const log = 'log:' + a.id
  const state = await db.get(null)
  const prev = state[log]
  if (prev && !['Saved', 'Check receipt'].includes(prev.status)) return
  if (m === 'receipt') {
    const path = new URL(a.id).pathname
    if (
      !a.submitted ||
      Date.now() - a.submitted > 300000 ||
      !(url.pathname === path || url.pathname.startsWith(path + '/'))
    )
      return
    if (prev?.status !== 'Check receipt') return
    await db.set({ [log]: changed(prev, 'Confirmed', day(a.submitted)) })
    await session.remove(token)
    return
  }
  if (key(s.url) !== a.id || a.submitted) return
  if (a.run && m !== 'submitted') {
    const grant = (await session.get(a.run))[a.run]
    if (
      !grant ||
      grant.until < Date.now() ||
      grant.signature !==
        JSON.stringify([state.profile, state.pdf?.revision || state.pdf?.date, state.pdf?.name])
    )
      return
  }
  if (m === 'prepare' && a.used) return
  const job = state.jobs?.find((j) => j.id === a.id) || prev
  if (
    !job ||
    blocked(job, jobHistory(state)) ||
    !city(job.loc) ||
    !['Lever', 'Greenhouse'].includes(job.source)
  )
    return
  if (m === 'prepare') {
    if (prev?.status === 'Check receipt' || !state.profile || !state.pdf) return
    if (!(await stillListed(job))) {
      await db.set({ jobs: (await db.get('jobs')).jobs?.filter((x) => x.id !== job.id) || [] })
      await session.set({
        [token]: { ...a, done: 'Could not verify this opening. Refresh the employer feed.' },
      })
      return { unavailable: true }
    }
    const current = await db.get(null)
    if (
      blocked(job, jobHistory(current)) ||
      current.pdf?.revision !== state.pdf.revision ||
      JSON.stringify(current.profile) !== JSON.stringify(state.profile) ||
      !(await session.get(token))[token] ||
      (a.run && !(await session.get(a.run))[a.run])
    )
      return
    if (!prev) await db.set({ [log]: changed(job, 'Saved') })
    await session.set({ [token]: { ...a, used: true } })
    return {
      profile: state.profile,
      pdf: state.pdf,
      auto: !!a.auto,
      label: job.company + ' · ' + job.title,
    }
  }
  if (m === 'begin' && (!a.used || !a.auto)) return
  if ((m === 'submitted' || m === 'begin') && prev?.status === 'Saved') {
    await session.set({ [token]: { ...a, submitted: Date.now() } })
    await db.set({
      [log]: changed({ ...job, resume: state.pdf?.name, attempt: day() }, 'Check receipt'),
    })
    return true
  }
}
chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(['fill' + id, 'draft' + id]))
