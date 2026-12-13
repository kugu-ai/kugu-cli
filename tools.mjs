import {z} from 'zod'
import {estimate,submit,submitBuffers,fetchAppStore,status,download,usage,jobs,image} from './client.mjs'
import {mkdir,realpath} from 'node:fs/promises'
import {join} from 'node:path'

const count=z.number().int().min(1).max(6).default(3)
const id={id:z.string().regex(/^[a-f0-9]{32}$/)}
const callback=z.string().max(2048).regex(/^https:\/\//).optional()
const appStore=z.string().max(512).optional().describe('Optional Apple App Store URL (apps.apple.com/.../id123456) or numeric app ID to fetch screenshots automatically instead of providing local files or base64 images.')

// mode 'stdio': screens are filenames under KUGU_INPUT_DIR (or app_store_url), downloads write files.
// mode 'http':  images are inline base64 captures (or app_store_url), downloads return image content.
export function registerKuguTools(server,{mode='stdio',auth,env=process.env}={}){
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
  tool('kugu_estimate','Estimate Screenshot Cost','Quote test (free) and live ($0.97/image) prices in US cents without uploading or spending.',{num_images:count},args=>estimate(args.num_images))
  tool('kugu_usage','Check Account & Credit Balance','Get key mode, USD credit balance, remaining images, auto top-up status, and daily test quota.',{},args=>usage(auth))
  tool('kugu_jobs','List Recent Generations','List this key\'s recent screenshot generation jobs, newest first.',{limit:z.number().int().min(1).max(50).default(20)},args=>jobs(auth,args.limit))
  tool('kugu_status','Check Generation Status','Check a generation job status and output image URLs. Wait a few seconds between polls.',id,args=>status(args.id,auth))

  const generateSchema=mode==='stdio'?{
    app_name:z.string().min(1).max(65).optional(),
    screens:z.array(z.string().min(1)).length(3).optional(),
    app_store_url:appStore,
    num_images:count,
    brief:z.string().max(800).optional(),
    idempotency_key:z.string().regex(/^[\w.:-]{1,128}$/),
    approved_live_cents:z.number().int().nonnegative().default(0),
    callback_url:callback
  }:{
    app_name:z.string().min(1).max(65).optional(),
    images:z.array(z.string().min(1)).length(3).optional(),
    app_store_url:appStore,
    num_images:count,
    brief:z.string().max(800).optional(),
    idempotency_key:z.string().regex(/^[\w.:-]{1,128}$/),
    approved_live_cents:z.number().int().nonnegative().default(0),
    callback_url:callback
  }
  const generateDescription=mode==='stdio'
    ?'Start an App Store screenshot design job using either three portrait screenshots from KUGU_INPUT_DIR or an Apple App Store URL (app_store_url). Live jobs cost $0.97/image; confirm approved_live_cents before spending. Reuse the same idempotency_key when retrying.'
    :'Start an App Store screenshot design job using either an Apple App Store URL (app_store_url) or three inline base64/data-URL portrait captures (PNG, JPEG or WebP, max 8 MB each). Live jobs cost $0.97/image; pass approved_live_cents after confirming with the user. Reuse the same idempotency_key when retrying.'

  tool('kugu_generate','Generate App Store Screenshots',generateDescription,generateSchema,async input=>{
    const k=await usage(auth)
    if(k.remaining<input.num_images&&!(k.mode==='live'&&k.auto_topup_enabled))
      throw Error(`Only ${k.remaining} image${k.remaining===1?'':'s'} remaining${k.mode==='test'?' today':''}; this job needs ${input.num_images}. Top up credits at https://kugu.ai/developers/keys/#billing`)
    if(k.mode!=='test'){
      const need=estimate(input.num_images).live_usd_cents
      if(mode==='stdio'&&env.KUGU_ALLOW_LIVE!=='1')
        throw Error(`Live local MCP jobs require KUGU_ALLOW_LIVE=1 in the server environment and approved_live_cents=${need} ($${(need/100).toFixed(2)} USD).`)
      if(input.approved_live_cents!==need)
        throw Error(`Live generation costs $${(need/100).toFixed(2)} USD. Confirm with the user and pass approved_live_cents=${need}.`)
    }
    if(input.app_store_url){
      const store=await fetchAppStore(input.app_store_url)
      const appName=(input.app_name||store.appName).slice(0,65)
      return submitBuffers({...input,app_name:appName},store.screens,{auth,idem:input.idempotency_key})
    }
    if(!input.app_name)throw Error('Provide app_name (or pass app_store_url to fetch it automatically).')
    if(mode==='stdio'){
      if(!input.screens?.length)throw Error('Provide screens (three filenames under KUGU_INPUT_DIR) or app_store_url.')
      if(!env.KUGU_INPUT_DIR)throw Error('Set KUGU_INPUT_DIR to the folder containing approved screenshots.')
      return submit(input,{root:env.KUGU_INPUT_DIR,auth,idem:input.idempotency_key,reuse:false})
    }
    if(!input.images?.length)throw Error('Provide images (three base64/data-URL portrait captures) or app_store_url.')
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
