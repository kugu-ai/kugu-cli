import {z} from 'zod'
import {estimate,submit,submitBuffers,status,download,usage,jobs,image} from './client.mjs'
import {mkdir,realpath} from 'node:fs/promises'
import {join} from 'node:path'

const count=z.number().int().min(1).max(6).default(3)
const id={id:z.string().regex(/^[a-f0-9]{32}$/)}
const callback=z.string().max(2048).regex(/^https:\/\//).optional()

// mode 'stdio': screens are filenames under KUGU_INPUT_DIR, downloads write files.
// mode 'http':  images are inline base64 captures, downloads return image content.
export function registerKuguTools(server,{mode='stdio',auth,env=process.env}={}){
  const tool=(name,description,inputSchema,fn,readOnlyHint=true)=>{
    server.registerTool(name,{description,inputSchema,annotations:{readOnlyHint,destructiveHint:false,openWorldHint:!readOnlyHint}},
      async input=>{
        try{
          const result=await fn(input)
          if(result?.content)return result
          return {content:[{type:'text',text:JSON.stringify(result)}]}
        }catch(e){return {isError:true,content:[{type:'text',text:e.message}]}}
      })
  }
  tool('kugu_estimate','Quote test and live prices in US cents without uploading or spending.',{num_images:count},args=>estimate(args.num_images))
  tool('kugu_usage','Get key mode, remaining images, quota and reset time.',{},args=>usage(auth))
  tool('kugu_jobs','List this key\'s recent generations, newest first.',{limit:z.number().int().min(1).max(50).default(20)},args=>jobs(auth,args.limit))
  tool('kugu_status','Check a generation. Wait a few seconds between checks.',id,args=>status(args.id,auth))
  const generateSchema=mode==='stdio'?{
    app_name:z.string().min(1).max(65),screens:z.array(z.string().min(1)).length(3),num_images:count,
    brief:z.string().max(800).optional(),idempotency_key:z.string().regex(/^[\w.:-]{1,128}$/),
    approved_live_cents:z.number().int().nonnegative().default(0),callback_url:callback
  }:{
    app_name:z.string().min(1).max(65),images:z.array(z.string().min(1)).length(3),num_images:count,
    brief:z.string().max(800).optional(),idempotency_key:z.string().regex(/^[\w.:-]{1,128}$/),
    approved_live_cents:z.number().int().nonnegative().default(0),callback_url:callback
  }
  const generateDescription=mode==='stdio'
    ?'Upload three portrait screenshots from KUGU_INPUT_DIR and start a design job. Ask before spending live units. Reuse the same idempotency_key when retrying.'
    :'Start a design job from three inline base64 or data-URL portrait captures (PNG, JPEG or WebP, max 8 MB each). Ask before spending live units. Reuse the same idempotency_key when retrying.'
  tool('kugu_generate',generateDescription,generateSchema,async input=>{
    const k=await usage(auth)
    if(k.remaining<input.num_images)
      throw Error(`Only ${k.remaining} image${k.remaining===1?'':'s'} remaining${k.mode==='test'?' today':''}; this job needs ${input.num_images}.`)
    if(k.mode!=='test'){
      const need=estimate(input.num_images).live_usd_cents
      if(env.KUGU_ALLOW_LIVE!=='1'||input.approved_live_cents!==need)
        throw Error(`Live jobs require KUGU_ALLOW_LIVE=1 and approved_live_cents=${need} (${need/100} USD).`)
    }
    if(mode==='stdio'){
      if(!env.KUGU_INPUT_DIR)throw Error('Set KUGU_INPUT_DIR to the folder containing approved screenshots.')
      return submit(input,{root:env.KUGU_INPUT_DIR,auth,idem:input.idempotency_key,reuse:false})
    }
    return submitBuffers(input,input.images.map((data,i)=>({data,name:'screen-'+(i+1)+'.png'})),{auth,idem:input.idempotency_key})
  },false)
  tool('kugu_download',mode==='stdio'
    ?'Save completed PNGs in a new job folder under KUGU_OUTPUT_DIR.'
    :'Return completed PNG images inline. Works for jobs created by this key.',id,async args=>{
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
