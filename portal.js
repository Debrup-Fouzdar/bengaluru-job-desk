// Runs on the current tab only after the user chooses Import. No navigation or background access.
function readCards(source) {
  const domain = source.toLowerCase() + '.com'
  if (location.protocol !== 'https:' || location.hostname.replace(/^www\./, '') !== domain) return []
  const path = {
    LinkedIn: /^\/jobs\/view\/(?:[^/]*-)?\d{6,}\/?$/,
    Naukri: /^\/job-listings-.+-\d{8,}\/?$/,
    Wellfound: /^\/jobs\/\d+(?:-[^/]*)?\/?$/,
  }[source]
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim()
  const visible = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
  const read = (root, selector) =>
    clean(
      [...root.querySelectorAll(selector)].find((el) => visible(el) && clean(el.innerText))?.innerText,
    )
  const seen = new Map()
  for (const a of document.querySelectorAll('a[href]')) {
    if (!visible(a)) continue
    let u
    try {
      u = new URL(a.href)
    } catch {
      continue
    }
    if (
      u.protocol !== 'https:' ||
      u.hostname.replace(/^www\./, '') !== domain ||
      u.port ||
      u.username ||
      u.password ||
      !path.test(u.pathname)
    )
      continue
    const url = u.origin + u.pathname
    const title =
      read(a, 'strong,[aria-hidden="true"]') || clean(a.innerText.split('\n')[0]) || clean(a.title)
    if (!title || title.length > 150 || /^(apply|view job|save|more|details)$/i.test(title)) continue
    // Start at the link so the selected LinkedIn detail pane can be read without a list item.
    let card = a.parentElement
    let singleRow = null
    for (let i = 0; card && i < 10; i++, card = card.parentElement) {
      if (card === document.body || card.innerText.length > 6000) break
      const links = [...card.querySelectorAll('a[href]')].filter((e) => path.test(e.pathname))
      const grouped = links.some((e) => e.pathname !== u.pathname)
      if (grouped && source !== 'Wellfound') break
      if (!grouped) singleRow = card
      // A Wellfound employer can have several roles. Take the company from the group
      // and only that role's location, seniority and age from its own row.
      const detail = grouped ? singleRow : card
      if (!detail) break
      const text = detail.innerText
      if (!/\b(bengaluru|bangalore)\b/i.test(text)) continue
      const companies = new Set(
        [...card.querySelectorAll('a[href*="/company/"]')].map((e) => e.pathname),
      )
      if (companies.size > 1) break
      const company = read(
        card,
        '.artdeco-entity-lockup__subtitle,.job-card-container__primary-description,.base-search-card__subtitle,.comp-name,.companyInfo a,.company-name,a[href*="/company/"],a[href*="/companies/"],[data-testid="company-name"],[class*="companyName"]',
      )
      if (!company || company === title || company.length > 120) continue
      const loc =
        read(
          detail,
          '.job-search-card__location,.job-card-container__metadata-wrapper,.artdeco-entity-lockup__caption,.locWdth,.location,[data-testid="location"],[class*="location"]',
        ) ||
        text
          .split('\n')
          .find(
            (l) => /\b(bengaluru|bangalore)\b/i.test(l) && !l.includes(company) && !l.includes(title),
          )
      if (!loc || loc.length > 200 || !/\b(bengaluru|bangalore)\b/i.test(loc)) continue
      const time = detail.querySelector('time[datetime]')?.getAttribute('datetime')
      seen.set(url, { url, title, company, loc: clean(loc), time, text: text.slice(0, 2300) })
      break
    }
    if (seen.size >= 100) break
  }
  return [...seen.values()]
}
function parseCard(row, source, now = Date.now()) {
  const { url, title, company, loc, text, time } = row
  const id = key(url)
  if (new URL(url).hostname.replace(/^www\./, '') !== source.toLowerCase() + '.com' || !city(loc)) return
  if (
    /\b(no longer accepting|applications? closed|expired|position filled|job closed|already applied)\b|^\s*(?:applied|application sent)\b/im.test(
      text,
    )
  )
    return
  const minMonths = experienceMonths(title + '\n' + text)
  const entrySignal =
    /\b(interns?|internships?|freshers?|entry.level|new grad(?:uate)?|graduate trainee|trainee|apprentice|campus hire)\b/i.test(
      text,
    )
  const junior = entrySignal || minMonths !== null
  const job = parseJob(
    {
      title,
      absolute_url: url,
      location: { name: loc },
      categories: {
        commitment: /(?:^|\n)\s*internship\s*(?:\n|$)/i.test(text)
          ? 'Internship'
          : junior
            ? 'fresher'
            : '',
      },
    },
    company,
    'portal',
  )
  if (!job) return
  if (/\bhybrid\b/i.test(text) && !/\b(?:not|non|no)[ -]hybrid\b/i.test(text)) job.workplace = 'Hybrid'
  const ago = text.match(/\b(\d+)\s*(minute|min|hour|hr|day|week|mo(?:nth)?|h|d|w)s?\s+ago\b/i)
  const units = {
    minute: 60,
    min: 60,
    hour: 3600,
    hr: 3600,
    h: 3600,
    day: 86400,
    d: 86400,
    week: 604800,
    w: 604800,
    mo: 2592000,
    month: 2592000,
  }
  const posted =
    publication({ datePosted: time }, now) ||
    (ago ? now - Number(ago[1]) * units[ago[2].toLowerCase()] * 1000 : null)
  const pay = text
    .replaceAll(',', '')
    .match(
      /(?:₹|INR|Rs\.?)?\s*(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(?:LPA|Lacs? P\.A|lakhs? per annum)\b/i,
    )
  if (pay && +pay[1] > 0 && +pay[2] >= +pay[1]) job.pay = [+pay[1] * 100000, +pay[2] * 100000]
  return {
    ...job,
    minMonths,
    entrySignal,
    id,
    source,
    posted,
    approximate: !!ago && !time,
    imported: now,
  }
}
function portalPicks(rows, logs, prefs, hours, hybrid, now = Date.now()) {
  const picks = []
  for (const job of [...rows].sort(newest)) {
    if (job.imported ? now - job.imported >= 86400000 : job.date !== day(now)) continue
    if (!withinAge(job, hours, now) || (hybrid && !isHybrid(job)) || !reasonsFor(job, prefs)) continue
    if (blocked(job, logs) || logs.some((l) => matchJob(l, job)) || picks.some((l) => matchJob(l, job)))
      continue
    picks.push(job)
  }
  return picks
}

// Only runs on an explicit popup action. Keep the original display rules for undo and reimport.
function filterWellfound(allowed) {
  if (
    !/^https:\/\/(www\.)?wellfound\.com\/(location|role|jobs)(\/|$)/.test(location.href) ||
    /^\/jobs\/\d/.test(location.pathname)
  )
    return
  window.jobDeskUndo?.()
  if (!allowed) return
  const keep = new Set(allowed)
  const links = [...document.querySelectorAll('a[href*="/jobs/"]')].filter(
    (a) => /^\/jobs\/\d+/.test(a.pathname) && a.getClientRects().length,
  )
  const hidden = new Map()
  for (const a of links) {
    if (keep.has(a.pathname)) continue
    let row = null
    for (let node = a.parentElement; node && node !== document.body; node = node.parentElement) {
      if (
        node.querySelector('a[href*="/company/"]') ||
        [...node.querySelectorAll('a[href*="/jobs/"]')].some((b) => b.pathname !== a.pathname)
      )
        break
      row = node
    }
    if (row && !hidden.has(row)) {
      hidden.set(row, [row.style.display, row.style.getPropertyPriority('display')])
      row.style.setProperty('display', 'none', 'important')
    }
  }
  if (!hidden.size) return
  const undo = document.createElement('button')
  undo.type = 'button'
  undo.textContent = 'Job Desk · ' + hidden.size + ' hidden · Show all'
  undo.style.cssText =
    'position:fixed;bottom:12px;left:12px;z-index:2147483647;padding:10px 14px;border-radius:12px;background:#102033;color:white;cursor:pointer'
  window.jobDeskUndo = () => {
    for (const [node, style] of hidden) node.style.setProperty('display', ...style)
    undo.remove()
    delete window.jobDeskUndo
  }
  undo.onclick = window.jobDeskUndo
  document.body.append(undo)
}
