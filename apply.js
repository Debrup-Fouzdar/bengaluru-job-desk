// The actual employer field receives the answer. No answers are copied to storage.
function questionText(x) {
  return (
    x.labels?.[0]?.innerText ||
    x.getAttribute('aria-label') ||
    x.closest('fieldset')?.querySelector('legend')?.innerText ||
    x.placeholder ||
    x.name ||
    x.id ||
    'Required question'
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 250)
}
async function askApplicant(field, question, job) {
  await chrome.runtime.sendMessage({ type: 'waiting', text: question })
  field?.scrollIntoView({ block: 'center' })
  const holder = document.createElement('div')
  holder.style.cssText =
    'position:fixed!important;top:10px!important;right:12px!important;z-index:2147483647!important;max-width:min(360px,90vw)!important'
  const panel = holder.attachShadow({ mode: 'closed' })
  const box = document.createElement('div')
  box.style.cssText =
    'background:#142434;color:#eff6ff;padding:17px;border-radius:14px;box-shadow:0 5px 28px #0006;font:15px/1.45 system-ui'
  panel.append(box)
  const title = document.createElement('strong')
  title.textContent = 'Job desk · ' + (job || 'Answer needed')
  box.append(title)
  for (const text of [
    question,
    'Answer on the employer page, then continue. Check the entire form first. Continuing can submit this application.',
  ]) {
    const line = document.createElement('p')
    line.textContent = text
    box.append(line)
  }
  document.body.append(holder)
  field?.focus({ preventScroll: true })
  const action = await new Promise((resolve) => {
    const finish = (value) => {
      clearTimeout(timeout)
      chrome.runtime.onMessage.removeListener(cancel)
      resolve(value)
    }
    const timeout = setTimeout(() => finish('skip'), 15 * 60 * 1000)
    const cancel = (m) => {
      if (m === 'cancelPrompt') finish('skip')
    }
    chrome.runtime.onMessage.addListener(cancel)
    for (const [text, value] of [
      ['Continue', 'continue'],
      ['Skip job', 'skip'],
      ['Stop queue', 'stop'],
    ]) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = text
      b.style.cssText =
        'padding:8px 10px;border:0;border-radius:7px;margin:4px 5px 0 0;cursor:pointer;color:#09241e;background:' +
        (value === 'continue' ? '#67e2c1' : '#dce7ef')
      b.onclick = (e) => {
        if (e.isTrusted) finish(value)
      }
      box.append(b)
    }
  })
  holder.remove()
  const ok = await chrome.runtime.sendMessage({ type: 'answered', action })
  return ok ? action : 'skip'
}
async function assist(expected, profile, pdf, send, job = '') {
  if (location.href !== expected) return 'Page changed. Reopen Job desk.'
  const forms = [...document.forms].filter((f) =>
    f.querySelector('input[type=email],input[name=email],input#email'),
  )
  if (forms.length !== 1) return 'Open the application form first. Embedded forms need manual entry.'
  const form = forms[0]
  const visible = (x) => !!x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden'
  const safe = () =>
    location.href === expected &&
    form.isConnected &&
    (!form.hasAttribute('action') || new URL(form.action, expected).origin === location.origin)
  if (!safe()) return 'External form destination. Review manually.'
  const fields = () =>
    [...form.querySelectorAll('input,textarea,select')].filter(
      (x) =>
        !x.disabled &&
        !['hidden', 'button', 'submit', 'reset'].includes(x.type) &&
        (visible(x) || x.type === 'file'),
    )
  const full = profile.first + ' ' + profile.last
  const map = {
    currentcity: profile.city,
    currentlocation: profile.city,
    collegename: profile.college,
    graduationyear: profile.year,
    yearofgraduation: profile.year,
    firstname: profile.first,
    lastname: profile.last,
    fullname: full,
    name: full,
    email: profile.email,
    emailaddress: profile.email,
    phone: profile.phone,
    phonenumber: profile.phone,
    mobile: profile.phone,
    github: profile.github,
    githuburl: profile.github,
    urlsgithub: profile.github,
    linkedin: profile.linkedin,
    linkedinprofile: profile.linkedin,
    linkedinurl: profile.linkedin,
    urlslinkedin: profile.linkedin,
  }
  const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, '')
  const identify = (x) => [questionText(x), x.name, x.id].map(norm).find((k) => Object.hasOwn(map, k))
  const resume = (x) =>
    x.type === 'file' && /resume|résumé|\bcv\b/i.test([questionText(x), x.id, x.name].join(' '))
  const binary = pdf ? atob(pdf.content.split(',')[1]) : ''
  const samePdf = async (x) => {
    if (!pdf || x?.files?.length !== 1 || x.files[0].name !== pdf.name) return false
    const bytes = new Uint8Array(await x.files[0].arrayBuffer())
    return bytes.length === binary.length && bytes.every((v, i) => v === binary.charCodeAt(i))
  }
  let n = 0,
    attached = false
  for (const x of fields()) {
    if (resume(x) && !attached && pdf) {
      if (!x.files.length) {
        const dt = new DataTransfer()
        dt.items.add(
          new File([Uint8Array.from(binary, (c) => c.charCodeAt(0))], pdf.name, {
            type: 'application/pdf',
          }),
        )
        x.files = dt.files
        for (const t of ['input', 'change']) x.dispatchEvent(new Event(t, { bubbles: true }))
      }
      attached = await samePdf(x)
      continue
    }
    const k = identify(x)
    if (
      !k ||
      !['text', 'email', 'tel', 'url', 'number'].includes(x.type) ||
      x.readOnly ||
      !map[k] ||
      x.value
    )
      continue
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(x, map[k])
    for (const t of ['input', 'change']) x.dispatchEvent(new Event(t, { bubbles: true }))
    n++
  }
  const report = n + ' fields filled. ' + (attached ? 'Résumé attached. ' : 'Check résumé. ')
  if (!send) return report + 'Review before submitting.'
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const acknowledged = new Set()
  for (let pass = 0; pass < 40; pass++) {
    await wait(pass ? 250 : 850)
    if (!safe()) return 'Form changed. Review manually.'
    const inputs = fields()
    const buttons = [...form.querySelectorAll('button,input[type=submit],[role=button]')].filter(
      (x) =>
        visible(x) &&
        /^(submit( my| your)? application|submit|apply( now| for this job)?)$/i.test(
          (x.innerText || x.value || x.getAttribute('aria-label') || '').trim(),
        ),
    )
    const challenge = document.querySelector(
      '[class*="captcha" i],iframe[src*="captcha" i],[name*="captcha" i],iframe[src*="challenges.cloudflare.com"]',
    )
    if (challenge) return report + 'Verification detected. Finish on the employer page.'
    if (
      /agree to|consent to|by (clicking|submitting|applying)/i.test(form.innerText) ||
      inputs.some((x) => x.type === 'checkbox' && /consent|agree|policy|terms/i.test(questionText(x)))
    ) {
      return report + 'Review consent and submit personally.'
    }
    if (!(await samePdf(inputs.find(resume)))) return report + 'Verify the PDF upload manually.'
    const confirmed = (k) => inputs.some((x) => identify(x) === k && map[k] && x.value === map[k])
    if (
      !(confirmed('email') || confirmed('emailaddress')) ||
      !(confirmed('name') || confirmed('fullname') || (confirmed('firstname') && confirmed('lastname')))
    )
      return report + 'Check applicant identity and email.'
    const missing =
      inputs.find((x) => {
        const required =
          x.required || x.getAttribute('aria-required') === 'true' || /\*\s*$/.test(questionText(x))
        if (x.getAttribute('aria-invalid') === 'true' || x.validity?.valid === false) return true
        if (x.type === 'radio') return required && !inputs.some((y) => y.name === x.name && y.checked)
        if (x.type === 'checkbox') return required && !x.checked
        if (x.type === 'file') return required && !x.files.length
        return !x.value.trim() && (required || (!acknowledged.has(x) && /\?/.test(questionText(x))))
      }) ||
      [
        ...form.querySelectorAll(
          '[aria-invalid=true],[role=combobox][aria-required=true],[role=checkbox][aria-required=true]',
        ),
      ].find(
        (x) =>
          visible(x) &&
          (x.getAttribute('aria-invalid') === 'true' ||
            (!x.value && !x.innerText.trim() && x.getAttribute('aria-checked') !== 'true')) &&
          !acknowledged.has(x),
      )
    if (missing) {
      const action = await askApplicant(missing, questionText(missing), job)
      if (action !== 'continue') return report + 'Skipped for review.'
      acknowledged.add(missing)
      continue
    }
    if (!form.checkValidity()) return report + 'A hidden or custom question needs review.'
    if (buttons.length !== 1 || buttons[0].hasAttribute('formaction'))
      return report + 'Check the submit control.'
    const submit = buttons[0]
    if (
      submit.disabled ||
      submit.getAttribute('aria-disabled') === 'true' ||
      form.querySelector('[aria-busy="true"],[role=progressbar]')
    ) {
      if (pass < 25) continue
      return report + 'Form is still busy or disabled.'
    }
    if (
      !safe() ||
      !(await chrome.runtime.sendMessage('begin')) ||
      !safe() ||
      !submit.isConnected ||
      !form.checkValidity()
    )
      return 'Application stopped. Check the form.'
    submit.click()
    return 'Attempted. Check the employer confirmation before retrying.'
  }
  return report + 'Further review required.'
}
