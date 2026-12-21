import test from 'node:test'
import assert from 'node:assert/strict'
import {fetchAppStore,submit,submitBuffers} from '../client.mjs'

const png=Buffer.from('iVBORw0KGgo=','base64')
const urls=Array.from({length:7},(_,i)=>'https://fixture.invalid/'+(i+1)+'/320x640bb.jpg')
const listing=screenshotUrls=>Response.json({results:[{trackName:'Fixture',screenshotUrls}]})

test('listing imports cap requested captures by availability and preserve the first three',async t=>{
  let available=7
  const requests=[]
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/lookup?'))return listing(urls.slice(0,available))
    requests.push(url)
    return new Response(png)
  })
  for(const [limit,expected] of [[undefined,3],[1,3],[2,3],[3,3],[4,4],[5,5],[6,6]]){
    requests.length=0
    const {screens}=await fetchAppStore('123456',limit)
    assert.equal(requests.length,expected)
    assert.equal(screens.length,expected)
    assert.deepEqual(screens.slice(0,3).map(s=>s.name),[1,2,3].map(n=>'appstore-123456-0'+n+'.png'))
  }
  available=4
  assert.equal((await fetchAppStore('123456',6)).screens.length,4)
  available=2
  await assert.rejects(fetchAppStore('123456',6),/fewer than 3/)
})

test('listing import retries originals and skips only unavailable optional screenshots',async t=>{
  let missing=4
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.includes('/lookup?'))return listing(urls)
    if(url.includes('/'+missing+'/'))throw Error('Unavailable')
    if(url.includes('/5/'))return new Response(null,{status:404})
    if(url.endsWith('bb.png'))return new Response('invalid')
    return new Response(png)
  })
  const {screens}=await fetchAppStore('123456',6)
  assert.deepEqual(screens.map(s=>s.name),[1,2,3,6].map(n=>'appstore-123456-0'+n+'.png'))
  missing=2
  await assert.rejects(fetchAppStore('123456',6),/screenshot 2/)
})

test('source count is independent of requested output count in API submissions',async t=>{
  const uploads=[]
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    uploads.push([body.getAll('screens').length,body.get('num_images')])
    return Response.json({id:'local'})
  })
  const options={auth:{key:'fixture',origin:'http://127.0.0.1:1'},idem:'test'}
  const app_name='Fixture'
  for(const size of [0,2,7]){
    await assert.rejects(submitBuffers({app_name},Array(size).fill(png),options),/3 to 6/)
    await assert.rejects(submit({app_name,screens:Array(size).fill('unread.png')},options),/3 to 6/)
  }
  assert.equal(uploads.length,0)
  await submitBuffers({app_name},Array(3).fill(png),options)
  await submitBuffers({app_name,num_images:1},Array(6).fill(png),options)
  assert.deepEqual(uploads,[[3,'6'],[6,'1']])
})

test('private uploads ignore caller-supplied listing metadata and app identifiers',async t=>{
  const uploads=[]
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    assert.equal(url,'http://127.0.0.1:1/api/v1/generations')
    uploads.push([...body.keys()].sort())
    return Response.json({id:'local'})
  })
  const options={auth:{key:'fixture',origin:'http://127.0.0.1:1'},idem:'private'}
  const meta={app_name:'Private',app_store_url:'123456',listing:{id:'123456',country:'us'},sellerUrl:'https://ignored.invalid'}
  await submit({...meta,screens:Array(3).fill('swan.webp')},{...options,root:import.meta.dirname+'/..'})
  await submitBuffers(meta,Array(3).fill(png),options)
  const keys=['app_name','brief','num_images','screens','screens','screens']
  assert.deepEqual(uploads,[keys,keys])
})
