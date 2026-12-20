// Opt-in. Do not load Gmail bodies until the user explicitly enables portal sync.
const readScopes = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
]
const portalDomains = { LinkedIn: 'linkedin.com', Wellfound: 'wellfound.com', Naukri: 'naukri.com' }
function portalName(address) {
  const host = (address.toLowerCase().match(/@([\w.-]+)>?\s*$/) || [])[1]
  return Object.keys(portalDomains).find(
    (n) => host === portalDomains[n] || host?.endsWith('.' + portalDomains[n]),
  )
}
function asText(s) {
  return s
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|\u034f/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}
function readPart(p) {
  if (!p || p.filename) return ''
  if (p.parts) return p.parts.map(readPart).join(' ')
  if (!/^text\/(plain|html)$/.test(p.mimeType) || !p.body?.data || p.body.data.length > 1400000)
    return ''
  return new TextDecoder().decode(
    Uint8Array.from(atob(p.body.data.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)),
  )
}
function portalLinks(html, source) {
  const found = new Map()
  for (const m of html.matchAll(/<a\b[^>]*?href=["'](https:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const u = new URL(m[1].replaceAll('&amp;', '&'))
      if (
        u.hostname.replace(/^www\./, '') !== portalDomains[source] ||
        !/^\/(jobs\/(view\/)?[^/]*\d+|job-listings-[^/]+-\d+)\/?$/i.test(u.pathname)
      )
        continue
      const id = key(u.href),
        title = asText(m[2])
      if (!title || title.length > 120 || /^view|^apply|^see job/i.test(title)) continue
      const near = asText(
        html.slice(m.index + m[0].length, m.index + m[0].length + 1800).split(/<a\b/i)[0],
      )
      found.set(id, { id, url: u.origin + u.pathname, title, near })
    } catch {}
  }
  return [...found.values()]
}
function extractPortal(source, subject, snippet, html, logs, timestamp) {
  const list = portalLinks(html, source)
  const summary = asText(subject + ' ' + snippet + ' ' + asText(html).slice(0, 1500))
  const receipt =
    /application (to .{1,160} )?(was |has been |is )?(successfully )?(submitted|received|sent)|you (have )?applied (to|for)|thanks? (you )?for applying|thank you for applying/i.test(
      subject,
    ) &&
    !/(\d+ jobs|reminder|incomplete|not submitted|unsuccessful|failed|not sent|job alert)/i.test(subject)
  if (receipt) {
    const candidates = logs.filter(
      (j) =>
        j.source === source &&
        ['Saved', 'Check receipt'].includes(j.status) &&
        !blocked(
          j,
          logs.filter((l) => l.id !== j.id),
        ),
    )
    const whole = ' ' + normalized(summary) + ' '
    const exact = candidates.filter((j) => list.some((x) => j.id === x.id))
    const matches = exact.length
      ? exact
      : candidates.filter(
          (j) =>
            normalized(j.company) &&
            normalized(j.title) &&
            whole.includes(' ' + normalized(j.company) + ' ') &&
            whole.includes(' ' + normalized(j.title) + ' '),
        )
    if (matches.length === 1)
      return {
        receipt: changed(
          { ...matches[0], note: 'Matched portal confirmation email' },
          'Confirmed',
          day(timestamp),
        ),
      }
    return {}
  }
  if (
    !/job alert|matching jobs|jobs for you|hiring|recommended|new jobs|jobs in|internship|engineer|developer|analyst/i.test(
      subject,
    )
  )
    return {}
  const alerts = []
  for (const { title, id, url, near } of list) {
    const detail = near.slice(0, 145),
      match = detail.match(/^(.{2,72}?)\s*[·|•–\-,: ]+\s*(Bengaluru|Bangalore)\b/i)
    if (
      !match ||
      !city(detail) ||
      !parseJob({ title, location: { name: detail }, absolute_url: url }, match[1], 'portal')
    )
      continue
    alerts.push({
      id,
      url,
      title,
      source,
      company: match[1],
      loc: match[2] + (/hybrid/i.test(detail) ? ' · Hybrid' : ''),
      date: day(timestamp),
    })
  }
  return { alerts }
}
async function importPortalMail(interactive) {
  if (!chrome.runtime.getManifest().oauth2?.client_id)
    throw Error('Set up Gmail OAuth in Gmail settings first.')
  const { token } = await chrome.identity.getAuthToken({ interactive, scopes: readScopes })
  async function get(url) {
    const r = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(18000),
    })
    if (!r.ok)
      throw Error('Gmail access failed (' + r.status + '). Check read-only scope and reconnect.')
    return r.json()
  }
  const me = await get('https://www.googleapis.com/oauth2/v2/userinfo')
  const state = await chrome.storage.local.get(null)
  if (!me.email || me.email.toLowerCase() !== state.profile?.email?.trim().toLowerCase())
    throw Error('Choose the same address as your application profile.')
  const root = 'https://gmail.googleapis.com/gmail/v1/users/me/messages'
  const query =
    'newer_than:14d {from:linkedin.com from:wellfound.com from:naukri.com} -in:spam -in:trash'
  const result = await get(root + '?' + new URLSearchParams({ q: query, maxResults: '60' }))
  const alerts = new Map(),
    receipts = []
  const queue = [...(result.messages || [])]
  async function next() {
    while (queue.length) {
      const msg = await get(root + '/' + queue.shift().id + '?format=full')
      const hdr = (k) => msg.payload.headers.find((x) => x.name.toLowerCase() === k)?.value || ''
      const source = portalName(hdr('from'))
      if (!source) continue
      const item = extractPortal(
        source,
        hdr('subject'),
        msg.snippet || '',
        readPart(msg.payload),
        jobHistory(state),
        Number(msg.internalDate),
      )
      for (const j of item.alerts || []) alerts.set(j.id, j)
      if (item.receipt) receipts.push(item.receipt)
    }
  }
  await Promise.all([next(), next(), next()])
  const current = await chrome.storage.local.get(null)
  if (!interactive && !current.portalSync) return
  const update = {
    portalSync: true,
    alerts: [...alerts.values()],
    portalLast: Date.now(),
    portalMessage: '',
  }
  for (const j of receipts) {
    const k = 'log:' + j.id
    if (
      ['Saved', 'Check receipt'].includes(current[k]?.status) &&
      !blocked(
        j,
        jobHistory(current).filter((x) => x.id !== j.id),
      )
    )
      update[k] = j
  }
  await chrome.storage.local.set(update)
}
