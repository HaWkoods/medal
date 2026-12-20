// Build a portable viewer, without copying any game assets into it.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const source=name=>readFileSync(new URL(name,import.meta.url),'utf8')
export function bundle(){
  return source('index.html')
    .replace(/<link rel="stylesheet" href="((?:\.\.\/(?:pocket|deck)\/)?[a-z]+\.css)">/g,(_,name)=>'<style>\n'+source(name)+'\n</style>')
    .replace(/<script src="((?:\.\.\/(?:pocket|deck)\/)?[a-z]+\.js)"><\/script>/g,(_,name)=>'<script>\n'+source(name)+'\n</script>')
}
if(import.meta.main){
  const destination=process.argv[2]||join(tmpdir(),'Prism-Machine-03.html')
  writeFileSync(destination,bundle(),{flag:'wx'})
  console.log(destination)
}
