import {randomUUID,createHash} from 'node:crypto'
import {open,realpath,mkdir,writeFile,readFile,link,rm,access} from 'node:fs/promises'
import {resolve,join,sep,basename,isAbsolute,relative} from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {loadConfig,idemFile} from './config.mjs'

export const DEFAULT_ORIGIN='https://kugu.ai'
export const UNIT_PRICE_CENTS=97
export const DEFAULT_NUM_IMAGES=6
export function estimate(n=DEFAULT_NUM_IMAGES){
  if(!Number.isInteger(n)||n<1||n>6)throw Error('num_images must be an integer from 1 to 6.')
  return {num_images:n,live_usd_cents:n*UNIT_PRICE_CENTS}
}
function idPath(id){
  if(!/^[a-f0-9]{32}$/.test(id))throw Error('Expected a generation ID.')
  return '/generations/'+id
}
export async function credentials(auth={}){
  if(auth.key)return {key:auth.key,origin:auth.origin||process.env.KUGU_ORIGIN||DEFAULT_ORIGIN}
  if(process.env.KUGU_API_KEY)return {key:process.env.KUGU_API_KEY,origin:process.env.KUGU_ORIGIN||DEFAULT_ORIGIN}
  const config=await loadConfig()
  if(config.api_key)return {key:config.api_key,origin:config.origin||DEFAULT_ORIGIN}
  throw Error('Not signed in. Run kugu login or set KUGU_API_KEY.')
}
async function api(path,options={},auth){
  const {key,origin}=await credentials(auth)
  if(key.startsWith('kugu_test_'))throw Error('This key is retired. Run kugu login or replace KUGU_API_KEY with a live key. Each image costs $0.97.')
  const {timeout=90000,...rest}=options
  const base=new URL(origin)
  if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))throw Error('Use HTTPS.')
  const response=await fetch(base.origin+'/api/v1'+path,{...rest,redirect:'error',signal:AbortSignal.timeout(timeout),
    headers:{...rest.headers,'X-Kugu-Client':auth?.source||'cli',Authorization:'Bearer '+key}})
  if(!response.ok)throw await apiError(response)
  if(path.endsWith('.png'))return Buffer.from(await response.arrayBuffer())
  if(response.status===204)return null
  return response.json()
}
async function apiError(response){
  const data=await response.json().catch(()=>({}))
  const err=new Error(response.status+' '+(data.error||'Kugu request failed'))
  if(data.code)err.code=data.code
  if(data.remaining!==undefined)err.remaining=data.remaining
  if(data.balance_cents!==undefined)err.balanceCents=data.balance_cents
  if(data.required_cents!==undefined)err.requiredCents=data.required_cents
  if(data.job_id)err.jobId=data.job_id
  return err
}
export const usage=(auth)=>api('/usage',{},auth)
export const billing=(auth)=>api('/billing',{},auth)
export const checkoutCredits=(amount_cents,auth)=>api('/billing/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({amount_cents})},auth)
export const reconcileBilling=(payload,auth)=>api('/billing/reconcile',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload||{})},auth)
export const autoTopUp=(auth)=>api('/billing/auto-topup',{},auth)
export const updateAutoTopUp=(payload,auth)=>api('/billing/auto-topup',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload||{})},auth)
export const setupAutoTopUp=(payload,auth)=>api('/billing/auto-topup/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload||{})},auth)
export const disconnectAutoTopUp=(auth)=>api('/billing/auto-topup/method',{method:'DELETE'},auth)
export const jobs=(auth,limit)=>api('/generations'+(limit?'?limit='+encodeURIComponent(limit):''),{},auth)
export const status=(id,auth)=>api(idPath(id),{},auth)
export const keys=(auth)=>api('/keys',{},auth)
export const createKey=({name,mode},auth)=>api('/keys',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mode})},auth)
export const revokeKey=(id,auth)=>api('/keys/'+id,{method:'DELETE'},auth)
export const image=(id,index,auth)=>api(idPath(id)+'/images/'+index+'.png',{},auth)

