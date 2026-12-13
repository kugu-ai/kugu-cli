#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {DEFAULT_ORIGIN,estimate,submit,status,wait,download,usage,jobs,keys,createKey,revokeKey} from './client.mjs'
import {loadConfig,clearConfig} from './config.mjs'
import {login} from './auth.mjs'

const pkg=JSON.parse(await readFile(fileURLToPath(new URL('./package.json',import.meta.url)),'utf8'))
const help=`Kugu ${pkg.version} · App Store screenshot design

  kugu login [--live]         Sign in with your Kugu account (opens a browser)
  kugu logout                 Revoke the login key and clear this device
  kugu keys                   List API keys on this account
  kugu keys create --name X [--live]   Create a key (live needs approved access)
  kugu keys revoke ID         Revoke a key
  kugu whoami                 Show the signed-in key and remaining images
  kugu jobs                   List recent generations for this key
  kugu estimate --num-images 3
  kugu generate a.png b.png c.png --app "My App" [--num-images 3] [--brief "..."]
                [--out folder] [--yes] [--no-wait] [--idempotency-key unique-id]
  kugu status ID
  kugu download ID [--out folder]
  kugu mcp

Sign in with kugu login, or set KUGU_API_KEY. Live keys spend 97 US cents per
output and need --yes to confirm. Test keys render fixed layouts for free.
https://kugu.ai/developers/cli/`
async function run(){
  const str={type:'string'},bool={type:'boolean'}
  const {positionals:[cmd,...args],values:v}=parseArgs({allowPositionals:true,options:{
    help:{...bool,short:'h'},version:bool,app:str,brief:str,'num-images':str,num_images:str,out:str,
    'no-wait':bool,'idempotency-key':str,'api-key':str,yes:bool,live:bool,name:str,origin:str,callback:str
  }})
  if(v.version)return console.log(pkg.version)
  if(!cmd||cmd==='help'||v.help)return console.log(help)
  if(cmd==='mcp')return import('./mcp.mjs')
  const auth=v['api-key']?{key:v['api-key']}:{}
  const n=Number(v['num-images']??v.num_images??3)
  const print=data=>console.log(JSON.stringify(data,null,2))
  if(cmd==='estimate')return print(estimate(n))
  if(cmd==='login'){
    const config=await loadConfig()
    const origin=v.origin||process.env.KUGU_ORIGIN||config.origin||'https://kugu.ai'
    const token=await login({origin,scope:v.live?'live':'test'})
    const u=await usage({key:token.access_token,origin})
    return print({signed_in:true,mode:u.mode,remaining:u.remaining})
  }
  if(cmd==='logout'){
    const config=await loadConfig()
    // Only revoke the stored login. An API key supplied by CI is independent.
    let revoked=false
    try{
      if(config.api_key&&config.key_id){
        await revokeKey(config.key_id,{key:config.api_key,origin:config.origin||DEFAULT_ORIGIN})
        revoked=true
      }
    }catch{
      // Still clear the local credentials if the service is unreachable.
    }
    await clearConfig()
    if(config.api_key&&!revoked)
      throw Error('Signed out locally. Could not confirm key revocation. Revoke the key in your Kugu dashboard at '+(config.origin||DEFAULT_ORIGIN)+'/developers/keys/')
    return console.log(revoked?'Signed out. The login key was revoked.':'No saved login. Environment keys are unchanged.')
  }
  if(cmd==='whoami'||cmd==='usage')return print(await usage(auth))
  if(cmd==='keys'){
    if(args[0]==='create'){
      const name=v.name||args[1]
      if(!name)throw Error('Use: kugu keys create --name "My script" [--live]')
      const made=await createKey({name,mode:v.live?'live':'test'},auth)
      console.error('Key ID '+made.id+'. Save the token now — it is shown once.')
      return print(made)
    }
    if(args[0]==='revoke'){
      if(!args[1])throw Error('Use: kugu keys revoke KEY_ID')
      return print(await revokeKey(args[1],auth))
    }
    return print(await keys(auth))
  }
  if(cmd==='jobs')return print(await jobs(auth))
  if(cmd==='status')return print(await status(args[0],auth))
  let job
  if(cmd==='generate'){
    if(!v.app)throw Error('Provide --app "App name".')
    const u=await usage(auth)
    const price=u.mode==='test'?0:estimate(n).live_usd_cents
    console.error(`Estimate: ${n} image${n===1?'':'s'} · ${u.mode} · ${price?('$'+(price/100).toFixed(2)):('free')} · ${u.remaining} remaining`)
    if(u.remaining<n)throw Error(`Only ${u.remaining} images remaining; this job needs ${n}.`)
    if(u.mode!=='test'&&!(v.yes||process.env.KUGU_ALLOW_LIVE==='1'))
      throw Error(`Live generation costs $${(price/100).toFixed(2)}. Re-run with --yes to confirm.`)
    const retry=v['idempotency-key']
    if(retry)console.error('Idempotency key for retries:',retry)
    job=await submit({app_name:v.app,screens:args,num_images:n,brief:v.brief,callback_url:v.callback}, {auth,idem:retry})
    if(job._idem_reused)console.error('Reused the idempotency key from your last identical submission.')
    console.error('Generation:',job.id)
    if(v['no-wait'])return print(job)
  }else if(cmd==='download')job=await status(args[0],auth)
  else throw Error(help)
  job=await wait(job,auth)
  print({...job,files:await download(job,v.out,auth)})
}
run().catch(err=>{console.error(err.message);process.exitCode=1})
