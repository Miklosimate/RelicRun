'use strict'
const http=require('node:http')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const Room=require('./room')
const QR=require('./vendor/QRCode')
const ipv4=()=>Object.entries(os.networkInterfaces()).flatMap(([name,entries])=>
  entries.filter(x=>x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.'))
    .map(x=>({name,ip:x.address}))).sort((a,b)=>Number(b.name==='en0')-Number(a.name==='en0')).map(x=>x.ip)
function qrSVG(text){
  const q=new QR(-1,0);q.addData(text);q.make()
  const n=q.getModuleCount()
  let d=''
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+='M'+c+' '+r+'h1v1h-1z'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n+8} ${n+8}" shape-rendering="crispEdges"><path fill="white" d="M-4 -4H${n+4}V${n+4}H-4Z"/><path fill="#0b2216" d="${d}"/></svg>`
}
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css'}
const files=new Map([['/','phone.html'],['/board','board.html'],...['phone.js','board.js','pitch.js','swipe.js','scene.js','sound.js','hud.js','style.css'].map(f=>['/'+f,f])])
function service(port,ips,kicks=5){
  const room=new Room(kicks),screens=new Set()
  const urls=ips.map(ip=>`http://${ip}:${port}/`)
  const hosts=new Set(['localhost','127.0.0.1',...ips].map(n=>n+':'+port))
  function emit(){
    const now=Date.now()
    for(const s of screens){
      const p=s.id&&room.players.find(x=>x.id===s.id)
      if(s.id&&!p){s.res.end('event: removed\ndata: {}\n\n');screens.delete(s);continue}
      s.res.write('data: '+JSON.stringify({...room.view(p||null,now),...(s.id?{}:{urls})})+'\n\n')
    }
  }
  async function handle(req,res){
    const respond=(status,body,type='application/json')=>{
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
      res.end(type==='application/json'?JSON.stringify(body):body)
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    const h=req.headers.host
    if(!hosts.has(h)||(req.headers.origin&&req.headers.origin!=='http://'+h))return respond(403,{error:'Use the address shown on the projector.'})
    try{
      const url=new URL(req.url,'http://'+h),route=url.pathname
      if(req.method==='GET'){
        if(route==='/qr.svg'){
          const u=urls[Number(url.searchParams.get('i')||0)]
          return u?respond(200,qrSVG(u),'image/svg+xml'):respond(404,{error:'No network address.'})
        }
        if(route==='/events'){
          const key=url.searchParams.get('t'),p=room.find(key)
          res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'})
          if(key&&!p)return res.end('event: removed\ndata: {}\n\n')
          const s={res,id:p?p.id:0}
          screens.add(s);res.on('close',()=>screens.delete(s));emit();return
        }
        if(files.has(route))return respond(200,fs.readFileSync(path.join(__dirname,'public',files.get(route))),types[path.extname(files.get(route))])
      }
      if(req.method!=='POST'||route!=='/api')return respond(404,{error:'Unknown route.'})
      if(!/^application\/json\b/i.test(req.headers['content-type']||''))return respond(415,{error:'JSON required.'})
      const chunks=[];let bytes=0
      for await(const buf of req){bytes+=buf.length;if(bytes>4096)return respond(413,{error:'Request too large.'});chunks.push(buf)}
      const m=JSON.parse(Buffer.concat(chunks).toString())
      if(!m||typeof m.op!=='string')throw Error('Missing action.')
      if(m.op==='join'){const p=room.join(m.name);respond(200,{key:p.key});return emit()}
      const p=room.find(m.key)
      if(!p)return respond(403,{error:'Join first.'})
      const counted=room.act(p,m)
      respond(200,{ok:true,counted});if(counted)emit()
    }catch(e){if(!res.headersSent)respond(400,{error:e.message||'Invalid action.'})}
  }
  function tick(now=Date.now()){if(room.tick(now))emit()}
  function heartbeat(){for(const s of screens)s.res.write(': keep-alive\n\n')}
  return {handle,tick,heartbeat,emit,room,urls}
}
function start({port=4180,kicks=5,open=false}={}){
  const ips=ipv4(),app=service(port,ips,kicks),server=http.createServer(app.handle)
  server.keepAliveTimeout=30000
  server.on('connection',s=>s.setNoDelay(true))
  server.on('error',e=>{
    console.error(e.code==='EADDRINUSE'?`Port ${port} is in use. Try PORT=${port+1} node server.js`:e.message)
    process.exit(1)
  })
  server.listen(port,'0.0.0.0',()=>{
    setInterval(app.tick,15);setInterval(app.heartbeat,3000)
    const board=`http://localhost:${port}/board`
    console.log(`\nPENALTY   •   Keep this window open. Ctrl+C stops the game.
Projector  ${board}
Phones     ${app.urls.join('  ')||'Connect to Wi-Fi and restart.'}
This Mac   http://localhost:${port}/   (swipe with the mouse)\n`)
    if(open&&process.platform==='darwin')require('node:child_process').execFile('open',[board])
  })
  return {server,app}
}
module.exports={service,start,qrSVG}
if(require.main===module)start({port:Number(process.env.PORT||4180),kicks:Math.max(1,Math.min(10,Number(process.env.KICKS)||5)),open:process.argv.includes('--open')})
