// Activate only on a Bengaluru role search opened with the Job Desk marker.
;(() => {
  if (location.hash !== '#jobdesk-filter') return
  const start = location.href
  let timer,
    stopped = false
  const stop = () => {
    stopped = true
    clearTimeout(timer)
    observer.disconnect()
    window.jobDeskUndo?.()
    delete window.jobDeskStop
  }
  const observer = new MutationObserver((changes) => {
    if (location.href !== start) return stop()
    if (
      changes.some(
        (change) =>
          [...change.addedNodes, ...change.removedNodes].some(
            (n) =>
              n.nodeType === 1 &&
              (n.matches('a[href*="/jobs/"]') || n.querySelector('a[href*="/jobs/"]')),
          ) || change.target.parentElement?.closest('a[href*="/jobs/"]'),
      )
    ) {
      clearTimeout(timer)
      timer = setTimeout(refresh, 250)
    }
  })
  function refresh() {
    if (stopped || location.href !== start) return stop()
    observer.disconnect()
    window.jobDeskUndo?.()
    try {
      const rows = readCards('Wellfound')
      const jobs = rows.map((row) => parseCard(row, 'Wellfound')).filter(Boolean)
      if (rows.length)
        filterWellfound(
          portalPicks(jobs, [], prefs, 0, false)
            .filter((job) => !wasShown(job, exclusions))
            .map((j) => new URL(j.url).pathname),
        )
    } finally {
      observer.observe(document.body, { childList: true, subtree: true, characterData: true })
    }
  }
  let prefs = {},
    exclusions = {}
  window.jobDeskStop = stop
  addEventListener('hashchange', stop, { once: true })
  addEventListener('popstate', stop, { once: true })
  chrome.storage.local
    .get('prefs')
    .then(async (data) => {
      prefs = data.prefs || {}
      const keys = await chrome.storage.local.getKeys()
      const entries = await chrome.storage.local.get(
        keys.filter((k) => k.startsWith('shown:') || k.startsWith('log:')),
      )
      exclusions = Object.fromEntries(keys.filter((k) => k.startsWith('shown:')).map((k) => [k, true]))
      for (const j of jobHistory(entries)) for (const k of portalKeys(j)) exclusions[k] = true
    })
    .catch(() => {})
    .finally(refresh)
})()
