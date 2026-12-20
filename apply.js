// Injected only on the approved tab. Never infer screening responses or consent.
async function assist(expected,profile,pdf,send){
 if(location.href!==expected)return 'Page changed. Reopen Job desk.'
 const forms=[...document.forms].filter(f=>f.querySelector('input[type=email],input[name=email],input#email'))
 if(forms.length!==1)return 'Open the application form first. Embedded forms need manual entry.'
 const form=forms[0],visible=x=>!!x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden'
 if(new URL(form.action).origin!==location.origin&&form.hasAttribute('action'))return 'External form destination. Review manually.'
 const fields=[...form.querySelectorAll('input,textarea,select')].filter(x=>!x.disabled&&x.type!=='hidden'&&(visible(x)||x.type==='file'))
 const full=profile.first+' '+profile.last
 const map={currentcity:profile.city,currentlocation:profile.city,collegename:profile.college,graduationyear:profile.year,yearofgraduation:profile.year,firstname:profile.first,lastname:profile.last,name:full,fullname:full,email:profile.email,emailaddress:profile.email,phone:profile.phone,phonenumber:profile.phone,mobile:profile.phone,github:profile.github,githuburl:profile.github,urlsgithub:profile.github,linkedin:profile.linkedin,linkedinprofile:profile.linkedin,linkedinurl:profile.linkedin,urlslinkedin:profile.linkedin}
 const reasons=new Set(),used=new Set()
 let n=0,attached=false
 for(const x of fields){
 const label=x.labels?.[0]?.innerText||x.getAttribute('aria-label')||''
 const norm=s=>s.toLowerCase().replace(/[^a-z]/g,'')
 const k=[label,x.name,x.id].map(norm).find(k=>Object.hasOwn(map,k))
 if(x.type==='file'){
 if(x.files.length===1&&pdf&&/resume|résumé|\bcv\b/i.test([label,x.id,x.name].join(' '))&&x.files[0].name===pdf.name&&!attached){
 const old=await x.files[0].arrayBuffer(),binary=atob(pdf.content.split(',')[1])
 if(old.byteLength===binary.length&&new Uint8Array(old).every((v,i)=>v===binary.charCodeAt(i))){attached=true;continue}
 }
 if(!/resume|résumé|\bcv\b/i.test([label,x.id,x.name].join(' '))||attached||x.files.length||!pdf){reasons.add('check attachments');continue}
 const binary=atob(pdf.content.split(',')[1]),dt=new DataTransfer()
 dt.items.add(new File([Uint8Array.from(binary,c=>c.charCodeAt(0))],pdf.name,{type:'application/pdf'}))
 x.files=dt.files;x.dispatchEvent(new Event('change',{bubbles:true}));attached=x.files.length===1;continue
 }
 if(!k||!['text','email','tel','url'].includes(x.type)||x.readOnly||!map[k]){reasons.add('review extra questions or consent');continue}
 if(x.value&&x.value!==map[k]){reasons.add('check prefilled values');continue}
 if(!x.value){
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(x,map[k])
 for(const t of ['input','change'])x.dispatchEvent(new Event(t,{bubbles:true}))
 n++
 }
 used.add(k)
 }
 const report=n+' fields filled. '+(attached?'Résumé attached. ':'Check résumé. ')
 if(!send)return report+'Review before submitting.'
 await new Promise(resolve=>setTimeout(resolve,1000))
 if(!attached||!form.querySelector('input[type=file]')?.files.length)reasons.add('verify résumé')
 if(![...used].some(k=>k.startsWith('email'))||!((used.has('firstname')&&used.has('lastname'))||used.has('name')||used.has('fullname')))reasons.add('verify name and email')
 if(document.querySelector('[class*="captcha" i],iframe[src*="captcha" i],[name*="captcha" i],iframe[src*="challenges.cloudflare.com"]'))reasons.add('verification')
 if(!form.checkValidity()||form.querySelector('[aria-invalid=true],[role=checkbox],[role=combobox],input[type=checkbox],input[type=radio]')||/agree to|consent to|by (clicking|submitting|applying)/i.test(form.innerText))reasons.add('manual review')
 const buttons=[...form.querySelectorAll('button,input[type=submit]')].filter(x=>visible(x)&&!x.disabled&&x.type==='submit'&&/^(submit( application)?|apply( now)?)$/i.test((x.innerText||x.value).trim()))
 if(buttons.length!==1||buttons[0].hasAttribute('formaction'))reasons.add('check submit button')
 if(location.href!==expected||!form.isConnected||[...form.querySelectorAll('input,select,textarea')].some(x=>visible(x)&&!fields.includes(x)&&x.type!=='submit'))reasons.add('form changed')
 if(reasons.size)return report+'Stopped. '+[...reasons].join(', ')+'.'
 if(!await chrome.runtime.sendMessage('begin')||location.href!==expected||!form.isConnected||!form.checkValidity())return 'Review this application manually.'
 buttons[0].click()
 return 'Attempted. Check the employer confirmation before retrying.'
}
