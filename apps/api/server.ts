import { createMachine } from './luna.ts'
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openStore, Rejected } from '../../packages/ledger/store.ts'

const files = new Map([
  ['/', 'text/html'], ['/style.css','text/css'], ['/app.js','text/javascript'],
  ['/art.js','text/javascript'], ['/icons.js','text/javascript']
])

// Keep the development lab separate from authenticated wallet operations.
const lab = new Map<string,string>([
  ['/luna/', 'luna.html'], ['/lab/luna.js', 'luna.js'], ['/lab/', 'index.html'], ['/lab/style.css','style.css'],
  ...['main','render','materials','physics','worker','metrics','sound','wheel','carousel'].map(
    name => ['/lab/'+name+'.js',name+'.js'] as [string,string]),
  ['/lab/three.module.js','node_modules/three/build/three.module.js'],
  ['/lab/three.core.js','node_modules/three/build/three.core.js'],
  ['/lab/rapier.mjs','node_modules/@dimforge/rapier3d-compat/rapier.mjs']
])

export function server(file: string) {
  if (process.env.NODE_ENV === 'production') throw Error('試験用筐体は開発環境専用です')
  const store = openStore(file)
  const machine=createMachine()
  const app = createServer(async (req,res) => {
    const reply = (code: number, data: unknown) => {
      res.writeHead(code, {'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(data))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
    const url = req.url ?? ''
    const host = req.headers.host
    if (!host || !['127.0.0.1:'+req.socket.localPort,'localhost:'+req.socket.localPort].includes(host))
      return reply(403,{error:'host'})
    try {
      if (req.method === 'GET' && lab.has(url)) {
        const file = lab.get(url)!
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
        const mime = file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'text/javascript'
        try {
          const data=readFileSync(new URL('../lab/'+file, import.meta.url))
          res.writeHead(200,{'Content-Type':mime+'; charset=utf-8'})
          return res.end(data)
        } catch { return reply(404,{error:'lab_not_installed'}) }
      }
      if (req.method === 'GET' && files.has(url)) {
        const data = readFileSync(new URL('../web'+(url==='/' ? '/index.html' : url), import.meta.url))
        res.writeHead(200,{'Content-Type':files.get(url)+'; charset=utf-8'})
        return res.end(data)
      }
      if (req.method !== 'POST' || !['/api/session','/api/state','/api/command','/api/luna/state','/api/luna/play'].includes(url))
        return reply(404,{error:'missing'})
      if (req.headers.origin !== 'http://'+host || req.headers['content-type'] !== 'application/json')
        return reply(403,{error:'origin'})
      const cookie = req.headers.cookie?.match(/(?:^|; *)medal=([a-f0-9]{64})(?:;|$)/)?.[1]
      const hash = (s: string) => createHash('sha256').update(s).digest('hex')
      let owner = cookie ? hash(cookie) : ''
      if (!owner || !store.has(owner)) {
        if (url !== '/api/session' && url !== '/api/luna/state') return reply(401,{error:'session'})
        const token = randomBytes(32).toString('hex')
        owner = hash(token)
        store.create(owner)
        res.setHeader('Set-Cookie','medal='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000')
      }
      if(url==='/api/luna/state')return reply(200,store.lunaState(owner))
      if (url !== '/api/command' && url !== '/api/luna/play') return reply(200,store.snapshot(owner))
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 2048) return reply(413,{error:'invalid'})
      }
      if(url==='/api/luna/play')return reply(200,await store.luna(owner,JSON.parse(body),machine.compute))
      const receipt = store.command(owner,JSON.parse(body))
      reply(200,{ receipt, state: store.snapshot(owner) })
    } catch (e) {
      if (e instanceof Rejected) return reply(409,{error:e.message})
      if (e instanceof SyntaxError) return reply(400,{error:'invalid'})
      console.error(e)
      reply(500,{error:'server'})
    }
  })
  app.once('close',()=>{void machine.close();store.close()})
  return app
}

if (import.meta.main) {
  if (!process.argv.includes('--fixtures')) throw Error('試験用モードで起動してください')
  const dir = new URL('../../data/',import.meta.url)
  mkdirSync(dir,{recursive:true})
  const port = Number(process.env.PORT || 4317)
  server(process.env.MEDAL_DB || fileURLToPath(new URL('park.sqlite',dir)))
    .listen(port,'127.0.0.1',()=>console.log('MEDAL PARK  http://127.0.0.1:'+port))
}
