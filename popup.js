const $ = (id) => document.getElementById(id)
$('desk').onclick = () => chrome.tabs.create({ url: 'desk.html' })

$('ok').onchange = () => ($('send').disabled = !$('ok').checked)
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab.url?.startsWith('https://')) return
  const url = new URL(tab.url)
  if (url.origin === 'https://mail.google.com') {
    const k = 'draft' + tab.id,
      draft = (await chrome.storage.session.get(k))[k]
    const { pdf } = await chrome.storage.local.get('pdf')
    $('role').textContent = 'Gmail attachment'
    $('hint').textContent = 'Open a new draft from Job desk with a saved résumé.'
    if (!draft || Date.now() - draft.time > 1800000 || !pdf) return
    $('hint').textContent = draft.to + ' · ' + draft.subject
    const b = document.createElement('button')
    b.textContent = 'Attach ' + pdf.name
    b.className = 'go'
    $('msg').after(b)
    b.onclick = async () => {
      b.disabled = true
      try {
        const [r] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: attachInCompose,
          args: [draft.to, draft.subject, pdf],
        })
        $('msg').textContent = r.result
      } catch {
        $('msg').textContent = 'Check attachments. Add the PDF manually if missing.'
      }
    }
    return
  }
  const portal = ['LinkedIn', 'Naukri', 'Wellfound'].find(
    (k) =>
      (k === 'LinkedIn' && url.hostname === 'in.linkedin.com') ||
      url.hostname.replace(/^www[.]/, '') === k.toLowerCase() + '.com',
  )
  if (portal) {
    const id = key(tab.url),
      db = chrome.storage.local,
      log = 'log:' + id
    const importButton = $('importJobs')
    importButton.hidden = false
    const linkedSearch = portal === 'LinkedIn' && url.pathname.startsWith('/jobs/search')
    const filterPage = portal === 'Wellfound' && !/^\/jobs\/\d/.test(url.pathname)
    if (filterPage) importButton.textContent = 'Filter & import Wellfound jobs'
    const applyFilter = (allowed) =>
      chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: filterWellfound,
        args: [allowed],
      })
    const linkedin = portal === 'LinkedIn'
    const direct = linkedin && url.pathname.startsWith('/jobs/view/')
    const results = document.createElement('div')
    if (linkedin) {
      $('msg').after(results)
      importButton.textContent = direct ? 'Read this LinkedIn job' : 'Import visible LinkedIn jobs'
      const restart = document.createElement('a')
      restart.textContent = 'Fresh Bengaluru internship search ↗'
      restart.href =
        'https://www.linkedin.com/jobs/search-results/?keywords=Software+Developer+Intern+Bengaluru&location=Bengaluru%2C+Karnataka%2C+India&f_E=1&sortBy=DD'
      restart.target = '_blank'
      restart.rel = 'noopener noreferrer'
      results.after(restart)
    }
    const readPage = async () => {
      const [entry] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: readCards,
        args: [portal],
      })
      if (!Array.isArray(entry?.result)) throw Error('Page unavailable')
      return entry.result
    }
    function populate(cards) {
      const row = cards.find((c) => key(c.url) === id)
      if (!row) return
      if (['Expired', 'Already applied'].includes(row.text)) {
        $('portal').hidden = true
        $('msg').textContent =
          row.text === 'Expired'
            ? 'This listing did not load. Try the other results.'
            : 'Already applied or closed.'
        return
      }
      for (const k of ['company', 'title', 'loc']) {
        const field = $('portal').elements.namedItem(k)
        if (!field.value && row[k]) field.value = row[k]
      }
    }
    importButton.onclick = async () => {
      importButton.disabled = true
      try {
        if (filterPage) await applyFilter(null)
        const hideRepeats = (urls) =>
          chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: hideSeenRows,
            args: [portal, urls],
          })
        const isList = linkedSearch || (portal === 'Naukri' && !url.pathname.includes('/job-listings-'))
        if (isList) await hideRepeats([])
        results.replaceChildren()
        let cards = await readPage()
        if (linkedin && !cards.some((c) => c.title)) {
          await new Promise((resolve) => setTimeout(resolve, 700))
          cards = await readPage()
        }
        if (linkedin) populate(cards)
        const cache = 'cards:' + portal,
          state = await db.get(null)
        const history = jobHistory(state)
        const old = (state[cache] || []).filter(
          (j) => Date.now() - j.imported < 86400000 && !blocked(j, history),
        )
        const merged = new Map(old.map((j) => [j.id, j]))
        let added = 0
        const importedAt = Date.now()
        for (const card of cards) {
          const j = parseCard(card, portal, importedAt)
          if (!j || blocked(j, history)) {
            merged.delete(key(card.url))
            continue
          }
          if (!merged.has(j.id)) added++
          merged.set(j.id, j)
        }
        if (isList) {
          const repeats = cards.filter((c) => {
            const job = { ...c, id: key(c.url) }
            return wasShown(job, state) || history.some((other) => matchJob(job, other))
          })
          if (repeats.length) await hideRepeats(repeats.map((c) => c.url))
        }
        const list = [...merged.values()].sort((a, b) => b.imported - a.imported).slice(0, 120)
        if (cards.length) await db.set({ [cache]: list })
        const picks = portalPicks(list, history, state.prefs, 0, false).filter(
          (job) => !wasShown(job, state),
        )
        const count = picks.length
        if (filterPage && cards.length) await applyFilter(picks.map((j) => new URL(j.url).pathname))
        if (linkedin) {
          const currentIds = new Set(cards.map((c) => key(c.url)))
          const matches = picks.filter((j) => currentIds.has(j.id))
          const failed = cards.some((c) => c.text === 'Expired')
          const readable = cards.filter(
            (c) => c.title && !['Expired', 'Already applied'].includes(c.text),
          ).length
          const previous = cards.filter((c) => wasShown({ ...c, id: key(c.url) }, state)).length
          $('msg').textContent =
            (failed ? 'Selected job unavailable. ' : '') +
            (readable
              ? readable +
                ' readable · ' +
                matches.length +
                ' new matches. ' +
                (matches.length
                  ? 'Open a listing below.'
                  : previous
                    ? 'Check Previously shown or load more jobs.'
                    : 'Check role, pay and experience filters or try another page.')
              : cards.length
                ? 'Only closed or applied jobs found. Try another page.'
                : 'No readable Bengaluru listings. Scroll the list or open a job title in a new tab and try again.')
          for (const job of matches.slice(0, 10)) {
            const a = document.createElement('a')
            a.href = job.id + '/'
            a.target = '_blank'
            a.rel = 'noopener noreferrer'
            a.textContent = job.title + ' · ' + job.company + ' ↗'
            a.style.cssText = 'display:block;padding:8px 0;overflow-wrap:anywhere'
            results.append(a)
          }
          return
        }
        $('msg').textContent = cards.length
          ? added +
            ' new · ' +
            count +
            ' matches before date and hybrid filters. ' +
            (linkedSearch
              ? 'Scroll the results and import more. Open a match directly from Job Desk.'
              : count < 10
                ? 'Load more results and import again.'
                : 'Open Job Desk to review.')
          : 'No readable Bengaluru cards. Open a search results page, scroll through jobs and try again. You can also track one job manually.'
      } catch {
        $('msg').textContent =
          'Could not read this page. Refresh the search results and reopen Job Desk.'
      } finally {
        importButton.disabled = false
      }
    }
    const existing = (await db.get(log))[log]
    $('role').textContent = portal + ' · Manual application'
    $('hint').textContent = linkedSearch
      ? 'Import the left-hand list even if the detail pane failed. Select a working listing to track it.'
      : 'Save before applying to watch for a new success message on this page. Check the portal if you leave this tab.'
    if (!(
      (/\/jobs\/view\//.test(id) && portal === 'LinkedIn') ||
      (portal === 'Naukri' && /\/job-listings-/i.test(url.pathname)) ||
      (portal === 'Wellfound' && /\/jobs\/[0-9]/.test(url.pathname))
    )) {
      $('msg').textContent =
        'Import the results loaded on this page or open a single listing to track it.'
      return
    }
    if (existing && existing.status !== 'Saved') {
      $('msg').textContent = 'Already marked applied.'
      return
    }
    const f = $('portal')
    f.hidden = false
    f.oninput = ({ target }) => {
      if (target.tagName === 'INPUT' && /^\s/.test(target.value)) target.value = target.value.trimStart()
    }
    if (existing)
      for (const k of ['company', 'title', 'loc']) f.elements.namedItem(k).value = existing[k]
    if (linkedin && !existing)
      readPage()
        .then(populate)
        .catch(() => {})
    f.onsubmit = async (e) => {
      e.preventDefault()
      const j = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]))
      if (!city(j.loc)) {
        $('msg').textContent = 'Only listings explicitly tied to Bengaluru.'
        return
      }
      if (blocked({ ...j, id }, jobHistory(await db.get(null)))) {
        $('msg').textContent = 'Already applied or pending. Check Applications.'
        return
      }
      const status = e.submitter === $('done') ? 'Confirmed' : 'Saved'
      await db.set({
        [log]: {
          ...j,
          source: portal,
          url: portal === 'LinkedIn' ? id : url.origin + url.pathname,
          id,
          date: day(),
          status,
        },
      })
      f.hidden = true
      $('msg').textContent = status
      if (status === 'Saved') {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: watchReceipt,
            args: [tab.url, log],
          })
          $('msg').textContent = 'Saved. Watching this listing for a confirmation for 30 minutes.'
        } catch {
          $('msg').textContent = 'Saved. Confirm the application manually when complete.'
        }
      }
    }
    return
  }
  if (!hosts.includes(url.hostname)) return
  const id = key(tab.url),
    db = chrome.storage.local,
    data = await db.get(null),
    j = data.jobs?.find((item) => item.id === id)
  if (!j) {
    $('msg').textContent = 'No verified match in your scan. Use the employer form manually.'
    return
  }
  $('role').textContent = j.title
  $('company').textContent = j.company + ' · ' + j.loc
  if (blocked(j, jobHistory(data)) || (data['log:' + id] && data['log:' + id].status !== 'Saved')) {
    $('msg').textContent = 'Already confirmed or pending. Review Applications first.'
    return
  }
  if (!data.profile || !data.pdf) {
    $('msg').textContent = 'Save your profile and résumé in Job desk first.'
    return
  }
  $('hint').textContent =
    data.profile.first +
    ' ' +
    data.profile.last +
    ' · ' +
    data.profile.email +
    ' · ' +
    data.pdf.name +
    ' · ' +
    data.pdf.date +
    '. Filling shares your details with this site.'
  $('actions').hidden = false
  $('fill').onclick = () => run(false)
  $('send').onclick = () => {
    if ($('ok').checked) run(true)
  }
  async function run(send) {
    $('actions').hidden = true
    const session = 'fill' + tab.id
    await chrome.storage.session.set({
      [session]: { id, time: Date.now(), origin: url.origin, auto: send },
    })
    try {
      const result = await chrome.tabs.sendMessage(tab.id, send ? 'auto' : 'fill')
      $('msg').textContent = result || 'Review the form.'
    } catch {
      $('msg').textContent = 'Reload this page and try again.'
    }
  }
}
init()

