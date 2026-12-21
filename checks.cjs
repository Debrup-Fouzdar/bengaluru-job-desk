const { parseJob, day, key } = require('./core.js'),
  assert = require('node:assert/strict')
assert.equal(day(Date.parse('2026-12-19T18:30:00Z')), '2026-12-20')
assert.equal(
  key('https://www.linkedin.com/jobs/search/?currentJobId=123456789'),
  key('https://www.linkedin.com/jobs/view/test-123456789/'),
)
assert.equal(key('https://jobs.lever.co/abc/1/apply?ref=1'), key('https://jobs.lever.co/abc/1/'))
assert.throws(() => key('javascript:alert(1)'))
const gh = (name, title) =>
  parseJob(
    { location: { name }, title, absolute_url: 'https://job-boards.greenhouse.io/company/jobs/1' },
    'Example',
    'greenhouse',
  )
assert(gh('Bangalore, India', 'Java Developer Intern'))
assert(!gh('Delhi', 'Software Engineering Intern'))
assert(!gh('Remote India', 'Developer Intern'))
assert(!gh('Bengaluru', 'Senior Associate Engineer'))
assert(!gh('Bengaluru', 'Marketing Intern'))
assert(
  parseJob(
    {
      categories: { location: 'Remote - Bengaluru', commitment: 'Intern' },
      text: 'Software Engineer',
      applyUrl: 'https://jobs.lever.co/ex/1/apply',
    },
    'Example',
    'lever',
  ),
)
console.log('10 checks passed')
const vm = require('node:vm'),
  fs = require('node:fs')
const store = () => {
  const m = {}
  return {
    get: async () => ({ ...m }),
    set: async (obj) => Object.assign(m, obj),
    remove: async (k) => delete m[k],
  }
}
const local = store(),
  session = store(),
  event = { addListener: () => {} }
const ctx = vm.createContext({
  URL,
  AbortSignal,
  fetch: async () => ({
    ok: true,
    json: async () => [
      {
        categories: { location: 'India', allLocations: ['Bangalore'] },
        workplaceType: 'hybrid',
        text: 'SDE Intern',
        applyUrl: 'https://jobs.lever.co/paytm/abc/apply',
      },
    ],
  }),
  importScripts: () => {},
  chrome: {
    storage: { local, session },
    tabs: { onRemoved: event },
    runtime: { onInstalled: event, onMessage: event },
    alarms: { onAlarm: event },
  },
})
for (const file of ['core.js', 'inbox.js', 'worker.js'])
  vm.runInContext(fs.readFileSync(__dirname + '/' + file, 'utf8'), ctx)
async function test() {
  const job = parseJob(
    {
      categories: { location: 'India', allLocations: ['Bangalore'] },
      workplaceType: 'hybrid',
      text: 'SDE Intern',
      applyUrl: 'https://jobs.lever.co/paytm/abc/apply',
    },
    'Paytm',
    'lever',
  )
  assert(ctx.isHybrid(job))
  assert(!ctx.isHybrid({ loc: 'Bengaluru', title: 'Non-hybrid engineer' }))
  const log = 'log:' + job.id
  await local.set({ jobs: [job], profile: { first: 'Sample' }, pdf: { name: 'mock' } })
  const s = { tab: { id: 3 }, url: job.url }
  const token = { auto: true, time: Date.now(), id: job.id, origin: new URL(job.url).origin }
  assert(!(await ctx.handle('prepare', s)))
  await session.set({ fill3: token })
  assert(!(await ctx.handle('prepare', { ...s, url: job.url.replace('abc', 'xyz') })))
  assert((await ctx.handle('prepare', s)).pdf)
  assert.equal((await local.get())[log].status, 'Saved')
  assert(await ctx.handle('begin', s))
  assert(!(await ctx.handle('begin', s)))
  assert.equal((await local.get())[log].status, 'Check receipt')
  await ctx.handle('receipt', { ...s, url: job.url.replace('abc', 'xyz') })
  assert.equal((await local.get())[log].status, 'Check receipt')
  await ctx.handle('receipt', s)
  assert.equal((await local.get())[log].status, 'Confirmed')
  await session.set({ fill3: token })
  assert(!(await ctx.handle('prepare', s)))
  assert.equal(
    ctx.changed({ status: 'Confirmed', date: '2026-12-19' }, 'Interview').applied,
    '2026-12-19',
  )
  const fetchBoard = ctx.fetch
  ctx.fetch = async () => ({ ok: true, json: async () => [] })
  assert.equal(await ctx.stillListed(job), false)
  ctx.fetch = async () => {
    throw Error('Offline')
  }
  assert.equal(await ctx.stillListed(job), false)
  ctx.fetch = fetchBoard
  console.log('Hybrid, session, receipt, duplicate and date checks passed')
}
test()
  .then(cancelled)
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
async function cancelled() {
  const j = gh('Bengaluru', 'Software Intern')
  await local.set({ jobs: [j], profile: { first: 'Sample' }, pdf: { name: 'v2.pdf', revision: '2' } })
  await session.set({
    fill5: { id: j.id, time: Date.now(), origin: new URL(j.url).origin, run: 'run:test', auto: true },
    'run:test': { signature: 'stale', until: Date.now() + 60000 },
  })
  const s = { tab: { id: 5 }, url: j.url }
  assert(!(await ctx.handle('prepare', s)))
  await session.remove('run:test')
  assert(!(await ctx.handle('prepare', s)))
  console.log('Changed PDF and cancelled run checks passed')
}

