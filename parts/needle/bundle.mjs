// Make the portable version of this isolated part, without loading game code.
import {readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const source=file=>readFileSync(new URL(file,import.meta.url),'utf8')
export function bundle(){
  return source('index.html')
    .replace(/<link rel="stylesheet" href="([a-z]+\.css)">/g,(_,name)=>'<style>\n'+source(name)+'\n</style>')
    .replace(/<script src="([a-z]+\.js)"><\/script>/g,(_,name)=>'<script>\n'+source(name)+'\n</script>')
}
if(import.meta.main){
  const file=process.argv[2]??join(tmpdir(),'Prism-Needle-11.html')
  writeFileSync(file,bundle(),{flag:'wx'})
  console.log(file)
}
