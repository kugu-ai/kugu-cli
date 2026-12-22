import {z} from 'zod'
import {DEFAULT_NUM_IMAGES,estimate,submit,submitBuffers,submitAppStore,status,download,usage,jobs,image} from './client.mjs'
import {mkdir,realpath,readFile} from 'node:fs/promises'
import {join} from 'node:path'

// Share immutable schemas across requests. Tool handlers and credentials stay per connection.
export const guideUri='kugu://design/art-direction'
const brief=z.string().max(800).optional().describe('Omit for automatic Custom v1 art direction and backgrounds. Otherwise give the audience, benefit, language, UI details to preserve and exclusions, such as UI only. Include "plain backgrounds" or "flat backgrounds" for solid colors throughout. Keep claims grounded in the source screens and use original artwork.')
const count=z.number().int().min(1).max(6).default(DEFAULT_NUM_IMAGES).describe('Number of output screenshots, 1 to 6. Defaults to 6 ($5.82).')
const quote=z.object({num_images:count})
const account=z.object({})
const recent=z.object({limit:z.number().int().min(1).max(50).default(20).describe('Maximum number of recent jobs to return, from 1 to 50. Defaults to 20.')})
const id=z.object({id:z.string().regex(/^[a-f0-9]{32}$/).describe('32-character hexadecimal job ID returned by kugu_generate or kugu_jobs.')})
const generation={
  app_name:z.string().min(1).max(65).optional().describe('App name to use in the design. Required when supplying your own captures. Defaults to the App Store name for a listing.'),
  app_store_url:z.string().max(512).optional().describe('Apple App Store URL or numeric app ID. Kugu checks the developer’s public pages for additional screens when importing a listing. Omit when supplying captures.'),
  num_images:count,
  brief,
  idempotency_key:z.string().regex(/^[\w.:-]{1,128}$/).describe('Unique identifier for this generation request. Reuse it only when retrying the same job to prevent duplicate charges.'),
  approved_live_cents:z.number().int().nonnegative().default(0).describe('Exact total in US cents from kugu_estimate for this image count. Confirm the amount with the user before spending.'),
  callback_url:z.string().max(2048).regex(/^https:\/\//).optional().describe('Public HTTPS endpoint to receive a signed webhook when the job finishes.')
}
const localGeneration=z.object({...generation,
  screens:z.array(z.string().min(1)).min(3).max(6).optional().describe('3 to 6 portrait screenshot filenames under KUGU_INPUT_DIR, in order. Required when app_store_url is omitted.')
})
const remoteGeneration=z.object({...generation,
  images:z.array(z.string().min(1)).min(3).max(6).optional().describe('3 to 6 ordered portrait captures as base64 strings or data URLs (PNG, JPEG or WebP, up to 8 MiB each). Required when app_store_url is omitted.')
})

// mode 'stdio': screens are filenames under KUGU_INPUT_DIR (or app_store_url), downloads write files.
// mode 'http':  images are inline base64 captures (or app_store_url), downloads return image content.
export function registerKuguTools(server,{mode='stdio',auth,env=process.env}={}){
  auth={...auth,source:'mcp'}
  server.registerResource('Kugu screenshot art direction',guideUri,{
    mimeType:'text/markdown',description:'Plan one original campaign, choose backgrounds and review each frame against product evidence.'
  },async uri=>({contents:[{uri:uri.href,mimeType:'text/markdown',
    text:await readFile(new URL('./skills/kugu-screenshots/SKILL.md',import.meta.url),'utf8')}]}))
  const tool=(name,title,description,inputSchema,fn,readOnlyHint=true)=>{
    server.registerTool(name,{title,description,inputSchema,annotations:{title,readOnlyHint,destructiveHint:false,idempotentHint:readOnlyHint,openWorldHint:!readOnlyHint}},
      async input=>{
        try{
          const result=await fn(input)
          if(result?.content)return result
          return {content:[{type:'text',text:JSON.stringify(result)}]}
        }catch(e){return {isError:true,content:[{type:'text',text:e.message}]}}
      })
  }
  tool('kugu_estimate','Estimate Screenshot Cost','Quote live prices ($0.97/image) in US cents without uploading or spending.',quote,args=>estimate(args.num_images))
  tool('kugu_usage','Check Account & Credit Balance','Get key mode, USD credit balance, remaining images and auto top-up status.',account,args=>usage(auth))
  tool('kugu_jobs','List Recent Generations','List this key\'s recent screenshot generation jobs, newest first.',recent,args=>jobs(auth,args.limit))
  tool('kugu_status','Check Generation Status','Check a generation job status and output image URLs. Wait a few seconds between polls.',id,args=>status(args.id,auth))

  const generateSchema=mode==='stdio'?localGeneration:remoteGeneration
  const source=mode==='stdio'?'3 to 6 portrait captures under KUGU_INPUT_DIR':'3 to 6 inline base64 or data URL captures'
  const generateDescription='Design App Store screenshots from '+source+' or an Apple listing (app_store_url). The default set opens with three creative views and closes with three app screens. Supply full screens for the closing trio. When only posters are available, use visible UI excerpts. Kugu chooses background accents to fit the concept. The set may stay flat or use up to two accents (one for fewer than five outputs). Visual review and limited revisions are included. Confirm the exact quote at $0.97 per image with the user before setting approved_live_cents. Reuse the same idempotency_key when retrying.'

  tool('kugu_generate','Generate App Store Screenshots',generateDescription,generateSchema,async input=>{
    if(input.app_store_url&&(input.screens||input.images))throw Error('Choose either app_store_url or supplied captures.')
    const k=await usage(auth)
    if(k.remaining<input.num_images&&!(k.mode==='live'&&k.auto_topup_enabled))
      throw Error(`Only ${k.remaining} image${k.remaining===1?'':'s'} remaining; this job needs ${input.num_images}. Top up credits at https://kugu.ai/developers/keys/#billing`)
    const need=estimate(input.num_images).live_usd_cents
    if(mode==='stdio'&&env.KUGU_ALLOW_LIVE!=='1')
      throw Error(`Live local MCP jobs require KUGU_ALLOW_LIVE=1 in the server environment and approved_live_cents=${need} ($${(need/100).toFixed(2)} USD).`)
    if(input.approved_live_cents!==need)
      throw Error(`Live generation costs $${(need/100).toFixed(2)} USD. Confirm with the user and pass approved_live_cents=${need}.`)
    if(input.app_store_url){
      return submitAppStore(input.app_store_url,input,{auth,idem:input.idempotency_key})
    }
    if(!input.app_name)throw Error('Provide app_name (or pass app_store_url to fetch it automatically).')
    if(mode==='stdio'){
      if(!input.screens?.length)throw Error('Provide screens (3 to 6 filenames under KUGU_INPUT_DIR) or app_store_url.')
      if(!env.KUGU_INPUT_DIR)throw Error('Set KUGU_INPUT_DIR to the folder containing approved screenshots.')
      return submit(input,{root:env.KUGU_INPUT_DIR,auth,idem:input.idempotency_key,reuse:false})
    }
    if(!input.images?.length)throw Error('Provide images (3 to 6 base64/data-URL portrait captures) or app_store_url.')
    return submitBuffers(input,input.images.map((data,i)=>({data,name:'screen-'+(i+1)+'.png'})),{auth,idem:input.idempotency_key})
  },false)

  tool('kugu_download','Download Generated Screenshots',mode==='stdio'
    ?'Save completed 1320 × 2868 PNG screenshots in a new job folder under KUGU_OUTPUT_DIR.'
    :'Return completed 1320 × 2868 PNG screenshots inline. Works for jobs created by this key.',id,async args=>{
    const job=await status(args.id,auth)
    if(job.status!=='succeeded')throw Error(job.error||'Job is '+job.status)
    if(mode==='http'){
      const content=[]
      for(let i=0;i<job.num_images;i++){
        const bytes=await image(job.id,i,auth)
        content.push({type:'image',data:bytes.toString('base64'),mimeType:'image/png'})
      }
      return {content}
    }
    if(!env.KUGU_OUTPUT_DIR)throw Error('Set KUGU_OUTPUT_DIR to an existing destination directory.')
    const out=join(await realpath(env.KUGU_OUTPUT_DIR),args.id)
    await mkdir(out,{recursive:true,mode:0o700})
    return {files:await download(job,out,auth)}
  },false)
}
