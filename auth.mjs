import {signInPage} from './signin.mjs'
import {createHash,randomBytes} from 'node:crypto'
import {createServer} from 'node:http'
import {execFile} from 'node:child_process'
import {saveConfig,loadConfig} from './config.mjs'

const sha256=b=>createHash('sha256').update(b).digest('base64url')
const openers={
  darwin:'open',win32:'cmd',linux:'xdg-open'
}
export function openBrowser(url){
  const cmd=openers[process.platform]||'xdg-open'
  if(cmd==='cmd')execFile('cmd',['/c','start','',url],()=>{})
  else execFile(cmd,[url],()=>{})
}
async function register(origin,name){
  const res=await fetch(origin+'/oauth/register',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({client_name:name,redirect_uris:['http://127.0.0.1/callback'],grant_types:['authorization_code'],
      response_types:['code'],token_endpoint_auth_method:'none'})})
  if(!res.ok)throw Error('Could not register this device ('+res.status+'). Set KUGU_API_KEY instead.')
  return res.json()
}
async function clientId(origin,name){
  const config=await loadConfig()
  if(config.client_id&&config.origin===origin)return config.client_id
  const client=await register(origin,name)
  return client.client_id
}
function waitForCode(port,state,timeoutMs){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{server.close();reject(Error('Sign-in timed out. Run kugu login again.'))},timeoutMs)
    const server=createServer((req,res)=>{
      const u=new URL(req.url,'http://127.0.0.1')
      if(u.pathname!=='/callback'){res.writeHead(404);return res.end()}
      const respond=status=>{
        res.writeHead(status==='failed'?400:200,{
          'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
          'Referrer-Policy':'no-referrer',
          'Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'"
        })
        res.end(signInPage(status))
      }
      const code=u.searchParams.get('code')
      if(u.searchParams.get('state')!==state)return respond('failed')
      server.close()
      clearTimeout(timer)
      if(u.searchParams.get('error')==='access_denied'){
        respond('cancelled')
        return reject(Error('Sign-in was cancelled.'))
      }
      if(!code||u.searchParams.has('error')){
        respond('failed')
        return reject(Error('Sign-in did not complete. Run kugu login again.'))
      }
      resolve({code,respond})
    })
    server.on('error',reject)
    server.listen(port,'127.0.0.1')
  })
}
export async function login({origin='https://kugu.ai',scope='live',timeoutMs=300000,open=openBrowser}={}){
  const base=new URL(origin)
  if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))throw Error('Use HTTPS.')
  const id=await clientId(base.origin,'Kugu CLI')
  const verifier=randomBytes(32).toString('base64url')
  const state=randomBytes(16).toString('hex')
  const port=await new Promise((resolve,reject)=>{
    const s=createServer()
    s.on('error',reject)
    s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})
  })
  const redirect=`http://127.0.0.1:${port}/callback`
  const pending=waitForCode(port,state,timeoutMs)
  const authorize=new URL('/oauth/authorize',base.origin)
  authorize.search=new URLSearchParams({response_type:'code',client_id:id,redirect_uri:redirect,
    code_challenge:sha256(verifier),code_challenge_method:'S256',scope,state}).toString()
  console.error('Opening Kugu sign-in in your browser…')
  console.error(authorize.href)
  open(authorize.href)
  const {code,respond}=await pending
  try{
    const res=await fetch(base.origin+'/oauth/token',{method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:redirect,
        client_id:id,code_verifier:verifier})})
    const token=await res.json().catch(()=>({}))
    if(!res.ok||!token.access_token)throw Error(token.error_description||token.error||'Kugu did not return a key. Run kugu login again.')
    await saveConfig({client_id:id,api_key:token.access_token,origin:base.origin,key_id:token.kugu_key_id||null})
    respond('success')
    return token
  }catch(error){
    respond('failed')
    throw error
  }
}
