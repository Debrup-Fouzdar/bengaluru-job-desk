const sources={
 greenhouse:{enterpret:'Enterpret',cloudsek:'CloudSEK',instawork:'Instawork',zyngaearlycareers:'Zynga',razorpaysoftwareprivatelimited:'Razorpay',meesho:'Meesho',postman:'Postman',rubrik:'Rubrik',stripe:'Stripe',phonepe:'PhonePe',twilio:'Twilio',grafanalabs:'Grafana Labs',atlassian:'Atlassian'},
 lever:{hevodata:'Hevo Data',Wayground:'Wayground',weekdayworks:'Weekday',merklescience:'Merkle Science',jobtwine:'JobTwine',fampay:'Fam',paytm:'Paytm',sprinto:'Sprinto',slice:'slice',porter:'Porter',zeta:'Zeta',dunzo:'Dunzo'}
}
const hosts=['jobs.lever.co','job-boards.greenhouse.io','boards.greenhouse.io']
const city=s=>/\b(bangalore|bengaluru)\b/i.test(s)
const day=(d=Date.now())=>new Date(d+19800000).toISOString().slice(0,10)
function key(url){
 const u=new URL(url)
 if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('Use a direct HTTPS link')
 const p=u.pathname.replace(/\/$/,'')
 if(u.hostname==='jobs.lever.co')return u.origin+p.replace(/\/apply$/,'')
 if(u.hostname.endsWith('.greenhouse.io'))return 'https://job-boards.greenhouse.io'+p
 if(['linkedin.com','www.linkedin.com'].includes(u.hostname)){
 const id=p.match(/(\d{6,})$/)?.[1]||u.searchParams.get('currentJobId')
 if(id&&/^\d+$/.test(id))return 'https://www.linkedin.com/jobs/view/'+id
 }
 return u.origin+p
}
function parseJob(raw,company,site){
 const lev=site==='lever', title=lev?raw.text:raw.title, loc=lev?[...new Set([raw.categories?.location,...(raw.categories?.allLocations||[])].filter(Boolean))].join(' / '):raw.location?.name
 const url=lev?raw.applyUrl:raw.absolute_url
 if(!title||!city(loc)||!url||!url.startsWith('https://'))return
 if(/\b(senior|sr|staff|principal|manager|lead|director|architect|head|ii|iii|iv|[2-9]\+? years?)\b/i.test(title))return
 if(!/\b(intern(ship)?s?|trainee|graduate|fresher|junior|jr|associate|apprentice|entry.level|sde ?1|engineer (i|1)|developer (i|1))\b/i.test(title+' '+(raw.categories?.commitment||'')))return
 if(!/software|engineer|developer|front.?end|back.?end|full.?stack|sde|qa\b|test|support|analyst|data|web|cloud|devops|technical|product specialist|machine learning|\b(ai|it|ece)\b/i.test(title))return
 if(/sales|marketing|recruit|civil|mechanical|accountant|design intern/i.test(title))return
 const score=Number(/intern|trainee|graduate|fresher/i.test(title))*3+Number(/software|developer|sde|web|full.?stack|react|java|front.?end|back.?end/i.test(title))*4
 const workplace=raw.workplaceType||raw.metadata?.find(m=>/workplace|work mode|work model|work arrangement/i.test(m.name))?.value||''
 return {title,loc,workplace,company,url,id:key(url),score,source:lev?'Lever':'Greenhouse'}
}
if(typeof module!=='undefined')module.exports={parseJob,day,key}

function isHybrid(j){
 const mode=String(j.workplace||'').trim()
 if(/^(on[- ]?site|remote)$/i.test(mode))return false
 const text=[j.loc,j.title,mode].join(' ')
 return /\bhybrid\b/i.test(text)&&!/(no|non|not|without)[ -]+hybrid\b|hybrid (is )?not/i.test(text)
}
function applicationDate(j){return j.applied|| (j.status==='Confirmed'?j.date:'')}
function changed(j,status,date=day()){
 const applied=applicationDate(j)||(['Saved','Draft','Check receipt'].includes(status)?'':date)
 return {...j,status,date:day(),applied}
}