const tags = ctx.resumeSkills('JavaScript React MongoDB')
assert(!tags.includes('Java'))
assert(ctx.suggested(tags).includes('Full Stack'))
const opening = { title: 'Frontend Intern', company: 'Example Pvt Ltd', pay: [400000, 700000], id: 'a' }
assert(ctx.reasonsFor(opening, { mode: 'resume', tags, min: 7 }))
assert(!ctx.reasonsFor(opening, { min: 8 }))
assert(!ctx.reasonsFor(opening, { kind: 'jobs' }))
assert(!ctx.reasonsFor({ ...opening, pay: null }, { hideUnknown: true }))
assert.equal(
  ctx.salaryOf({ salaryRange: { min: 25000, max: 30000, currency: 'INR', interval: 'monthly' } })[0],
  300000,
)
assert.equal(
  ctx.salaryOf({
    pay_input_ranges: [{ min_cents: 60000000, max_cents: 70000000, currency_type: 'INR' }],
  })[0],
  600000,
)
assert(
  ctx.blocked(opening, [
    {
      company: 'Example',
      title: 'Front-end Internship',
      status: 'Confirmed',
      date: '2026-12-19',
      id: 'b',
    },
  ]),
)
const url = 'https://www.linkedin.com/jobs/view/12345678'
const html = '<a href="' + url + '?ref=test">Frontend Intern</a>Example · Bengaluru'
const log = { ...opening, id: url, source: 'LinkedIn', status: 'Saved' }
const parse = (subject, body = html, logs = [log]) =>
  ctx.extractPortal('LinkedIn', subject, '', body, logs, Date.now())
assert.equal(parse('Job alert').alerts[0].id, url)
assert(!parse('Job alert').receipt)
assert(!parse('Job alert', html.replace('Bengaluru', 'Mumbai')).alerts.length)
assert.equal(parse('Application submitted').receipt.status, 'Confirmed')
assert(!parse('Application not submitted').receipt)
assert(
  !parse('Application submitted', 'Example Pvt Ltd Frontend Intern', [log, { ...log, id: 'other' }])
    .receipt,
)
assert(!ctx.portalName('jobs@fake-linkedin.com'))
console.log('Matching, salary, portal alerts and receipt checks passed')

const midnight = Date.parse('2026-12-20T18:30:00Z')
const applications = ['LinkedIn', 'Naukri', 'Wellfound'].flatMap((source) =>
  Array.from({ length: 10 }, (_, i) => ({
    id: source + i,
    source,
    status: 'Confirmed',
    applied: '2026-12-20',
  })),
)
for (const source of ['LinkedIn', 'Naukri', 'Wellfound']) {
  assert.equal(
    ctx.dailyApplications(applications, midnight - 1).filter((j) => j.source === source).length,
    10,
  )
  assert.equal(
    ctx.dailyApplications(applications, midnight).filter((j) => j.source === source).length,
    0,
  )
}
assert(applications.every((j) => ctx.blocked(j, applications)))
assert(!ctx.openPosting({ expires_at: '2026-12-19' }, midnight))
assert(!ctx.openPosting({ status: 'closed' }))
assert(!ctx.freshScan({ checked: midnight, total: 1, failed: ['down'] }, midnight))
assert(!ctx.freshScan({ checked: midnight, total: 1, failed: [] }, midnight + 3600000))
console.log('IST rollover, retained history and stale feed checks passed')
assert.equal(ctx.publication({ updated_at: '2026-12-20' }), null)
assert.equal(ctx.publication({ first_published: '2026-12-20T18:30:00Z' }, midnight), midnight)
assert.equal(ctx.publication({ publishedAt: midnight + 1000 }, midnight), null)
assert(!ctx.withinAge({}, 24, midnight))
assert(ctx.withinAge({ posted: midnight - 86400000 }, 24, midnight))
assert(!ctx.withinAge({ posted: midnight - 86400001 }, 24, midnight))
assert.equal([{}, { posted: 2 }, { posted: 3 }].sort(ctx.newest)[0].posted, 3)
console.log('Newest-first, undated and time-window checks passed')
const autoTerms = ctx.resumeTerms(['Java', 'React', 'Database'])
assert(autoTerms.includes('Backend') && autoTerms.includes('React') && autoTerms.includes('Java'))
assert(ctx.reasonsFor({ title: 'Java Intern' }, { mode: 'resume', tags: ['Java'] }))
console.log('Résumé roles and skills passed')
for (const [text, months] of [
  ['1 year ago', null],
  ['6 months internship', null],
  ['0–1 years of exp', 0],
  ['0 years of exp', 0],
  ['6 months of experience', 6],
  ['1+ yrs', 12],
  ['one to three years', 12],
  ['2 YOE', 24],
  ['0-2 yrs, 1 year required', 12],
  ['No prior experience required', 0],
  ['1.5 years of experience', 18],
])
  assert.equal(ctx.experienceMonths(text), months, text)
