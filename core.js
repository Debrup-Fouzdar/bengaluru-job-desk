const sources = {
  greenhouse: {
    enterpret: 'Enterpret',
    cloudsek: 'CloudSEK',
    instawork: 'Instawork',
    zyngaearlycareers: 'Zynga',
    razorpaysoftwareprivatelimited: 'Razorpay',
    meesho: 'Meesho',
    postman: 'Postman',
    rubrik: 'Rubrik',
    stripe: 'Stripe',
    phonepe: 'PhonePe',
    twilio: 'Twilio',
    grafanalabs: 'Grafana Labs',
    atlassian: 'Atlassian',
    singlestore: 'SingleStore',
    scopely: 'Scopely',
    capco: 'Capco',
    instead: 'Instead',
    point72: 'Point72',
    valtech: 'Valtech',
    graphcore: 'Graphcore',
    conviva: 'Conviva',
    conga: 'Conga',
    bluevineindia: 'Bluevine India',
    sonicwall: 'SonicWall',
    skillzinc: 'Skillz',
    fictiv: 'Fictiv',
    sigmoid: 'Sigmoid',
    aidashinc: 'AiDash',
    gitlab: 'GitLab',
    atomicwork: 'Atomicwork',
    coefficient: 'Coefficient',
  },
  lever: {
    hevodata: 'Hevo Data',
    Wayground: 'Wayground',
    weekdayworks: 'Weekday',
    merklescience: 'Merkle Science',
    jobtwine: 'JobTwine',
    fampay: 'Fam',
    paytm: 'Paytm',
    sprinto: 'Sprinto',
    slice: 'slice',
    porter: 'Porter',
    zeta: 'Zeta',
    dunzo: 'Dunzo',
    acceldata: 'Acceldata',
    epifi: 'Fi',
    drivetrain: 'Drivetrain',
    zimperium: 'Zimperium',
    barraiser: 'BarRaiser',
    extremenetworks: 'Extreme Networks',
    endpointclinical: 'Endpoint Clinical',
    neuron7: 'Neuron 7',
    dozee: 'Dozee',
    Zadara: 'Zadara',
    omnidian: 'Omnidian',
    vendavo: 'Vendavo',
    gushwork: 'Gushwork',
    paytmpayments: 'Paytm Payments Services',
  },
}
const hosts = ['jobs.lever.co', 'job-boards.greenhouse.io', 'boards.greenhouse.io']
const city = (s) => /\b(bangalore|bengaluru)\b/i.test(s)
const day = (d = Date.now()) => new Date(d + 19800000).toISOString().slice(0, 10)
function key(url) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password || u.port)
    throw Error('Use a direct HTTPS link')
  const p = u.pathname.replace(/\/$/, '')
  if (['wellfound.com', 'www.wellfound.com'].includes(u.hostname) && /^\/jobs\/\d+/.test(p))
    return 'https://wellfound.com/jobs/' + p.match(/^\/jobs\/(\d+)/)[1]
  if (['naukri.com', 'www.naukri.com'].includes(u.hostname) && /-(\d{8,})$/.test(p))
    return 'https://www.naukri.com/job-listings-' + p.match(/-(\d+)$/)[1]
  if (u.hostname === 'jobs.lever.co') return u.origin + p.replace(/\/apply$/, '')
  if (u.hostname.endsWith('.greenhouse.io')) return 'https://job-boards.greenhouse.io' + p
  if (['linkedin.com', 'www.linkedin.com', 'in.linkedin.com'].includes(u.hostname)) {
    const id = p.match(/(\d{6,})$/)?.[1] || u.searchParams.get('currentJobId')
    if (id && /^\d+$/.test(id)) return 'https://www.linkedin.com/jobs/view/' + id
  }
  return u.origin + p
}
// Read only evidence in the listing. Posting ages and internship lengths are not requirements.
function experienceMonths(value = '', description = false) {
  const text = value
    .toLowerCase()
    .replace(/&lt;.*?&gt;|<[^>]*>|&(?:nbsp|amp);/g, ' ')
    .replace(/&(?:ndash|mdash);/g, '-')
    .replace(/(\d)\s*[-–—]\s*(years?|months?)\b/g, '$1 $2')
    .replace(/\b(yrs?|mos?)\./g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (w) =>
      String('zero one two three four five six seven eight nine ten'.split(' ').indexOf(w)),
    )
  let min =
    /\b(?:no (?:prior |work |professional )*experience (?:is )?(?:needed|required|necessary)|zero experience|freshers? (?:welcome|can apply))\b/.test(
      text,
    )
      ? 0
      : null
  const amounts =
    /\b(\d+(?:\.\d+)?)\s*\+?\s*(?:(years?|yrs?|months?|mos?)?\s*(?:[-–—]|to)\s*\d+(?:\.\d+)?\s*)?[- ]?(years?|yrs?|months?|mos?|yoe)\b/gi
  for (const m of text.matchAll(amounts)) {
    const unit = m[2] || m[3]
    const before = text.slice(Math.max(0, m.index - 45), m.index)
    const after = text.slice(m.index + m[0].length).replace(/^[\s+'’]+/, '')
    if (
      /^(?:ago|old|duration|internship|contract|program|degree)\b/.test(after) ||
      /\b(?:posted|duration|starts? in)\s*:?\s*$/.test(before)
    )
      continue
    if (
      (unit.startsWith('m') || (description && unit !== 'yoe')) &&
      !/\b(?:exp(?:erience)?|minimum|required)\s*:?\s*$/.test(before) &&
      !/^(?:of )?(?:relevant |prior |industry |work |hands-on |professional |development |software |engineering )*(?:exp|required|minimum)|^(?:of )?[^,.;]{1,40}\bexperience\b/.test(
        after,
      )
    )
      continue
    const upperOnly = /\b(?:up to|at most|maximum|max|less than)\s*:?\s*$/.test(before)
    min = Math.max(min ?? 0, upperOnly ? 0 : Math.ceil(+m[1] * (unit.startsWith('m') ? 1 : 12)))
  }
  return min
}
function experienceLabel(job) {
  const n = job.minMonths
  if (n == null) return 'Experience unstated'
  return n === 0
    ? '0 years accepted'
    : (n % 12 ? n + ' months' : n / 12 + (n === 12 ? ' year' : ' years')) + ' minimum'
}
function parseJob(raw, company, site) {
  const lev = site === 'lever',
    title = lev ? raw.text : raw.title,
    loc = lev
      ? [
          ...new Set(
            [raw.categories?.location, ...(raw.categories?.allLocations || [])].filter(Boolean),
          ),
        ].join(' / ')
      : raw.location?.name
  const url = lev ? raw.applyUrl : raw.absolute_url
  if (!title || !city(loc) || !url || !url.startsWith('https://')) return
  if (/\b(senior|sr|staff|principal|manager|lead|director|architect|head|ii|iii|iv)\b/i.test(title))
    return
  if (
    !/\b(intern(ship)?s?|trainee|graduate|fresher|junior|jr|associate|apprentice|entry.level|sde[ -]?(?:1|i)|new grad|engineer (i|1)|developer (i|1))\b/i.test(
      title + ' ' + (raw.categories?.commitment || ''),
    )
  )
    return
  if (
    !/software|engineer|developer|front.?end|back.?end|full.?stack|sde|qa\b|test|support|analyst|data|web|cloud|devops|technical|product specialist|machine learning|\b(ai|it|ece)\b/i.test(
      title,
    )
  )
    return
  if (/sales|marketing|recruit|civil|mechanical|accountant|design intern/i.test(title)) return
  const bodyMin = experienceMonths(
    [raw.descriptionPlain, raw.content, ...(raw.lists || []).map((l) => l.content)]
      .filter(Boolean)
      .join('\n'),
    true,
  )
  const titleMin = experienceMonths(title)
  const minMonths = bodyMin == null ? titleMin : Math.max(bodyMin, titleMin ?? 0)
  const score =
    Number(/intern|trainee|graduate|fresher/i.test(title)) * 3 +
    Number(/software|developer|sde|web|full.?stack|react|java|front.?end|back.?end/i.test(title)) * 4
  const workplace =
    raw.workplaceType ||
    raw.metadata?.find((m) => /workplace|work mode|work model|work arrangement/i.test(m.name))?.value ||
    ''
  return {
    title,
    loc,
    workplace,
    minMonths,
    pay: salaryOf(raw),
    monthly: /month/i.test(raw.salaryRange?.interval || ''),
    intern: /intern/i.test(raw.categories?.commitment || ''),
    company,
    url,
    id: key(url),
    score,
    source: lev ? 'Lever' : 'Greenhouse',
  }
}
if (typeof module !== 'undefined') module.exports = { parseJob, day, key }

function isHybrid(j) {
  const mode = String(j.workplace || '').trim()
  if (/^(on[- ]?site|remote)$/i.test(mode)) return false
  const text = [j.loc, j.title, mode].join(' ')
  return /\bhybrid\b/i.test(text) && !/(no|non|not|without)[ -]+hybrid\b|hybrid (is )?not/i.test(text)
}
function applicationDate(j) {
  return j.applied || (j.status === 'Confirmed' ? j.date : '')
}
function changed(j, status, date = day()) {
  const applied =
    applicationDate(j) || (['Saved', 'Draft', 'Check receipt'].includes(status) ? '' : date)
  return { ...j, status, date: day(), applied }
}

// Conservative matching uses explicit listing data. Missing salary is not zero.
function salaryOf(raw) {
  const r = raw.salaryRange
  const scale = { year: 1, yearly: 1, annual: 1, annually: 1, month: 12, monthly: 12 }
  const factor = scale[String(r?.interval).toLowerCase()]
  if (r?.currency === 'INR' && factor && r.min > 0 && r.max >= r.min)
    return [r.min * factor, r.max * factor]
  const g = raw.pay_input_ranges?.filter(
    (x) => x.currency_type === 'INR' && x.min_cents > 0 && x.max_cents >= x.min_cents,
  )
  if (g?.length === 1 && !/hour|week|month|day/i.test(g[0].title || ''))
    return [g[0].min_cents / 100, g[0].max_cents / 100]
  return null
}
const normalized = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
function fingerprintJob(j, prefixIntern = false) {
  const company = normalized(j.company)
    .replace(/\b(pvt|private|ltd|limited|inc|llp)\b/g, '')
    .replaceAll(' ', '')
  const words = normalized(j.title)
    .replace(/\b(bangalore|bengaluru|india|hybrid|onsite|remote)\b/g, '')
    .replace(/\binternships?\b/g, 'intern')
    .trim()
  // Move an internship label at either edge, preserving the actual role and its word order.
  const edge = /^intern\b|\bintern$/.test(words)
  const base = (edge ? words.replace(/^intern\b|\bintern$/g, '') : words).replaceAll(' ', '')
  const role = !edge ? base : prefixIntern ? 'intern' + base : base + 'intern'
  return company && role ? company + '|' + role : ''
}
function matchJob(a, b) {
  if (a.id && a.id === b.id) return true
  const k = fingerprintJob(a)
  return !!k && k === fingerprintJob(b)
}
function blocked(job, logs) {
  return logs.some((j) => (applicationDate(j) || j.status === 'Check receipt') && matchJob(j, job))
}
function jobHistory(d) {
  return Object.keys(d)
    .filter((k) => k.startsWith('log:'))
    .map((k) => d[k])
}
const skills = [
  ['React', /\breact(?:js)?\b/i],
  ['JavaScript', /\b(javascript|typescript|node\.?js|express\.?js)\b/i],
  ['Java', /\bjava\b|spring boot/i],
  ['Python', /\bpython\b/i],
  ['Data', /\b(pandas|tableau|power bi|analytics|numpy)\b/i],
  ['Database', /\b(sql|mysql|postgresql|mongodb)\b/i],
  ['Cloud', /\b(aws|docker|devops|kubernetes|azure)\b/i],
  ['QA', /\b(selenium|cypress|playwright|qa|testing)\b/i],
  ['Hardware', /\b(embedded|verilog|arduino|vlsi|iot)\b/i],
  ['AI', /\b(machine learning|artificial intelligence|llm|nlp|tensorflow|pytorch)\b/i],
]
function resumeSkills(text) {
  return skills.filter(([, re]) => re.test(text)).map(([s]) => s)
}
const roles = {
  Frontend: ['React', 'JavaScript'],
  Backend: ['Java', 'JavaScript', 'Python', 'Database'],
  'Full Stack': ['React', 'JavaScript', 'Database'],
  'Software Engineer': ['Java', 'Python', 'JavaScript', 'React'],
  'Data Analyst': ['Data', 'Database', 'Python'],
  DevOps: ['Cloud'],
  QA: ['QA'],
  Embedded: ['Hardware'],
  'Machine Learning': ['AI'],
}
function suggested(tags) {
  return Object.keys(roles)
    .filter((role) => roles[role].some((x) => tags.includes(x)))
    .sort(
      (a, b) =>
        roles[b].filter((x) => tags.includes(x)).length -
        roles[a].filter((x) => tags.includes(x)).length,
    )
}
function resumeTerms(tags) {
  return [...new Set([...suggested(tags), ...tags])]
}
const aliases = {
  softwareengineer: /software|sde\b|developer|swe\b/,
  frontend: /front ?end|react|ui developer/,
  backend: /back ?end|spring|node ?js/,
  fullstack: /full ?stack|mern/,
  dataanalyst: /data analy|business analy|analytics/,
  qa: /quality assurance|test|sdet|\bqa\b/,
  devops: /devops|cloud|platform engineer/,
  embedded: /embedded|firmware|iot|hardware/,
  machinelearning: /machine learning|\bai\b|\bml\b/,
}
function reasonsFor(job, p = {}) {
  const requiredMonths = job.minMonths ?? experienceMonths(job.title)
  if (requiredMonths != null && requiredMonths > Math.floor(Number(p.experience || 0) * 12 + 1e-8))
    return null
  if (
    job.source === 'Wellfound' &&
    (job.minMonths === undefined || (requiredMonths === null && !job.entrySignal))
  )
    return null
  const internship = job.intern || /\bintern(ship)?s?\b/i.test(job.title)
  if ((p.kind === 'jobs' && internship) || (p.kind === 'internships' && !internship)) return null
  const min = Number(p.min || 0) * 100000,
    max = Number(p.max || Infinity) * 100000
  if (job.pay ? job.pay[1] < min || job.pay[0] > max : p.hideUnknown) return null
  const title = normalized(job.title),
    terms =
      p.mode === 'resume'
        ? resumeTerms(p.tags || [])
        : (p.roles || '')
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
  const hits = terms.filter((t) => {
    const n = normalized(t),
      compact = n.replaceAll(' ', '')
    return (
      n &&
      (aliases[compact]?.test(title) ||
        (' ' + title + ' ').includes(' ' + n + ' ') ||
        (title.replaceAll(' ', '').includes(compact) && compact.length > 3))
    )
  })
  if ((terms.length || p.mode === 'resume') && !hits.length) return null
  return hits
}
function formatPay(j) {
  if (j.pay?.[1] === 0) return 'Unpaid'
  return j.pay
    ? '₹' +
        [...new Set(j.pay.map((n) => +(n / 100000).toFixed(2)))].join('–') +
        ' LPA' +
        (j.monthly ? ' (annualised)' : '')
    : 'Pay undisclosed'
}

// A day boundary changes the view. It never deletes an application.
function dailyApplications(entries, now = Date.now()) {
  const today = day(now)
  return entries.filter((j) => applicationDate(j) === today)
}
function freshScan(state, now = Date.now()) {
  return (
    state.checked > 0 &&
    now >= state.checked &&
    now - state.checked < 60 * 60 * 1000 &&
    state.failed?.length < state.total
  )
}
function openPosting(raw, now = Date.now()) {
  if (
    raw.closed ||
    raw.isClosed ||
    raw.active === false ||
    /^(closed|archived|expired|unpublished|inactive|draft|filled)$/i.test(raw.status || raw.state || '')
  )
    return false
  const deadline = raw.expires_at ?? raw.validThrough ?? raw.closes_at ?? raw.expirationDate
  if (!deadline) return true
  const end =
    typeof deadline === 'number' ? (deadline < 1e12 ? deadline * 1000 : deadline) : Date.parse(deadline)
  return Number.isFinite(end) && end > now
}

// Editing or fetching a listing does not make it newly published.
function publication(raw, now = Date.now()) {
  const value = raw.first_published ?? raw.published_at ?? raw.publishedAt ?? raw.datePosted
  const stamp = typeof value === 'number' ? (value < 1e12 ? value * 1000 : value) : Date.parse(value)
  return Number.isFinite(stamp) && stamp > 0 && stamp <= now ? stamp : null
}
function withinAge(j, hours, now = Date.now()) {
  return (
    !Number(hours) || Boolean(j.posted && j.posted <= now && now - j.posted <= Number(hours) * 3600000)
  )
}
function newest(a, b) {
  return (b.posted || 0) - (a.posted || 0)
}
