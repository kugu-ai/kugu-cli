#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {
  DEFAULT_ORIGIN,DEFAULT_NUM_IMAGES,validateCaptures,estimate,submit,submitAppStore,status,wait,download,
  usage,billing,checkoutCredits,autoTopUp,updateAutoTopUp,setupAutoTopUp,disconnectAutoTopUp,
  jobs,keys,createKey,revokeKey
} from './client.mjs'
import {loadConfig,clearConfig} from './config.mjs'
import {login,openBrowser} from './auth.mjs'

const pkg=JSON.parse(await readFile(fileURLToPath(new URL('./package.json',import.meta.url)),'utf8'))
const color=process.stdout.isTTY&&!process.env.NO_COLOR
const c={
  bold:s=>color?`\x1b[1m${s}\x1b[0m`:s,
  dim:s=>color?`\x1b[2m${s}\x1b[0m`:s,
  cyan:s=>color?`\x1b[36m${s}\x1b[0m`:s,
  green:s=>color?`\x1b[32m${s}\x1b[0m`:s,
  yellow:s=>color?`\x1b[33m${s}\x1b[0m`:s,
  red:s=>color?`\x1b[31m${s}\x1b[0m`:s
}
const usd=cents=>'$'+((Number(cents)||0)/100).toFixed(2)
function table(headers,rows){
  const widths=headers.map((h,i)=>Math.max(h.length,...rows.map(r=>String(r[i]??'').length)))
  const fmt=row=>row.map((cell,i)=>String(cell??'').padEnd(widths[i])).join('  ')
  return [c.dim(fmt(headers)),c.dim(widths.map(w=>'─'.repeat(w)).join('  ')),...rows.map(fmt)].join('\n')
}
function ago(ts){
  if(!ts)return '—'
  const s=Math.max(0,Math.floor((Date.now()-ts)/1000))
  if(s<60)return s+'s ago'
  if(s<3600)return Math.floor(s/60)+'m ago'
  if(s<86400)return Math.floor(s/3600)+'h ago'
  return new Date(ts).toISOString().slice(0,10)
}
const help=`${c.bold(`Kugu ${pkg.version}`)} · App Store screenshot design ($0.97/image across Studio & CLI)

${c.bold('Authentication & account')}
  kugu login                           Sign in via browser OAuth
  kugu logout                           Revoke the saved login key and clear this device
  kugu whoami                           Show key mode, USD balance, and remaining images
  kugu open [dashboard|billing|keys|requests|studio]

${c.bold('Credits & auto top-up')}
  kugu credits                          Show USD balance, auto top-up status, and billing history
  kugu credits add <10|20|50> [--no-open]
                                        Open Dodo checkout to add $10, $20, or $50 credits
  kugu credits auto-topup               Show current Auto Top-Up settings
  kugu credits auto-topup setup [--threshold 5] [--amount 20] [--monthly-limit 100]
                                        Save a payment method and enable Auto Top-Up
  kugu credits auto-topup enable|disable [--threshold N] [--amount N] [--monthly-limit N]
  kugu credits auto-topup disconnect    Remove saved card and disable Auto Top-Up

${c.bold('Generate screenshots')}
  kugu estimate [--num-images N]
  kugu art-direction                   Read the Custom v1 design guide offline
  kugu generate a.png b.png c.png [d.png ...] --app "My App" [--num-images N] [--brief "..."]
                [--out folder] [--yes] [--no-wait] [--idempotency-key unique-id]
  kugu generate --app-store <url-or-id> [--app "Override"] [--num-images N] [--yes]
  --num-images N                        1 to 6 outputs. Default 6 ($5.82). Supply 3 to 6 portrait captures
                                        or a listing with at least 3 iPhone screenshots.
  --brief (up to 800 characters)        Omit for automatic art direction. Otherwise give the benefit,
                                        language, real UI to preserve and exclusions.
                                        Kugu chooses backgrounds to fit the concept. Use
                                        --brief "plain backgrounds" for solid colors throughout.
  Custom v1                             Three creative openings, then three views of the app in use.
                                        Listing imports check the developer’s public pages for usable UI.
                                        Visual review and limited revisions are included in the quote.
  kugu status JOB_ID
  kugu download JOB_ID [--out folder]
  kugu jobs                             List recent generations

${c.bold('API keys & MCP')}
  kugu keys                             List API keys on this account
  kugu keys create --name X
  kugu keys revoke KEY_ID
  kugu mcp                              Start local stdio MCP server

Flags: --json (machine-readable output), --api-key KEY, --origin URL
Live jobs cost $0.97 per image. Approve spending with --yes or KUGU_ALLOW_LIVE=1.
The one-time $5 welcome credit covers five images. Use --num-images 3 for the previous $2.91 total.
https://kugu.ai/developers/cli/`