const juniorOpening = { title: 'Java Developer', source: 'Wellfound', minMonths: 6 }
assert(!ctx.reasonsFor(juniorOpening, {}))
assert(ctx.reasonsFor(juniorOpening, { experience: '0.5' }))
assert(!ctx.reasonsFor({ ...juniorOpening, minMonths: null }, {}))
assert(!ctx.reasonsFor({ ...juniorOpening, minMonths: undefined }, {}))
console.log('Experience limits and unverified Wellfound cards passed')
for (const [text, expected] of [
  ['6 months to 1 year of experience', 6],
  ['6+ months of React experience', 6],
  ['1 year ago', null],
  ['3 yrs. ago', null],
  ['1-year internship', null],
  ['0–1 years', 0],
  ['6 months+ of exp', 6],
  ['1.5 years of work experience', 18],
  ['6 months duration', null],
])
  assert.equal(ctx.experienceMonths(text), expected, text)
assert(!ctx.reasonsFor(juniorOpening, { experience: '0.49' }))
console.log('Mixed units, incomplete months and posting ages passed')

// Imported listings use the same parser and filters as the popup and dashboard.
vm.runInContext(fs.readFileSync(__dirname + '/portal.js', 'utf8'), ctx)
{
  const now = Date.parse('2026-12-21T07:00:00Z')
  function listing(detail, source = 'Naukri', title = 'Java Developer Intern', time) {
    const url = {
      Naukri: 'https://www.naukri.com/job-listings-test-1234567890',
      LinkedIn: 'https://www.linkedin.com/jobs/view/9876543210',
      Wellfound: 'https://wellfound.com/jobs/456789-test',
    }[source]
    const text = [title, 'Sample', 'Bengaluru', detail].join('\n')
    const job = ctx.parseCard(
      { url, title, company: 'Sample', loc: 'Bengaluru', text, time },
      source,
      now,
    )
    assert(job, detail)
    return job
  }
  const visible = (job, prefs = {}, hours = 0, logs = []) =>
    ctx.portalPicks([job], logs, prefs, hours, false, now).length === 1
  const stipend = listing('₹ 12,000/month')
  assert.deepEqual([...stipend.pay], [144000, 144000])
  assert.equal(ctx.formatPay(stipend), '₹1.44 LPA (annualised)')
  assert(!visible(stipend, { min: 4 }))
  assert(visible(stipend, { min: 1.44, max: 1.44 }))
  for (const detail of ['₹12k – ₹15k/month', 'INR 12,000 to 15,000 per month', 'Rs. 12-15K/mo'])
    assert.deepEqual([...listing(detail).pay], [144000, 180000], detail)
  const unpaid = listing('Unpaid')
  assert.equal(ctx.formatPay(unpaid), 'Unpaid')
  assert(!visible(unpaid, { min: 4 }))
  assert(visible(unpaid, { hideUnknown: true }))
  for (const detail of ['Not disclosed', '6 months', 'USD 500/month', 'Unpaid leave available']) {
    const unknown = listing(detail)
    assert.equal(unknown.pay, null)
    assert(visible(unknown, { min: 4 }))
    assert(!visible(unknown, { hideUnknown: true }))
  }
  const old = listing('1 year ago', 'LinkedIn')
  assert.equal(old.posted, now - 365 * 86400000)
  assert(!visible(old, {}, 168))
  assert.equal(old.minMonths, null)
  const recent = listing('30m ago', 'LinkedIn')
  assert.equal(recent.posted, now - 1800000)
  assert(visible(recent, {}, 24))
  assert.equal(listing('1mo ago').posted, now - 30 * 86400000)
  assert.equal(
    listing('1 year ago', 'LinkedIn', undefined, new Date(now - 10000).toISOString()).posted,
    now - 10000,
  )
  const reversed = listing('1 day ago', 'Wellfound', 'Intern - Java Developer')
  assert(ctx.matchJob(recent, reversed))
  assert(!visible(reversed, {}, 0, [{ ...recent, status: 'Confirmed', date: day(now) }]))
  assert(ctx.wasShown(recent, { 'shown:sample|internjavadeveloper': true }))
  assert(ctx.wasShown(reversed, { 'shown:sample|javadeveloperintern': true }))
  assert(!ctx.matchJob(recent, { ...reversed, company: 'Other' }))
  assert(!ctx.matchJob(recent, { ...reversed, title: 'Java Developer' }))
  assert(!ctx.matchJob(recent, { ...reversed, title: 'Intern - Python Developer' }))
  console.log(
    'Portal stipend, unpaid and unknown pay, relative time and reordered internship checks passed',
  )
}
