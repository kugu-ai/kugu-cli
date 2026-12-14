import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {login} from '../auth.mjs'
import {loadConfig} from '../config.mjs'

for(const outcome of ['success','cancelled','failed']){
  test('browser login shows '+outcome,async t=>{
    const dir=await mkdtemp(join(tmpdir(),'kugu-signin-'))
    const previous=process.env.KUGU_CONFIG_DIR
    process.env.KUGU_CONFIG_DIR=dir
    const server=createServer((req,res)=>{
      if(req.url==='/oauth/register')return res.end(JSON.stringify({client_id:'fixture'}))
      if(outcome==='failed')res.statusCode=400
      res.end(JSON.stringify(outcome==='failed'?{error:'exchange failed'}:{access_token:'fixture-token'}))
    })
    t.after(async()=>{
      server.close()
      if(previous===undefined)delete process.env.KUGU_CONFIG_DIR
      else process.env.KUGU_CONFIG_DIR=previous
      await rm(dir,{recursive:true,force:true})
    })
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    let response
    const pending=login({origin:'http://127.0.0.1:'+server.address().port,timeoutMs:5000,open(url){
      const params=new URL(url).searchParams
      const callback=new URL(params.get('redirect_uri'))
      callback.searchParams.set('state',params.get('state'))
      if(outcome==='cancelled')callback.searchParams.set('error','access_denied')
      else callback.searchParams.set('code','fixture-code')
      response=fetch(callback)
    }})
    if(outcome==='success')await pending
    else await assert.rejects(pending,outcome==='cancelled'?/cancelled/:/exchange failed/)
    const page=await response
    const html=await page.text()
    assert.equal(page.headers.get('cache-control'),'no-store')
    assert.ok(html.includes('data:image/webp;base64,'))
    assert.doesNotMatch(html,/fixture-code|fixture-token/)
    assert.equal(html.includes('You’re signed in.'),outcome==='success')
    assert.ok(html.includes({success:'return to your terminal',cancelled:'Sign-in cancelled.',failed:'Sign-in failed.'}[outcome]))
    assert.equal((await loadConfig()).api_key,outcome==='success'?'fixture-token':undefined)
  })
}
