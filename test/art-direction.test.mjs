import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {registerKuguTools} from '../tools.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const captures=Array(3).fill('swan.webp')
const brief='Türkçe. “Harcamalarını yönet” başlığının eğimini ikinci karede kenar boşluğunda, üçüncüde küçük ölçekte kullan. Arayüz açık kalsın. #008844'
const limit=brief.padEnd(800,'!')

test('CLI help and the offline guide explain how to keep backgrounds flat',async()=>{
  const run=command=>promisify(execFile)(process.execPath,['cli.mjs',command],{cwd:root,env:{NO_COLOR:'1'}})
  const help=await run('--help')
  assert.match(help.stdout,/--brief "plain backgrounds"/)
  const guide=await run('art-direction')
  assert.match(guide.stdout,/at most two accents/i)
  assert.match(guide.stdout,/flat backgrounds/)
})

test('CLI checks brief length before upload and sends the approved brief intact',async t=>{
  const requests=[]
  const server=createServer(async (req,res)=>{
    const body=req.method==='POST'
      ?await new Request('http://localhost',{method:'POST',headers:req.headers,body:req,duplex:'half'}).formData()
      :null
    requests.push({url:req.url,body,source:req.headers['x-kugu-client']})
    res.writeHead(200,{'content-type':'application/json'})
    res.end(JSON.stringify(body?{id:'queued-local'}:{mode:'live',remaining:10}))
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const run=(text,...flags)=>promisify(execFile)(process.execPath,[
    'cli.mjs','generate',...captures,'--app','Budget','--brief',text,
    '--idempotency-key','local-test-'+requests.length,'--no-wait',...flags
  ],{cwd:root,env:{KUGU_API_KEY:'fixture',KUGU_ORIGIN:'http://127.0.0.1:'+server.address().port}})
  await assert.rejects(run(limit+'!','--yes'),{code:1,stderr:/800/})
  assert.equal(requests.length,0)
  await assert.rejects(run(brief,'--num-images','3'),{code:1,stderr:/\$2\.91/})
  assert.deepEqual(requests.map(r=>r.url),['/api/v1/usage'])
  await run(limit,'--num-images','3','--yes')
  const uploads=requests.filter(r=>r.body)
  assert.equal(uploads.length,1)
  assert.equal(uploads[0].url,'/api/v1/generations')
  assert.equal(uploads[0].source,'cli')
  assert.equal(uploads[0].body.has('listing'),false)
  assert.equal(uploads[0].body.get('brief'),limit)
  assert.equal(uploads[0].body.getAll('screens').length,3)
  assert.equal(uploads[0].body.get('num_images'),'3')
  await run('',...captures,'--yes')
  const next=requests.at(-1).body
  assert.equal(next.getAll('screens').length,6)
  assert.equal(next.has('listing'),false)
  assert.equal(next.get('num_images'),'6')
  assert.equal(next.get('brief'),'')
  const plain='Plain backgrounds. Keep the total visible.'
  await run(plain,'--yes')
  assert.equal(requests.at(-1).body.get('brief'),plain)
})

for(const mode of ['stdio','http']){
  test(mode+' MCP validates art direction, requires exact approval and preserves brief text',async t=>{
    const uploads=[]
    t.mock.method(globalThis,'fetch',async(url,{body,headers})=>{
      if(url.endsWith('/usage'))return Response.json({remaining:6,mode:'live'})
      if(url.startsWith('https://itunes.apple.com/lookup'))return Response.json({results:[{
        screenshotUrls:Array.from({length:6},(_,i)=>'https://fixture.invalid/'+i+'.png')
      }]})
      if(url.startsWith('https://fixture.invalid/'))return new Response(Buffer.from('iVBORw0KGgo=','base64'))
      assert.equal(headers['X-Kugu-Client'],'mcp')
      uploads.push(body)
      return Response.json({id:'local'})
    })
    const env={KUGU_INPUT_DIR:root}
    const server=new McpServer({name:'fixture',version:'1'})
    registerKuguTools(server,{mode,env,auth:{key:'fixture',origin:'http://127.0.0.1:1'}})
    const client=new Client({name:'test',version:'1'})
    const [clientLink,serverLink]=InMemoryTransport.createLinkedPair()
    await server.connect(serverLink)
    await client.connect(clientLink)
    t.after(async()=>{await client.close();await server.close()})
    const {description,inputSchema:schema}=(await client.listTools()).tools.find(tool=>tool.name==='kugu_generate')
    assert.match(description,/background accents/)
    const field=mode==='stdio'?'screens':'images'
    assert.equal(schema.properties.listing,undefined)
    assert.equal(schema.properties[field].minItems,3)
    assert.equal(schema.properties[field].maxItems,6)
    assert.equal(schema.properties.num_images.default,6)
    const quote=await client.callTool({name:'kugu_estimate',arguments:{}})
    assert.deepEqual(JSON.parse(quote.content[0].text),{num_images:6,live_usd_cents:582})
    assert.equal(schema.properties.brief.maxLength,800)
    assert.match(schema.properties.brief.description,/plain backgrounds/)
    assert.match(schema.properties.brief.description,/flat backgrounds/)
    const args={app_name:'Budget',num_images:3,idempotency_key:'test',brief:limit,
      ...(mode==='stdio'?{screens:captures}:{images:Array(3).fill('iVBORw0KGgo=')})}
    const run=overrides=>client.callTool({name:'kugu_generate',arguments:{...args,...overrides}})
    if(mode==='stdio'){
      assert.ok((await run({approved_live_cents:291})).isError)
      env.KUGU_ALLOW_LIVE='1'
    }
    for(const invalid of [{},{approved_live_cents:290},{approved_live_cents:292},{approved_live_cents:291,brief:limit+'!'}]){
      assert.ok((await run(invalid)).isError)
    }
    assert.equal(uploads.length,0)
    assert.ok((await run({approved_live_cents:291,app_store_url:'123456'})).isError)
    const result=await run({approved_live_cents:291})
    assert.ok(!result.isError,result.content[0].text)
    assert.equal(uploads.length,1)
    assert.equal(uploads[0].has('listing'),false)
    assert.equal(uploads[0].get('brief'),limit)
    assert.equal(uploads[0].getAll('screens').length,3)
    const six={num_images:undefined,[field]:[...args[field],...args[field]],idempotency_key:'six',brief:'Use flat backgrounds and warm titles.'}
    for(const approved_live_cents of [291,581,583]){
      assert.ok((await run({...six,approved_live_cents})).isError)
    }
    assert.equal(uploads.length,1)
    const approved=await run({...six,approved_live_cents:582})
    assert.ok(!approved.isError,approved.content[0].text)
    assert.equal(uploads[1].has('listing'),false)
    assert.equal(uploads[1].get('num_images'),'6')
    assert.equal(uploads[1].get('brief'),six.brief)
    assert.equal(uploads[1].getAll('screens').length,6)
    const listing=await client.callTool({name:'kugu_generate',arguments:{
      app_store_url:'123456',approved_live_cents:582,idempotency_key:'listing'
    }})
    assert.ok(!listing.isError,listing.content[0].text)
    assert.equal(uploads[2].get('brief'),'')
    assert.equal(uploads[2].getAll('screens').length,6)
    assert.deepEqual(uploads[2].getAll('listing'),[JSON.stringify({id:'123456',country:'us'})])
  })
}

test('CLI and a real stdio MCP session expose the same bundled guide without credentials',async t=>{
  const env={NO_COLOR:'1'}
  const {stdout}=await promisify(execFile)(process.execPath,['cli.mjs','art-direction'],{cwd:root,env})
  const bundled=await readFile(new URL('../skills/kugu-screenshots/SKILL.md',import.meta.url),'utf8')
  assert.match(bundled,/^name: kugu-screenshots$/m)
  assert.equal(stdout,bundled)
  const json=await promisify(execFile)(process.execPath,['cli.mjs','art-direction','--json'],{cwd:root,env})
  assert.equal(JSON.parse(json.stdout).guide,bundled)
  const client=new Client({name:'test',version:'1'})
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport({command:process.execPath,args:[root+'mcp.mjs'],env}))
  assert.match(client.getInstructions(),/kugu:\/\/design\/art-direction/)
  assert.match(client.getInstructions(),/plain backgrounds/)
  const {resources}=await client.listResources()
  const guide=resources.find(r=>r.uri==='kugu://design/art-direction')
  assert.ok(guide)
  assert.equal((await client.readResource(guide)).contents[0].text,stdout)
})

test('CLI listing upload includes only the normalized Apple ID and storefront as listing metadata',async()=>{
  // Mock the child process network so the command cannot reach Apple or a live Kugu account.
  const setup=`
    globalThis.fetch=async (url,{body,headers})=>{
      if(url.endsWith('/usage'))return Response.json({remaining:6,mode:'live'})
      if(url==='https://itunes.apple.com/lookup?id=123456&country=fr')return Response.json({results:[{
        trackName:'Public app',sellerUrl:'https://ignored.invalid/',trackViewUrl:'https://ignored.invalid/store',
        screenshotUrls:[1,2,3].map(i=>'https://fixture.invalid/'+i+'.png')
      }]})
      if(url.startsWith('https://fixture.invalid/'))return new Response(Buffer.from('iVBORw0KGgo=','base64'))
      if(url.endsWith('/generations'))return Response.json({
        id:'listing-job',keys:[...body.keys()].sort(),listing:body.getAll('listing'),app:body.get('app_name'),
        count:body.get('num_images'),callback:body.get('callback_url'),idem:headers['Idempotency-Key']
      })
      throw Error('Unexpected request '+url)
    }
  `
  const {stdout}=await promisify(execFile)(process.execPath,[
    '--import','data:text/javascript,'+encodeURIComponent(setup),'cli.mjs','generate','--app-store',
    'https://apps.apple.com/FR/app/budget/id123456?ref=discard','--app','Override',
    '--callback','https://callback.invalid/notify','--idempotency-key','listing','--no-wait','--yes','--json'
  ],{cwd:root,env:{KUGU_API_KEY:'fixture',KUGU_ORIGIN:'http://127.0.0.1:1'}})
  assert.deepEqual(JSON.parse(stdout),{
    id:'listing-job',keys:['app_name','brief','callback_url','listing','num_images','screens','screens','screens'],
    listing:[JSON.stringify({id:'123456',country:'fr'})],app:'Override',count:'6',
    callback:'https://callback.invalid/notify',idem:'listing'
  })
})
