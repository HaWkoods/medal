// Headless WebGL tests for the standalone parts. Keep all profile data in
// the disposable directory owned by each test.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {pathToFileURL} from 'node:url'

export function partBrowser(chrome:string,page:string){
  return (size:string,...args:string[])=>{
    const output=args.find(x=>x.startsWith('--screenshot='))?.slice('--screenshot='.length)
    // A single stuck compositor on the runner can stall one screenshot.
    // Retry only that timeout, never a failed assertion or interaction.
    for(let attempt=0;;attempt++){
      if(output)rmSync(output,{force:true})
      const profile=mkdtempSync(join(dirname(page),'profile-'))
      const r=spawnSync(chrome,['--headless','--disable-background-networking','--no-first-run',
        '--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader',
        '--window-size='+size,'--force-device-scale-factor=1',...args,pathToFileURL(page).href],
        {encoding:'utf8',maxBuffer:6e6,timeout:output?42000:78000})
      if(output&&attempt===0&&(r.error as NodeJS.ErrnoException)?.code==='ETIMEDOUT'){
        console.warn('Retrying timed-out Chrome capture with a fresh profile:',output)
        continue
      }
      if(r.error)throw r.error
      assert.equal(r.status,0,r.stderr.slice(-1600))
      return r.stdout
    }
  }
}
