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
  const read = (root, selector) => clean([...root.querySelectorAll(selector)].find(visible)?.innerText)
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
    let card =
      a.closest(
        '.job-card-container,.base-card,.srp-jobtuple-wrapper,.jobTuple,article,[data-job-id],[data-job-id-ref],li',
      ) || a.parentElement
    for (let i = 0; card && i < 7; i++, card = card.parentElement) {
      if (card === document.body || card.innerText.length > 4500) break
      const links = [...card.querySelectorAll('a[href]')].filter((e) => path.test(e.pathname))
      if (links.some((e) => e.pathname !== u.pathname) && source !== 'Wellfound') break
      const text = card.innerText
      if (!/\b(bengaluru|bangalore)\b/i.test(text)) continue
      const company = read(
        card,
        '.artdeco-entity-lockup__subtitle,.job-card-container__primary-description,.base-search-card__subtitle,.comp-name,.companyInfo a,.company-name,a[href*="/company/"],a[href*="/companies/"],[data-testid="company-name"],[class*="companyName"]',
      )
      if (!company || company === title || company.length > 120) continue
      if (links.some((e) => e.pathname !== u.pathname)) {
        const group = [...card.querySelectorAll('a[href*="/company/"]')].map((e) => e.pathname)
        if (new Set(group).size !== 1) break
        const item = a.closest('li, [data-job-id]') || a.parentElement
        if (
          item &&
          item.querySelectorAll('a[href*="/jobs/"]').length <= 1 &&
          /bengaluru|bangalore/i.test(item.innerText)
        ) {
          seen.set(url, {
            url,
            title,
            company,
            loc: clean(item.innerText.split('\n').find((l) => /bengaluru|bangalore/i.test(l))).slice(
              0,
              160,
            ),
            time: item.querySelector('time')?.dateTime,
            text: item.innerText.slice(0, 2000),
          })
        }
        break
      }
      const loc =
        read(
          card,
          '.job-search-card__location,.job-card-container__metadata-wrapper,.artdeco-entity-lockup__caption,.locWdth,.location,[data-testid="location"],[class*="location"]',
        ) ||
        text
          .split('\n')
          .find(
            (l) => /\b(bengaluru|bangalore)\b/i.test(l) && !l.includes(company) && !l.includes(title),
          )
      if (!loc || loc.length > 200 || !/\b(bengaluru|bangalore)\b/i.test(loc)) continue
      const time = card.querySelector('time[datetime]')?.getAttribute('datetime')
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
  const exp = text.match(/\b(\d+)\s*(?:[-–]\s*\d+|\+)?\s*(?:yrs?|years?)\b/i)
  if (exp && +exp[1] > 1) return
  const junior = /\b(freshers?|entry.level|new grad|campus hire)\b/i.test(text) || (exp && +exp[1] <= 1)
  const job = parseJob(
    {
      title,
      absolute_url: url,
      location: { name: loc },
      categories: { commitment: junior ? 'fresher' : '' },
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
  return { ...job, id, source, posted, approximate: !!ago && !time, imported: now }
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