async function run(){
  const str={type:'string'},bool={type:'boolean'}
  const {positionals:[cmd,...args],values:v}=parseArgs({allowPositionals:true,options:{
    help:{...bool,short:'h'},version:bool,json:bool,app:str,'app-store':str,brief:str,
    'num-images':str,num_images:str,out:str,'no-wait':bool,'no-open':bool,
    'idempotency-key':str,'api-key':str,yes:bool,live:bool,name:str,
    origin:str,callback:str,threshold:str,amount:str,'monthly-limit':str
  }})
  if(v.version)return console.log(pkg.version)
  if(!cmd||cmd==='help'||v.help)return console.log(help)
  if(cmd==='art-direction'){
    const guide=await readFile(new URL('./skills/kugu-screenshots/SKILL.md',import.meta.url),'utf8')
    return process.stdout.write(v.json?JSON.stringify({guide})+'\n':guide)
  }
  if(cmd==='mcp')return import('./mcp.mjs')

  const auth=v['api-key']?{key:v['api-key']}:{}
  if(v.origin)auth.origin=v.origin
  const n=Number(v['num-images']??v.num_images??DEFAULT_NUM_IMAGES)
  const pretty=process.stdout.isTTY&&!v.json
  const print=data=>console.log(JSON.stringify(data,null,2))

  if(cmd==='estimate'){
    const e=estimate(n)
    if(!pretty)return print(e)
    console.log(`${c.bold(n+' image'+(n===1?'':'s'))}  ·  Live: ${c.cyan(usd(e.live_usd_cents))} ($0.97/image)`)
    return
  }

  if(cmd==='open'){
    const cfg=await loadConfig()
    const origin=(v.origin||process.env.KUGU_ORIGIN||cfg.origin||DEFAULT_ORIGIN).replace(/\/+$/,'')
    const target=({
      dashboard:'/developers/keys/#overview',
      overview:'/developers/keys/#overview',
      billing:'/developers/keys/#billing',
      credits:'/developers/keys/#billing',
      keys:'/developers/keys/#keys',
      requests:'/developers/keys/#requests',
      logs:'/developers/keys/#requests',
      studio:'/#create'
    })[args[0]||'dashboard']||'/developers/keys/'
    const url=origin+target
    if(!v['no-open'])openBrowser(url)
    return pretty?console.log(c.cyan(url)):print({url})
  }

  if(cmd==='login'){
    const config=await loadConfig()
    const origin=v.origin||process.env.KUGU_ORIGIN||config.origin||DEFAULT_ORIGIN
    const scope='live'
    const token=await login({origin,scope})
    const u=await usage({key:token.access_token,origin})
    const out={signed_in:true,email:u.email,mode:u.mode,balance_cents:u.balance_cents,remaining:u.remaining}
    if(!pretty)return print(out)
    console.log(`${c.green('✓')} Signed in${u.email?' as '+c.bold(u.email):''} (${u.mode.toUpperCase()} key)`)
    console.log(`  Balance: ${c.cyan(usd(u.balance_cents))} · ${u.remaining} live images remaining`)
    return
  }

  if(cmd==='logout'){
    const config=await loadConfig()
    let revoked=false
    try{
      if(config.api_key&&config.key_id){
        await revokeKey(config.key_id,{key:config.api_key,origin:config.origin||DEFAULT_ORIGIN})
        revoked=true
      }
    }catch{}
    await clearConfig()
    if(config.api_key&&!revoked)
      throw Error('Signed out locally. Could not confirm key revocation. Revoke the key in your Kugu dashboard at '+(config.origin||DEFAULT_ORIGIN)+'/developers/keys/')
    return console.log(revoked?'Signed out. The login key was revoked.':'No saved login. Environment keys are unchanged.')
  }

  if(cmd==='whoami'||cmd==='usage'){
    const u=await usage(auth)
    if(!pretty)return print(u)
    console.log(`${c.bold('Kugu Account')}${u.email?' · '+u.email:''}`)
    console.log(`  Key:          ${u.name} (${c.cyan(u.mode.toUpperCase())} · …${u.suffix})`)
    if(u.mode==='live'){
      console.log(`  Balance:      ${c.bold(usd(u.available_cents??u.balance_cents))} (${u.remaining} live images at $0.97)`)
      console.log(`  Auto Top-Up:  ${u.auto_topup_enabled?c.green('Enabled'):c.dim('Off')}`)
    }
    return
  }

  if(cmd==='credits'||cmd==='billing'){
    const sub=args[0]
    if(sub==='add'){
      const dollars=Number(args[1]??v.amount)
      if(![10,20,50].includes(dollars))throw Error('Choose a credit pack: kugu credits add 10 | 20 | 50')
      const res=await checkoutCredits(dollars*100,auth)
      if(!v['no-open'])openBrowser(res.url)
      if(!pretty)return print(res)
      console.log(`${c.green('✓')} Created ${c.bold('$'+dollars+' USD')} credit checkout (~${Math.floor(dollars*100/97)} images)`)
      console.log(`  ${c.cyan(res.url)}`)
      if(!v['no-open'])console.log(c.dim('  Opened in your browser. Credits apply automatically once paid.'))
      return
    }
    if(sub==='auto-topup'){
      const action=args[1]
      const toCents=x=>x!==undefined?Math.round(Number(x)*100):undefined
      if(action==='setup'){
        const payload={}
        if(v.threshold!==undefined)payload.threshold_cents=toCents(v.threshold)
        if(v.amount!==undefined)payload.amount_cents=toCents(v.amount)
        if(v['monthly-limit']!==undefined)payload.monthly_limit_cents=toCents(v['monthly-limit'])
        const res=await setupAutoTopUp(payload,auth)
        if(!v['no-open'])openBrowser(res.url)
        if(!pretty)return print(res)
        console.log(`${c.green('✓')} Save a payment method to activate Auto Top-Up ($0 initial charge):`)
        console.log(`  ${c.cyan(res.url)}`)
        return
      }
      if(action==='enable'||action==='disable'||action==='set'){
        const payload={}
        if(action==='enable')payload.enabled=true
        if(action==='disable')payload.enabled=false
        if(v.threshold!==undefined)payload.threshold_cents=toCents(v.threshold)
        if(v.amount!==undefined)payload.amount_cents=toCents(v.amount)
        if(v['monthly-limit']!==undefined)payload.monthly_limit_cents=toCents(v['monthly-limit'])
        const res=await updateAutoTopUp(payload,auth)
        if(!pretty)return print(res)
        console.log(`${c.green('✓')} Auto Top-Up ${res.enabled?c.green('enabled'):c.yellow('paused')} · +${usd(res.amount_cents)} when below ${usd(res.threshold_cents)} (cap: ${res.monthly_limit_cents?usd(res.monthly_limit_cents)+'/mo':'Unlimited'})`)
        return
      }
      if(action==='disconnect'){
        const res=await disconnectAutoTopUp(auth)
        return pretty?console.log(`${c.green('✓')} Saved payment method removed and Auto Top-Up disabled.`):print(res)
      }
      const res=await autoTopUp(auth)
      if(!pretty)return print(res)
      console.log(`${c.bold('Auto Top-Up')} · ${res.enabled?c.green('Enabled'):res.has_payment_method?c.yellow('Paused'):c.dim('Not configured')}`)
      console.log(`  Trigger:      Below ${usd(res.threshold_cents)}`)
      console.log(`  Add amount:   ${usd(res.amount_cents)} (~${Math.floor(res.amount_cents/97)} images)`)
      console.log(`  Monthly cap:  ${res.monthly_limit_cents?usd(res.monthly_spent_cents)+' / '+usd(res.monthly_limit_cents):'Unlimited'}`)
      if(res.last_error)console.log(`  Last error:   ${c.red(res.last_error)}`)
      return
    }
    const b=await billing(auth)
    if(!pretty)return print(b)
    console.log(`${c.bold('Kugu Billing')} · ${b.email||''}${b.sandbox?' '+c.yellow('[Test mode]'):''}`)
    console.log(`  Balance:      ${c.bold(usd(b.available_cents))} (${b.remaining_images} live images at $0.97)`)
    console.log(`  Total spend:  ${usd(b.total_spent_cents)} (${b.total_live_images} live images)`)
    console.log(`  Auto Top-Up:  ${b.auto_topup.enabled?c.green(`Enabled (+${usd(b.auto_topup.amount_cents)} below ${usd(b.auto_topup.threshold_cents)})`):c.dim('Off')}`)
    console.log(`  Add credits:  ${c.cyan('kugu credits add 10 | 20 | 50')}`)
    if(b.credit_orders?.length){
      console.log('\n'+table(['Date','Type','Amount','Status','Order'],
        b.credit_orders.slice(0,10).map(o=>[ago(o.created),o.source,usd(o.amount_cents),o.status,o.order_id])))
    }
    return
  }

  if(cmd==='keys'){
    if(args[0]==='create'){
      const name=v.name||args[1]
      if(!name)throw Error('Use: kugu keys create --name "My script"')
      const mode='live'
      const made=await createKey({name,mode},auth)
      if(!pretty){
        console.error('Key ID '+made.id+'. Save the token now — it is shown once.')
        return print(made)
      }
      console.log(`${c.green('✓')} Created ${mode.toUpperCase()} key ${c.bold(name)} (${made.id})`)
      console.log(`  Token (shown once):  ${c.cyan(made.token)}`)
      console.log(`  Webhook secret:      ${c.dim(made.hook_secret)}`)
      return
    }
    if(args[0]==='revoke'){
      if(!args[1])throw Error('Use: kugu keys revoke KEY_ID')
      await revokeKey(args[1],auth)
      return pretty?console.log(`${c.green('✓')} Revoked key ${args[1]}`):print({revoked:args[1]})
    }
    const list=await keys(auth)
    if(!pretty)return print(list)
    if(!list.keys?.length)return console.log('No active keys. Create one with: kugu keys create --name "CLI" --live')
    console.log(table(['ID','Name','Mode','Suffix','Used','Remaining','Last used'],
      list.keys.map(k=>[k.id,k.name,k.mode.toUpperCase(),'…'+k.suffix,k.images_used,k.remaining,ago(k.last_used)])))
    return
  }

  if(cmd==='jobs'){
    const list=await jobs(auth)
    if(!pretty)return print(list)
    if(!list.jobs?.length)return console.log('No generations yet. Run kugu generate to create your first set.')
    console.log(table(['Job ID','App','Mode','Status','Images','Cost','Created'],
      list.jobs.map(j=>[j.id.slice(0,12)+'…',j.app_name||'—',(j.mode||'').toUpperCase(),j.status,j.num_images,usd(j.cost_usd_cents),ago(j.created)])))
    return
  }

  if(cmd==='status'){
    const s=await status(args[0],auth)
    if(!pretty)return print(s)
    console.log(`${c.bold(s.id)} · ${s.app_name||''} · ${s.status} · ${s.num_images} images · ${usd(s.cost_usd_cents)}`)
    return
  }

  let job
  if(cmd==='generate'){
    if(v.brief?.length>800)throw Error('Keep --brief within 800 characters.')
    const appStoreRef=v['app-store']
    if(!appStoreRef&&!v.app)throw Error('Provide --app "App name" (or pass --app-store <url>).')
    if(appStoreRef&&args.length)throw Error('Choose either --app-store or local captures.')
    if(!appStoreRef)validateCaptures(args)
    const price=estimate(n).live_usd_cents
    const u=await usage(auth)
    console.error(`Estimate: ${n} image${n===1?'':'s'} · ${u.mode} · ${usd(price)} · ${u.remaining} remaining${u.mode==='live'?' ('+usd(u.available_cents??u.balance_cents)+' balance)':''}`)
    if(u.remaining<n&&!(u.mode==='live'&&u.auto_topup_enabled))
      throw Error(`Only ${u.remaining} images remaining; this job needs ${n} (${usd(price)}). Run "kugu credits add 10" to top up.`)
    if(!(v.yes||process.env.KUGU_ALLOW_LIVE==='1'))
      throw Error(`Live generation costs ${usd(price)}. Re-run with --yes to confirm.`)
    const retry=v['idempotency-key']
    if(retry)console.error('Idempotency key for retries:',retry)
    if(appStoreRef){
      console.error('Fetching App Store listing screenshots…')
      job=await submitAppStore(appStoreRef,{app_name:v.app,num_images:n,brief:v.brief,callback_url:v.callback},{
        auth,idem:retry,
        onImport:(name,count,url)=>console.error(`Using ${count} captures from ${name} (${url})`)
      })
    }else{
      job=await submit({app_name:v.app,screens:args,num_images:n,brief:v.brief,callback_url:v.callback},{auth,idem:retry})
    }
    if(job._idem_reused)console.error('Reused the idempotency key from your last identical submission.')
    console.error('Generation:',job.id)
    if(v['no-wait'])return pretty?console.log(`Queued ${c.cyan(job.id)} — run ${c.bold('kugu download '+job.id)} when ready.`):print(job)
  }else if(cmd==='download')job=await status(args[0],auth)
  else throw Error(help)

  const frames=['⠋','⠙','⠹','⠸','⠼','⠴','⠦','⠧','⠇','⠏']
  let tick=0
  job=await wait(job,auth,(j,ms)=>{
    if(process.stderr.isTTY){
      const sec=Math.round(ms/1000)
      process.stderr.write(`\r${frames[tick++%frames.length]} ${j.status} (${sec}s)…   `)
    }
  })
  if(process.stderr.isTTY)process.stderr.write('\r'+'\x1b[2K')
  const files=await download(job,v.out,auth)
  const out={...job,files}
  if(!pretty)return print(out)
  console.log(`${c.green('✓')} Generated ${c.bold(job.num_images)} App Store screenshot${job.num_images===1?'':'s'} (${usd(job.cost_usd_cents)})`)
  for(const f of files)console.log(`  ${c.cyan(f)}`)
}
run().catch(err=>{console.error(err.message);process.exitCode=1})
