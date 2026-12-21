import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp,readFile,rm,writeFile,stat,chmod} from 'node:fs/promises'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {estimate,usage} from '../client.mjs'

async function fixture(t,status=204){
  const dir=await mkdtemp(join(tmpdir(),'kugu-test-'))
  const requests=[]
  const server=createServer((req,res)=>{
    requests.push([req.method,req.url,req.headers.authorization])
    res.writeHead(status,{'Content-Type':'application/json'})
    res.end(JSON.stringify(status===200?{mode:'live',remaining:10}:{error:'Request failed'}))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(async()=>{server.close();await rm(dir,{recursive:true,force:true})})
  const origin='http://127.0.0.1:'+server.address().port
  const file=join(dir,'config.json')
  await writeFile(file,JSON.stringify({api_key:'saved',origin,key_id:'login-key'}))
  const run=(...args)=>promisify(execFile)(process.execPath,
    [fileURLToPath(new URL('../cli.mjs',import.meta.url)),...args],
    {env:{KUGU_CONFIG_DIR:dir,KUGU_API_KEY:'external',KUGU_ORIGIN:origin}})
  return {requests,file,run,origin}
}

test('logout revokes the saved login even when another key is in the environment',async t=>{
  const {run,requests,file}=await fixture(t)
  assert.match((await run('logout')).stdout,/was revoked/)
  assert.deepEqual(requests,[['DELETE','/api/v1/keys/login-key','Bearer saved']])
  await assert.rejects(readFile(file),{code:'ENOENT'})
  assert.match((await run('logout')).stdout,/No saved login/)
  assert.equal(requests.length,1)
})

test('logout clears local credentials but reports remote failure',async t=>{
  const {run,file}=await fixture(t,503)
  await assert.rejects(run('logout'),{code:1,stdout:'',stderr:/Could not confirm key revocation/})
  await assert.rejects(readFile(file),{code:'ENOENT'})
})

test('server errors include status and message',async t=>{
  const {origin}=await fixture(t,401)
  await assert.rejects(usage({origin,key:'invalid'}),/401 Request failed/)
})

test('the CLI stops before upload without live confirmation',async t=>{
  const {run,requests}=await fixture(t,200)
  await assert.rejects(run('generate','1.png','2.png','3.png','--app','Test'),{code:1,stderr:/\$5\.82.*--yes/})
  assert.deepEqual(requests,[['GET','/api/v1/usage','Bearer external']])
})

test('invalid source and output counts fail before account lookup',async t=>{
  const {run,requests}=await fixture(t,200)
  for(const n of [2,7]){
    await assert.rejects(run('generate',...Array(n).fill('a.png'),'--app','Test','--yes'),{code:1,stderr:/3 to 6/})
  }
  await assert.rejects(run('generate','--app-store','123456','--num-images','7','--yes'),{code:1,stderr:/1 to 6/})
  await assert.rejects(run('generate','a.png','--app-store','123456','--yes'),{code:1,stderr:/either/})
  assert.equal(requests.length,0)
})

test('estimate checks the supported image count',()=>{
  assert.deepEqual(estimate(),{num_images:6,live_usd_cents:582})
  for(let n=1;n<=6;n++)assert.deepEqual(estimate(n),{num_images:n,live_usd_cents:97*n})
  for(const n of [0,7,1.5])assert.throws(()=>estimate(n))
})

test('credits add validates $10/$20/$50 and posts checkout request',async t=>{
  const {run,requests}=await fixture(t,200)
  await assert.rejects(run('credits','add','15','--no-open'),{code:1,stderr:/10 \| 20 \| 50/})
  const ok=await run('credits','add','20','--no-open','--json')
  assert.equal(requests.at(-1)[0],'POST')
  assert.equal(requests.at(-1)[1],'/api/v1/billing/checkout')
  assert.ok(ok.stdout)
})

test('auto-topup commands call billing endpoints',async t=>{
  const {run,requests}=await fixture(t,200)
  await run('credits','auto-topup','--json')
  assert.deepEqual(requests.at(-1),['GET','/api/v1/billing/auto-topup','Bearer external'])
  await run('credits','auto-topup','enable','--threshold','5','--amount','20','--monthly-limit','100','--json')
  assert.deepEqual(requests.at(-1),['PATCH','/api/v1/billing/auto-topup','Bearer external'])
})


test('saving a login replaces a permissive config with an owner-only file',{skip:process.platform==='win32'},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'kugu-config-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  const file=join(dir,'config.json')
  await writeFile(file,'{}')
  await chmod(file,0o644)
  const configUrl=new URL('../config.mjs',import.meta.url).href
  await promisify(execFile)(process.execPath,['--input-type=module','-e',
    'import {saveConfig} from '+JSON.stringify(configUrl)+'; await saveConfig({api_key:"sample"})'],
    {env:{KUGU_CONFIG_DIR:dir}})
  assert.equal((await stat(file)).mode&0o777,0o600)
  assert.deepEqual(JSON.parse(await readFile(file,'utf8')),{api_key:'sample'})
})

test('only live pricing is offered and retired flags fail before making requests',async t=>{
  const {run,requests}=await fixture(t)
  assert.deepEqual(estimate(3),{num_images:3,live_usd_cents:291})
  await assert.rejects(run('login','--test'),/Unknown option/)
  await assert.rejects(run('keys','create','--test','--name','old'),/Unknown option/)
  assert.equal(requests.length,0)
})
