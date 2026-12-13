import {readFile,writeFile,mkdir,rm,rename} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {join} from 'node:path'
import {homedir} from 'node:os'

export function configDir(){
  return process.env.KUGU_CONFIG_DIR||join(process.env.XDG_CONFIG_HOME||join(homedir(),'.config'),'kugu')
}
export async function loadConfig(){
  try{return JSON.parse(await readFile(join(configDir(),'config.json'),'utf8'))}catch{return {}}
}
export async function saveConfig(config){
  const dir=configDir()
  await mkdir(dir,{recursive:true,mode:0o700})
  // Replacing the file keeps the new key private even if an old file was shared.
  const tmp=join(dir,'.login-'+randomUUID())
  try{
    await writeFile(tmp,JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600})
    await rename(tmp,join(dir,'config.json'))
  }finally{
    await rm(tmp,{force:true})
  }
}
export async function clearConfig(){
  await rm(join(configDir(),'config.json'),{force:true})
  await rm(join(configDir(),'last-submit.json'),{force:true})
}
export const idemFile=()=>join(configDir(),'last-submit.json')