// Only the current tab after the user clicks Save. No portal form automation.
function watchReceipt(expected, log) {
  if (location.href !== expected) return
  const selector = '[role="alert"],[role="status"],[role="dialog"] h2,[role="dialog"] h3,h1'
  function receipt() {
    return [...document.querySelectorAll(selector)].some(
      (el) =>
        el.getClientRects().length &&
        /^(?:your application (?:has been |was )?(?:successfully )?(?:submitted|sent|received)|application (?:submitted|sent) successfully|you(?:'ve| have) successfully applied|thank you for applying)(?:[.!]| to | for |$)/i.test(
          el.innerText.trim(),
        ),
    )
  }
  if (receipt()) return
  const stopAt = Date.now() + 1800000
  const timer = setInterval(async () => {
    if (location.href !== expected || Date.now() >= stopAt) return clearInterval(timer)
    if (!receipt()) return
    clearInterval(timer)
    const db = chrome.storage.local
    const entry = (await db.get(log))[log]
    if (entry?.status !== 'Saved') return
    const date = new Date(Date.now() + 19800000).toISOString().slice(0, 10)
    await db.set({
      [log]: {
        ...entry,
        status: 'Confirmed',
        applied: date,
        date,
        note: 'Success message on tracked portal tab',
      },
    })
  }, 1000)
}
