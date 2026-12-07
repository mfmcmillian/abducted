import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
const root=join(dirname(fileURLToPath(import.meta.url)),'..')
const script=JSON.parse(readFileSync(join(root,'tools/tour-script.json'),'utf8'))
const file=join(root,'src/client/tour.ts')
let source=readFileSync(file,'utf8')
const pattern=/      "(?:\\.|[^"\\])*", [\d.]+\)/g
if([...source.matchAll(pattern)].length!==script.lines.length)throw Error('Tour stop count mismatch')
const tmp=join(process.env.TEMP,'abducted-tour',createHash('sha256').update(JSON.stringify(script)).digest('hex').slice(0,16))
mkdirSync(tmp,{recursive:true})
const lines=script.lines.map((text,i)=>({name:`tour-${String(script.indices?.[i] ?? i).padStart(2,'0')}`,text,voice:script.voice,model:script.model,stability:0.5,style:0}))
writeFileSync(join(tmp,'lines.json'),JSON.stringify(lines))
execFileSync('node',[join(root,'tools/elevenlabs.mjs'),join(tmp,'lines.json'),tmp],{stdio:'inherit'})
const durations=[]
for(const line of lines){
 const out=join(root,'sounds',line.name+'.mp3')
 execFileSync('ffmpeg',['-y','-loglevel','error','-i',join(tmp,line.name+'.mp3'),'-af','highpass=f=90,loudnorm=I=-16:TP=-1.5:LRA=11','-ac','1','-b:a','128k',out])
 durations.push(Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',out]).toString().trim()))
}
let i=0
source=source.replace(pattern,()=>`      ${JSON.stringify(script.lines[i])}, ${durations[i++].toFixed(2)})`)
writeFileSync(file,source)
console.log('Tour: regenerated '+i+' recordings and measured subtitle durations.')
