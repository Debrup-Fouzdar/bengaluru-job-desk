// The dashboard owns the queue. No autonomous applications from a scheduled scan.
const selected = new Map()
let batch = null
function supported(j) {
  try {
    const u = new URL(j.url)
    return (
      city(j.loc) &&
      u.protocol === 'https:' &&
      hosts.includes(u.hostname) &&
      key(j.url) === j.id &&
      (u.hostname === 'jobs.lever.co'
        ? /^\/[^/]+\/[^/]+\/apply\/?$/.test(u.pathname)
        : /^\/[^/]+\/jobs\/\d+\/?$/.test(u.pathname))
    )
  } catch {
    return false
  }
}
function queueControls(tools, j) {
  if (!supported(j) || (j.status && j.status !== 'Saved') || $('method').value !== 'auto') return
  const b = button(tools, selected.has(j.id) ? '✓ Selected' : 'Select', () => {
    if (selected.has(j.id)) selected.delete(j.id)
    else selected.set(j.id, j)
    draw()
  })
  b.disabled = !!batch
}
function summary() {
  const auto = $('method').value === 'auto'
  $('batchControls').hidden = !auto
  $('run').textContent = 'Review & apply (' + selected.size + ')'
  $('run').disabled = !selected.size || !!batch
  $('stop').disabled = !batch
  $('method').disabled = !!batch
  $('pick').disabled = !!batch
}
$('method').onchange = () => {
  selected.clear()
  draw()
}
$('pick').onclick = () => {
  for (const j of shownJobs)
    if (supported(j) && (!j.status || j.status === 'Saved')) selected.set(j.id, j)
  draw()
}
$('clearQueue').onclick = () => {
  if (!batch) {
    selected.clear()
    draw()
  }
}
async function cancelQueue(reason) {
  const current = batch
  if (!current) return
  current.cancelled = true
  if (current.tab) chrome.tabs.sendMessage(current.tab, 'cancelPrompt').catch(() => {})
  $('progress').textContent = reason + ' Already submitted forms cannot be recalled.'
  await chrome.storage.session.remove('run:' + current.id)
}
$('stop').onclick = () => cancelQueue('Queue stopped.')
chrome.storage.onChanged.addListener((c, area) => {
  if (area === 'local' && (c.pdf || c.profile) && batch)
    cancelQueue('Profile or PDF changed. Review the remaining roles again.')
})
function fingerprint(d) {
  return JSON.stringify([d.profile, d.pdf?.revision || d.pdf?.date, d.pdf?.name])
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
$('run').onclick = async () => {
  if (batch || !selected.size) return
  const state = await db.get(null)
  if (!state.profile || !state.pdf) return alert('Save your profile and a PDF first.')
  const items = [...selected.values()]
  if (
    !confirm(
      'Apply automatically to these ' +
        items.length +
        ' listings using ' +
        state.profile.email +
        ' and ' +
        state.pdf.name +
        '? Verify eligibility, location and employer first. This shares your profile and résumé and can submit forms without another click.\n\n' +
        items.map((j) => j.company + ' — ' + j.title + ' · ' + j.loc).join('\n'),
    )
  )
    return
  const task = { id: crypto.randomUUID(), cancelled: false }
  batch = task
  draw()
  const lock = 'run:' + task.id,
    signature = fingerprint(state)
  let attempted = 0,
    skipped = 0
  try {
    await chrome.storage.session.set({ [lock]: { signature, until: Date.now() + 3600000 } })
    for (const j of items) {
      if (task.cancelled) break
      const fresh = await db.get(null),
        old = fresh['log:' + j.id]
      if (fingerprint(fresh) !== signature) {
        await cancelQueue('Applicant details changed.')
        break
      }
      const live = fresh.jobs?.find(
        (x) =>
          x.id === j.id &&
          x.title === j.title &&
          x.loc === j.loc &&
          x.company === j.company &&
          x.url === j.url,
      )
      if (
        !live ||
        blocked(live, jobHistory(fresh)) ||
        !reasonsFor(live, fresh.prefs) ||
        !supported(live) ||
        (old && old.status !== 'Saved') ||
        (fresh.failed?.length === fresh.total && fresh.total)
      ) {
        skipped++
        selected.delete(j.id)
        continue
      }
      $('progress').textContent = 'Processing ' + j.company + ' · ' + j.title
      const tab = await chrome.tabs.create({ url: 'about:blank', active: false })
      task.tab = tab.id
      const token = 'fill' + tab.id
      if (task.cancelled) break
      await chrome.storage.session.set({
        [token]: { id: j.id, origin: new URL(j.url).origin, time: Date.now(), run: lock, auto: true },
      })
      await chrome.tabs.update(tab.id, { url: j.url })
      let result
      for (let i = 0; i < 80 && !task.cancelled; i++) {
        await pause(500)
        result = (await chrome.storage.session.get(token))[token]
        if (result?.stop) {
          await cancelQueue('Stopped at your request.')
          break
        }
        if (!result || result.submitted || result.done) break
        if (result.waiting) {
          $('progress').textContent =
            j.company + ' needs your answer in the employer tab · ' + result.waiting
          i = 0
        }
      }
      if (task.cancelled) break
      const log = 'log:' + j.id,
        entry = (await db.get(log))[log]
      if (result?.submitted || entry?.status === 'Confirmed' || entry?.status === 'Check receipt')
        attempted++
      else {
        skipped++
        if (result && !result.done) await chrome.storage.session.remove(token)
        if (!entry || entry.status === 'Saved')
          await record({ ...j, note: result?.done || 'Check the form manually.' }, 'Saved')
      }
      selected.delete(j.id)
      draw()
    }
    if (!task.cancelled)
      $('progress').textContent =
        attempted +
        ' attempted · ' +
        skipped +
        ' skipped or need review. Check Applications and Shortlist.'
  } catch (e) {
    $('progress').textContent = 'Queue stopped. ' + e.message
  } finally {
    await chrome.storage.session.remove(lock)
    batch = null
    draw()
  }
}
