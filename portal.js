// Read rendered cards only. The popup also injects this function without its outer scope.
function readCards(source) {
  const domain = source.toLowerCase() + '.com'
  const site = (host) =>
    source === 'LinkedIn' && host === 'in.linkedin.com' ? domain : host.replace(/^www\./, '')
  if (location.protocol !== 'https:' || site(location.hostname) !== domain) return []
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
  // LinkedIn search can render the entire list as buttons with only one detail link.
  const rejected = new Set()
  if (source === 'LinkedIn') {
    const standalone = location.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d{6,})\/?$/)?.[1]
    const selected = standalone || new URL(location.href).searchParams.get('currentJobId')
    const unavailable =
      /job id provided may not be valid|job posting has been removed|unable to load the page|this job is no longer available/i.test(
        document.body.innerText,
      )
    if (selected && unavailable) rejected.add(selected)
    const cleanTitle = (t) =>
      clean(t?.replace(/^selected,\s*/i, '').replace(/\s*\(Verified job\)\s*$/i, ''))
    // A standalone LinkedIn listing often has no link pointing back to itself.
    if (standalone) {
      const url = 'https://www.linkedin.com/jobs/view/' + standalone
      if (unavailable) return [{ url, title: '', company: '', loc: '', text: 'Expired' }]
      const header = document.body.innerText.split(
        /\n(?:About the job|Similar jobs|More jobs|Use AI to assess)/i,
      )[0]
      const closed = /no longer accepting applications|^\s*(?:applied|application sent)\b/im.test(header)
      if (closed) return [{ url, title: '', company: '', loc: '', text: 'Already applied' }]
      for (const anchor of document.querySelectorAll('a[href*="/company/"]')) {
        const company = clean(anchor.innerText)
        if (!visible(anchor) || !company || company.length > 120) continue
        let node = anchor.parentElement
        for (let i = 0; node && node !== document.body && i < 9; i++, node = node.parentElement) {
          const text = node.innerText
          if (text.length > 1800) break
          const lines = text.split('\n').map(clean).filter(Boolean)
          const idx = lines.indexOf(company)
          const locationIndex = lines.findIndex(
            (l, n) =>
              n > idx &&
              /\b(bengaluru|bangalore)\b/i.test(l) &&
              (!/intern|developer|engineer/i.test(l) || l.includes('·')),
          )
          if (idx < 0 || locationIndex <= idx + 1) continue
          const title = cleanTitle(lines[idx + 1])
          const loc = clean(lines[locationIndex].split('·')[0])
          if (!title || title.length > 150 || !/\b(bengaluru|bangalore)\b/i.test(loc)) continue
          const details = header.slice(header.indexOf(company), header.indexOf(company) + 1400)
          const description =
            document.body.innerText
              .split(/\nAbout the job\s*\n/i)[1]
              ?.split(/\n(?:Similar jobs|More jobs|About the company)/i)[0] || ''
          return [
            {
              url,
              title,
              company,
              loc,
              text: text + '\n' + details,
              description: description.slice(0, 12000),
            },
          ]
        }
      }
    }
    for (const card of document.querySelectorAll(
      '[role="button"][componentkey^="job-card-component-ref-"],[data-occludable-job-id],[data-job-id]',
    )) {
      if (!visible(card)) continue
      const id =
        card.getAttribute('componentkey')?.match(/^job-card-component-ref-(\d{6,})$/)?.[1] ||
        card.getAttribute('data-occludable-job-id') ||
        card.getAttribute('data-job-id')
      if (!/^\d{6,}$/.test(id)) continue
      const text = card.innerText
      if (text.length > 2400) continue
      const lines = text.split('\n').map(clean).filter(Boolean)
      const title = cleanTitle(
        read(card, '.job-card-list__title,.job-card-list__title--link,.base-search-card__title') ||
          lines[0],
      )
      while (lines.length && cleanTitle(lines[0]) === title) lines.shift()
      const company =
        read(
          card,
          '.artdeco-entity-lockup__subtitle,.job-card-container__primary-description,.base-search-card__subtitle',
        ) || lines.shift()
      const loc =
        read(card, '.job-card-container__metadata-wrapper,.job-search-card__location') ||
        lines.find((line) => /\b(bengaluru|bangalore)\b/i.test(line))
      if (
        !title ||
        !company ||
        !loc ||
        company === loc ||
        title.length > 150 ||
        company.length > 120 ||
        loc.length > 200
      )
        continue
      if (/^(?:applied|application sent|no longer accepting applications)\b/im.test(text))
        rejected.add(id)
      const url = 'https://www.linkedin.com/jobs/view/' + id
      seen.set(url, { title, company, loc, url, text: rejected.has(id) ? 'Already applied' : text })
      if (seen.size >= 100) break
    }
  }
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
      site(u.hostname) !== domain ||
      u.port ||
      u.username ||
      u.password ||
      !path.test(u.pathname)
    )
      continue
    const url =
      source === 'LinkedIn'
        ? 'https://www.linkedin.com/jobs/view/' + u.pathname.match(/(\d{6,})\/?$/)[1]
        : u.origin + u.pathname
    if (source === 'LinkedIn') {
      const id = u.pathname.match(/(\d{6,})\/?$/)?.[1]
      if (rejected.has(id) || seen.has('https://www.linkedin.com/jobs/view/' + id)) continue
    }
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
  if (source === 'LinkedIn')
    for (const id of rejected) {
      if (!/^\d{6,}$/.test(id)) continue
      const url = 'https://www.linkedin.com/jobs/view/' + id
      if (!seen.has(url)) seen.set(url, { url, title: '', company: '', loc: '', text: 'Expired' })
    }
  if (source === 'LinkedIn' && path.test(location.pathname)) {
    const current = location.pathname.match(/(\d{6,})\/?$/)[1]
    return [...seen.values()].filter((r) => r.url.endsWith('/' + current))
  }
  return [...seen.values()]
}
// Require an explicit INR amount and monthly period. A missing salary stays unknown.
function monthlyINR(text) {
  const amount = String.raw`\d+(?:\.\d+)?(?:[ \t]*k)?`
  const currency = String.raw`(?:₹|\bINR(?=\s|\d)|\bRs\.?)\s*`
  const pattern = new RegExp(
    currency +
      '(' +
      amount +
      ')' +
      '(?:\\s*(?:[-–—]|to)\\s*(?:' +
      currency +
      ')?(' +
      amount +
      '))?' +
      '\\s*(?:\\/|per\\s+)\\s*(?:month|mo|mth)\\b',
    'i',
  )
  const m = text.replace(/(\d),(?=\d)/g, '$1').match(pattern)
  if (!m) return null
  const value = (s) => Math.round(parseFloat(s) * (/k/i.test(s) ? 12000 : 12))
  const shortRange = m[2] && /k/i.test(m[2]) && !/k/i.test(m[1]) && +m[1] <= parseFloat(m[2])
  const lo = value(shortRange ? m[1] + 'k' : m[1])
  const hi = m[2] ? value(m[2]) : lo
  return Number.isSafeInteger(hi) && lo <= hi ? [lo, hi] : null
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
  const headlineMin = experienceMonths(title + '\n' + text)
  const bodyMin = experienceMonths(row.description || '', true)
  const minMonths = bodyMin === null ? headlineMin : Math.max(headlineMin ?? 0, bodyMin)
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
  const ago = text.match(
    /\b(\d+)\s*(minute|min|hour|hr|day|week|mo(?:nth)?|year|yr|m|h|d|w|y)s?\.?\s+ago\b/i,
  )
  const units = {
    minute: 60,
    min: 60,
    m: 60,
    year: 31536000,
    yr: 31536000,
    y: 31536000,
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
  const exact = publication({ datePosted: time }, now)
  const posted = exact || (ago ? now - Number(ago[1]) * units[ago[2].toLowerCase()] * 1000 : null)
  const pay = text
    .replaceAll(',', '')
    .match(
      /(?:₹|INR|Rs\.?)?\s*(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(?:LPA|Lacs? P\.A|lakhs? per annum)\b/i,
    )
  if (pay && +pay[1] > 0 && +pay[2] >= +pay[1]) job.pay = [+pay[1] * 100000, +pay[2] * 100000]
  const annual = text
    .replaceAll(',', '')
    .match(/(\d+(?:\.\d+)?)K\s*INR\/yr\s*[-–]\s*(\d+(?:\.\d+)?)(K|M)\s*INR\/yr/i)
  if (annual)
    job.pay = [
      Number(annual[1]) * 1000,
      Number(annual[2]) * (annual[3].toUpperCase() === 'M' ? 1000000 : 1000),
    ]
  const lakhs = text.match(/₹\s*(\d+(?:\.\d+)?)L\s*[-–]\s*₹?\s*(\d+(?:\.\d+)?)L\b/i)
  if (lakhs) job.pay = [+lakhs[1] * 100000, +lakhs[2] * 100000]
  if (!job.pay) {
    const monthly = monthlyINR(text)
    if (monthly) {
      job.pay = monthly
      job.monthly = true
    } else if (/(?:^|[\n|·•]|\bstipend\s*[:–-]|\()\s*unpaid\b(?!\s+leave)/im.test(text)) {
      job.pay = [0, 0]
    }
  }
  return {
    ...job,
    minMonths,
    entrySignal,
    id,
    source,
    posted,
    approximate: !!ago && !exact,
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

// Reversible display changes for a Job Desk search or an explicit popup action.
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
  // Collapse an employer only when every one of its job rows is hidden.
  for (const a of links) {
    if (keep.has(a.pathname)) continue
    for (let group = a.parentElement; group && group !== document.body; group = group.parentElement) {
      const employers = new Set(
        [...group.querySelectorAll('a[href*="/company/"]')].map((x) => x.pathname),
      )
      if (!employers.size) continue
      if (
        employers.size === 1 &&
        !hidden.has(group) &&
        !group.querySelector('nav,main,h1') &&
        !links.some((x) => group.contains(x) && keep.has(x.pathname))
      ) {
        hidden.set(group, [group.style.display, group.style.getPropertyPriority('display')])
        group.style.setProperty('display', 'none', 'important')
      }
      break
    }
  }
  const undo = document.createElement('button')
  undo.type = 'button'
  undo.textContent =
    'Job Desk · ' +
    new Set(links.filter((a) => keep.has(a.pathname)).map((a) => a.pathname)).size +
    ' matching on this page · Show all'
  undo.style.cssText =
    'position:fixed;bottom:12px;left:12px;z-index:2147483647;padding:10px 14px;border-radius:12px;background:#102033;color:white;cursor:pointer'
  window.jobDeskUndo = () => {
    for (const [node, style] of hidden) node.style.setProperty('display', ...style)
    undo.remove()
    delete window.jobDeskUndo
  }
  undo.onclick = () => {
    window.jobDeskStop?.()
    window.jobDeskUndo?.()
  }
  document.body.append(undo)
}

// Record only the IDs and normalized company/title pairs actually shown on the dashboard.
function portalKeys(job) {
  return [job.id, fingerprintJob(job)].filter(Boolean).map((v) => 'shown:' + v)
}
function wasShown(job, state) {
  // Older installations may have recorded the label at the start of the title.
  const legacy = fingerprintJob(job, true)
  return (
    portalKeys(job).some((k) => state[k] === true) || (!!legacy && state['shown:' + legacy] === true)
  )
}

// On an explicit import, collapse only identifiable repeats. Never click portal controls.
function hideSeenRows(source, urls) {
  if (location.hostname.replace(/^www\./, '') !== source.toLowerCase() + '.com') return
  window.undoJobDeskRepeats?.()
  if (!urls.length) return
  const repeated = new Set(urls.map((url) => new URL(url).pathname))
  const rows = new Set()
  if (source === 'LinkedIn') {
    for (const item of document.querySelectorAll(
      '[role="button"][componentkey^="job-card-component-ref-"],[data-occludable-job-id],[data-job-id]',
    )) {
      const id =
        item.getAttribute('componentkey')?.match(/^job-card-component-ref-(\d+)$/)?.[1] ||
        item.getAttribute('data-occludable-job-id') ||
        item.getAttribute('data-job-id')
      if (repeated.has('/jobs/view/' + id) && item.innerText.length < 2400) rows.add(item)
    }
  }
  const selector = source === 'LinkedIn' ? 'a[href*="/jobs/view/"]' : 'a[href*="/job-listings-"]'
  for (const a of document.querySelectorAll(selector)) {
    if (!repeated.has(a.pathname)) continue
    const row = a.closest('article,li,.srp-jobtuple-wrapper,.internship-tuple,.job-card-container')
    if (row && [...row.querySelectorAll(selector)].every((b) => b.pathname === a.pathname)) rows.add(row)
  }
  if (!rows.size) return
  const originals = [...rows].map((node) => [
    node,
    node.style.display,
    node.style.getPropertyPriority('display'),
  ])
  for (const node of rows) node.style.setProperty('display', 'none', 'important')
  const undo = document.createElement('button')
  undo.textContent = 'Job Desk · Show hidden repeats'
  undo.style.cssText =
    'position:fixed;bottom:12px;left:12px;z-index:2147483647;padding:10px 14px;border-radius:12px;background:#102033;color:white;cursor:pointer'
  window.undoJobDeskRepeats = () => {
    for (const [node, value, priority] of originals) node.style.setProperty('display', value, priority)
    undo.remove()
    delete window.undoJobDeskRepeats
  }
  undo.onclick = window.undoJobDeskRepeats
  document.body.append(undo)
}