const MAX_IMAGE=8388608
function imageBuffer(buf){
  if(buf.length>MAX_IMAGE)throw Error('Choose a regular image file up to 8 MiB.')
  if(![buf.subarray(1,4).toString()==='PNG',buf[0]===255&&buf[1]===216,buf.subarray(8,12).toString()==='WEBP'].some(Boolean))
    throw Error('Invalid image.')
}
async function screenshot(file,root){
  const path=await realpath(resolve(root||'.',file))
  if(root){
    const rel=relative(await realpath(root),path)
    if(isAbsolute(file)||isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw Error('Choose a relative file within KUGU_INPUT_DIR.')
  }
  if(!/\.(png|jpe?g|webp)$/i.test(path))throw Error('Choose PNG, JPG or WebP files.')
  const handle=await open(path,'r')
  try{
    const stat=await handle.stat()
    if(!stat.isFile()||stat.size>MAX_IMAGE)throw Error('Choose a regular image file up to 8 MiB.')
    const buf=await handle.readFile()
    imageBuffer(buf)
    return {name:basename(path),buf}
  }finally{await handle.close()}
}
function fingerprint(parts){
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex')
}
async function rememberSubmit(fp,key){
  try{await writeFile(idemFile(),JSON.stringify({fingerprint:fp,key}),{mode:0o600})}catch{}
}
async function recallSubmit(fp){
  try{
    const last=JSON.parse(await readFile(idemFile(),'utf8'))
    return last.fingerprint===fp?last.key:null
  }catch{return null}
}
export function validateCaptures(files){
  if(!Array.isArray(files)||files.length<3||files.length>6)throw Error('Provide 3 to 6 portrait captures.')
}
function jobForm({app_name,brief='',num_images=DEFAULT_NUM_IMAGES,callback_url},files){
  estimate(num_images)
  if(!app_name)throw Error('Provide app_name.')
  const form=new FormData()
  form.set('app_name',app_name);form.set('num_images',String(num_images));form.set('brief',brief)
  if(callback_url)form.set('callback_url',callback_url)
  for(const {name,buf} of files)form.append('screens',new Blob([buf]),name)
  return form
}
function sendForm(form,{auth,idem}={}){
  return api('/generations',{method:'POST',body:form,headers:{'Idempotency-Key':idem||randomUUID()},timeout:300000},auth)
}
async function storeScreenshot(url,id,index){
  const hi=String(url||'').replace(/\/\d+x\d+bb\.\w+$/,'/1242x2208bb.png')
  for(const src of new Set([hi,url])){
    if(!src)continue
    try{
      const response=await fetch(src,{signal:AbortSignal.timeout(20000)})
      if(!response.ok)continue
      const buf=Buffer.from(await response.arrayBuffer())
      imageBuffer(buf)
      return {name:`appstore-${id}-0${index+1}.png`,buf}
    }catch{
      // A resized asset can be missing or invalid. Try the original URL next.
    }
  }
  // Keep the first three slots stable. Optional later captures can be unavailable.
  if(index<3)throw Error('Could not download App Store screenshot '+(index+1)+'.')
  return null
}
export async function fetchAppStore(input,limit=3){
  estimate(limit)
  const raw=String(input||'').trim()
  let id=null,country='us'
  if(/^\d{5,15}$/.test(raw)){
    id=raw
  }else{
    let u
    try{u=new URL(raw)}catch{throw Error('Provide an Apple App Store URL (apps.apple.com/…/id123456) or numeric app ID.')}
    if(!/(^|\.)apple\.com$/i.test(u.hostname))throw Error('Only apps.apple.com URLs are supported for --app-store.')
    const cm=u.pathname.match(/^\/([a-z]{2})\//i)
    if(cm)country=cm[1].toLowerCase()
    const im=u.pathname.match(/id(\d{5,15})/)||u.searchParams.get('id')?.match(/^(\d{5,15})$/)
    if(!im)throw Error('Could not find an App Store app ID in that URL.')
    id=im[1]
  }
  const lookup=await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=${encodeURIComponent(country)}`,{signal:AbortSignal.timeout(15000)})
  if(!lookup.ok)throw Error('Apple App Store lookup failed ('+lookup.status+').')
  const data=await lookup.json()
  const app=data?.results?.[0]
  if(!app)throw Error('App not found on the App Store (id'+id+').')
  const urls=Array.isArray(app.screenshotUrls)?app.screenshotUrls.slice(0,Math.max(3,limit)):[]
  if(urls.length<3)throw Error('This App Store listing has fewer than 3 iPhone screenshots.')
  const screens=(await Promise.all(urls.map((url,i)=>storeScreenshot(url,id,i)))).filter(Boolean)
  return {
    id,country,
    appName:String(app.trackName||'App').slice(0,65),
    storeUrl:app.trackViewUrl||raw,
    genre:app.primaryGenreName||null,
    screens
  }
}
// Only a completed Apple import can attach listing metadata. Never forward a
// supplied URL, free-form metadata or a listing identifier with private captures.
export async function submitAppStore(input,meta,{auth,idem,onImport}={}){
  const store=await fetchAppStore(input,meta.num_images??DEFAULT_NUM_IMAGES)
  const app_name=meta.app_name||store.appName
  const form=jobForm({...meta,app_name},store.screens)
  form.set('listing',JSON.stringify({id:store.id,country:store.country}))
  onImport?.(app_name,store.screens.length,store.storeUrl)
  return sendForm(form,{auth,idem})
}
export async function submit(meta,{root,auth,idem,reuse=true}={}){
  validateCaptures(meta.screens)
  const files=await Promise.all(meta.screens.map(f=>screenshot(f,root)))
  const fp=fingerprint([meta.app_name,meta.num_images??DEFAULT_NUM_IMAGES,meta.brief||'',...files.map(f=>createHash('sha256').update(f.buf).digest('hex'))])
  let key=idem
  let reused=false
  if(!key&&reuse){key=await recallSubmit(fp);reused=!!key}
  key??=randomUUID()
  const job=await sendForm(jobForm(meta,files),{auth,idem:key})
  if(!idem)await rememberSubmit(fp,key)
  if(reused)Object.defineProperty(job,'_idem_reused',{value:true,enumerable:false})
  return job
}
export async function submitBuffers(meta,files,{auth,idem}={}){
  validateCaptures(files)
  const clean=files.map((f,i)=>{
    const buf=Buffer.isBuffer(f)?f:Buffer.isBuffer(f?.buf)?f.buf:Buffer.from(String(f.data||'').replace(/^data:image\/[a-z]+;base64,/,''),'base64')
    imageBuffer(buf)
    return {name:f.name||('screen-'+(i+1)+'.png'),buf}
  })
  return sendForm(jobForm(meta,clean),{auth,idem})
}
export async function wait(job,auth,onTick){
  const started=Date.now(),until=started+1200000
  while(['queued','running'].includes(job.status)){
    if(Date.now()>until)throw Error('Still processing. Run kugu download '+job.id+' later.')
    if(onTick)onTick(job,Date.now()-started)
    await sleep(3000)
    job=await status(job.id,auth)
  }
  if(onTick)onTick(job,Date.now()-started)
  return job
}
export async function download(job,dir,auth){
  if(job.status!=='succeeded')throw Error(job.error||'Job is '+job.status)
  const out=resolve(dir||'kugu-'+job.id)
  await mkdir(out,{recursive:true})
  const files=[]
  for(let i=0;i<job.num_images;i++){
    const file=join(out,'0'+(i+1)+'.png')
    try{await access(file);files.push(file);continue}catch(e){if(e.code!=='ENOENT')throw e}
    const bytes=await image(job.id,i,auth)
    const tmp=file+'.'+randomUUID()+'.part'
    await writeFile(tmp,bytes,{flag:'wx',mode:0o600})
    try{await link(tmp,file)}catch(e){if(e.code!=='EEXIST')throw e}
    finally{await rm(tmp,{force:true})}
    files.push(file)
  }
  return files
}
