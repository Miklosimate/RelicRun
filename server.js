'use strict'
const http=require('node:http')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {randomBytes}=require('node:crypto')
const Game=require('./game')
const QR=require('./vendor/QRCode')
const token=()=>randomBytes(24).toString('hex')
const ipv4=()=>Object.entries(os.networkInterfaces()).flatMap(([name,entries])=>
  entries.filter(x=>x.family==='IPv4'&&!x.internal&&!x.address.startsWith('169.254.'))
    .map(x=>({name,ip:x.address}))).sort((a,b)=>Number(b.name==='en0')-Number(a.name==='en0')).map(x=>x.ip)
function qrSVG(text){
  const q=new QR(-1,0);q.addData(text);q.make()
  const n=q.getModuleCount()
  let d=''
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+='M'+c+' '+r+'h1v1h-1z'
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 '+(n+8)+' '+(n+8)+'" shape-rendering="crispEdges"><path fill="white" d="M-4 -4H'+(n+4)+'V'+(n+4)+'H-4Z"/><path fill="#071829" d="'+d+'"/></svg>'
}
// Phone cameras join a network from this text. An empty password means an open network.
const wifiText=w=>{
  const safe=v=>v.replace(/[\\;,:"]/g,'\\$&')
  // The QR library writes one byte per character, so accents go in as UTF-8 bytes.
  return Buffer.from('WIFI:T:'+(w.password?'WPA':'nopass')+';S:'+safe(w.name)+';'+(w.password?'P:'+safe(w.password)+';':'')+';').toString('latin1')
}
function readWifi(w){
  const name=typeof w?.name==='string'?w.name.trim():'',password=typeof w?.password==='string'?w.password:''
  if(!name)return null
  if(Buffer.byteLength(name)>32||/[\0-\x1f]/.test(name))throw Error('The Wi-Fi name is too long.')
  if(password&&!/^[\x20-\x7e]{8,63}$/.test(password))throw Error('A Wi-Fi password has 8–63 characters without accents.')
  // A fresh id gives the changed code a new address, so no page shows an old one.
  return {name,password,show:w.show!==false,id:token().slice(0,8)}
}
const staticFiles=new Map(['index.html','app.js','hex.js','art.js','csv.js','xlsx.full.min.js','locale.js','style.css'].map(f=>['/'+f,()=>fs.readFileSync(path.join(__dirname,'public',f))]))
// The penalty shootout has its own folder and can also be played alone.
for(const f of ['pitch.js','swipe.js','scene.js','sound.js'])staticFiles.set('/'+f,()=>fs.readFileSync(path.join(__dirname,'penalty','public',f)))
function service(port=4173,ips=ipv4(),bankFile=null){
  const game=new Game(), hostKey=token(), sessions=new Map(), applicants=new Map(), listeners=new Set()
  if(bankFile&&fs.existsSync(bankFile)){
    const saved=JSON.parse(fs.readFileSync(bankFile,'utf8'))
    const ids=new Set(saved.banks.map(b=>b.id))
    saved.banks.push(...game.banks.filter(b=>!ids.has(b.id)))
    game.admin({op:'bank',...saved})
  }
  // The asked list sits beside the library, so questions do not repeat after a restart.
  const askedFile=bankFile&&path.join(path.dirname(bankFile),'asked-questions.json')
  if(askedFile&&fs.existsSync(askedFile)){
    try{game.restoreAsked(JSON.parse(fs.readFileSync(askedFile,'utf8')))}
    catch(error){console.error('Could not read the list of asked questions, starting a new one: '+error.message)}
  }
  let storedAsked=game.asked
  function storeAsked(){
    if(!askedFile||game.asked===storedAsked)return
    storedAsked=game.asked
    try{
      fs.writeFileSync(askedFile+'.tmp',JSON.stringify([...game.asked]))
      fs.renameSync(askedFile+'.tmp',askedFile)
    }catch(error){console.error('Could not save the list of asked questions: '+error.message)}
  }
  // The Wi-Fi password stays in its own private file on this Mac, never in the question library.
  const wifiFile=bankFile&&path.join(path.dirname(bankFile),'wifi.json')
  let wifi=null
  if(wifiFile&&fs.existsSync(wifiFile)){
    try{wifi=readWifi(JSON.parse(fs.readFileSync(wifiFile,'utf8')))}
    catch(error){console.error('Could not read the saved Wi-Fi: '+error.message)}
  }
  function setWifi(m){
    const next=readWifi(m)
    if(wifiFile){
      if(next)fs.writeFileSync(wifiFile,JSON.stringify({name:next.name,password:next.password,show:next.show}),{mode:0o600})
      else fs.rmSync(wifiFile,{force:true})
    }
    wifi=next
  }
  const sessionId=token().slice(0,12)
  // Phones ping while open. seen holds the last time a phone was connected, pings the last ping.
  const seen=new Map(), pings=new Map()
  let dirty=false,lastTick=0
  const awayAfter=8000, silentAfter=25000
  let rev=0
  const urls=ips.map(ip=>'http://'+ip+':'+port+'/')
  const hostNames=['127.0.0.1:'+port,'localhost:'+port]
  const validHosts=new Set([...hostNames,...urls.map(url=>new URL(url).host)])
  function emit(){
    rev++
    storeAsked()
    const online=new Set([...listeners].map(x=>x.id))
    for(const c of listeners){
      if(c.id&&!game.who(c.id)){c.res.end('event: removed\ndata: {}\n\n');listeners.delete(c);continue}
      // Someone waiting for the host's approval. The page returns to the join form once the request closes.
      const request=c.request&&!c.id&&game.requests.find(r=>r.id===c.request)
      if(c.request&&!c.id&&!request){
        c.res.end('event: removed\ndata: '+JSON.stringify({declined:c.declined})+'\n\n');listeners.delete(c);continue
      }
      const packet=game.view(c.id,c.host,online)
      if(request)packet.pending={name:request.name,team:request.team}
      // Send the latest portrait on connection or whenever its owner changes it.
      for(const player of packet.p)if(player.photo){
        if(c.photos.get(player.id)===player.photoRev)player.photo=true
        else c.photos.set(player.id,player.photoRev)
      }
      // Phones that are already playing have no use for the password.
      if(wifi&&(c.host||c.board&&wifi.show))packet.wifi=wifi
      packet.urls=urls;packet.rev=rev;packet.session=sessionId
      c.res.write('data: '+JSON.stringify(packet)+'\n\n')
    }
  }
  async function handle(req,res){
    const respond=(status,obj,type='application/json')=>{
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'})
      res.end(type==='application/json'?JSON.stringify(obj):obj)
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    const h=req.headers.host
    if(!validHosts.has(h)||(req.headers.origin&&req.headers.origin!=='http://'+h))return respond(403,{error:'Use the address shown on the Mac.'})
    const local=hostNames.includes(h)&&['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    try{
      const url=new URL(req.url,'http://'+h)
      const route=url.pathname, q=url.searchParams
      if(req.method==='GET'){
        if(route==='/host-key')return local?respond(200,{key:hostKey}):respond(403,{error:'Host controls are only on the laptop.'})
        if(route==='/qr.svg'){
          const u=urls[Number(q.get('i')||0)]
          if(typeof u!=='string')return respond(404,{error:'No LAN address available.'})
          // The page redraws often during a match. A cached picture does not flicker.
          if(q.get('u')===u)res.setHeader('Cache-Control','private, max-age=3600')
          return respond(200,qrSVG(u),'image/svg+xml')
        }
        if(route==='/wifi.svg'){
          if(!wifi||!wifi.show&&!local)return respond(404,{error:'No Wi-Fi to show.'})
          if(q.get('v')===wifi.id)res.setHeader('Cache-Control','private, max-age=3600')
          return respond(200,qrSVG(wifiText(wifi)),'image/svg+xml')
        }
        if(route==='/events'){
          const key=q.get('t'), host=local&&key===hostKey,id=sessions.get(key)
          const request=game.requests.find(r=>r.id===applicants.get(key))?.id
          if(key&&!host&&!request&&!game.who(id)){
            res.writeHead(200,{'Content-Type':'text/event-stream'})
            res.end('event: removed\ndata: {}\n\n');return
          }
          res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'})
          const c={host,id,request,res,board:q.get('board')==='1',photos:new Map()}
          if(pings.has(id))pings.set(id,Date.now())
          res.on('close',()=>{listeners.delete(c);emit()})
          listeners.add(c);emit();return
        }
        const file=['/','/host','/board'].includes(route)?'/index.html':route
        if(staticFiles.has(file))return respond(200,staticFiles.get(file)(),file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript')
      }
      if(req.method!=='POST'||route!=='/api')return respond(404,{error:'Unknown route.'})
      if(!/^application\/json\b/i.test(req.headers['content-type']||''))return respond(415,{error:'JSON required.'})
      // The laptop can send an entire bilingual bank in one save.
      const maxBytes=local?16*1024*1024:512*1024
      const chunks=[];let bytes=0
      for await(const buf of req){bytes+=buf.length;if(bytes>maxBytes)return respond(413,{error:'Request too large.'});chunks.push(buf)}
      const {key,m}=JSON.parse(Buffer.concat(chunks).toString())
      if(!m||typeof m.op!=='string')throw Error('Missing action.')
      const id=sessions.get(key)
      let reply={ok:true}
      if(m.op==='ping'){if(id&&game.who(id))pings.set(id,Date.now());return respond(200,{ok:true,rev,session:sessionId})}
      if(game.tick())emit()
      if(m.op==='join'){
        if(id&&game.who(id))throw Error('Already joined.')
        if(game.requests.some(r=>r.id===applicants.get(key)))throw Error('Your request was already sent.')
        const session=token()
        if(game.asksHost()){
          applicants.set(session,game.apply(m.name,m.avatar,m.team,m.photo));reply={key:session,pending:true}
        }else{
          const pid=game.add(m.name,m.avatar,'phone',m.team,m.photo)
          sessions.set(session,pid);reply={key:session,id:pid}
        }
      }else if(m.op==='withdraw'){
        game.withdraw(applicants.get(key))
      }else if(m.op==='rejoin'){
        // Someone who lost their session takes back their own seat while nobody is using it.
        if(id&&game.who(id))throw Error('Already joined.')
        const p=game.who(m.id)
        if(p?.kind!=='phone')throw Error('No such player.')
        if([...listeners].some(c=>c.id===p.id))throw Error('That seat is in use on another phone.')
        for(const [k,v] of sessions)if(v===p.id)sessions.delete(k)
        const session=token();sessions.set(session,p.id);reply={key:session,id:p.id}
        Object.assign(p,{idle:false,misses:0,away:false});seen.set(p.id,Date.now())
      }else if(local&&key===hostKey){
        if(m.as!==undefined){
          if(game.who(m.as)?.kind!=='local')throw Error('Pick a local seat.')
          game.act(m.as,m)
        }else if(m.op==='wifi')setWifi(m)
        else if(m.op==='preview')reply.preview=game.preview(m)
        else {
          const before=m.op==='bank'?{banks:game.banks,bank:game.bank,cfg:{...game.cfg},asked:game.asked}:null
          const result=game.admin(m)
          if(m.op==='admit'){
            // The waiting phone keeps its key, which now opens the new seat.
            for(const [k,r] of applicants)if(r===m.id)sessions.set(k,result)
            for(const c of listeners)if(c.request===m.id)c.id=result
          }
          if(m.op==='decline')for(const c of listeners)if(c.request===m.id)c.declined=true
          if(m.op==='bank'&&bankFile){
            try{
              fs.writeFileSync(bankFile+'.tmp',JSON.stringify({banks:game.banks,enabled:require('./public/hex').contests.filter(t=>game.cfg[t]),sums:game.cfg.sums}))
              fs.renameSync(bankFile+'.tmp',bankFile)
            }catch(error){Object.assign(game,before);throw error}
          }
        }
      }else if(id&&game.who(id))game.act(id,m)
      else return respond(403,{error:'Join from the lobby first.'})
      for(const [k,v] of sessions)if(!game.who(v))sessions.delete(k)
      for(const [k,v] of applicants)if(!game.requests.some(r=>r.id===v))applicants.delete(k)
      if(local&&key===hostKey&&['config','add','team','remove','takeover','balance','generate','bank'].includes(m.op)){
        reply.snapshot={...game.view(null,true,new Set([...listeners].map(c=>c.id))),urls,...(wifi&&{wifi}),rev:rev+1,session:sessionId}
      }
      // Suggestions arrive in bursts from many phones. The clock sends them together.
      if(m.op==='preview')return respond(200,reply)
      if(m.op==='tip')dirty=true
      else emit()
      // Lets the page notice that its live updates have stopped.
      respond(200,{...reply,rev,session:sessionId})
    }catch(e){respond(400,{error:e.message||'Invalid action.'})}
  }
  function presence(now=Date.now()){
    let changed=false
    // A phone that vanished without closing its connection stops pinging.
    for(const c of listeners)if(c.id&&now-(pings.get(c.id)??now)>silentAfter){
      listeners.delete(c);c.res.destroy?.();changed=true
    }
    const online=new Set([...listeners].map(c=>c.id)),phones=game.p.filter(p=>p.kind==='phone')
    // If every phone drops at once the network is down, so nobody counts as away.
    const anyone=phones.some(p=>online.has(p.id))
    for(const p of phones){
      if(online.has(p.id)||!seen.has(p.id))seen.set(p.id,now)
      const away=anyone&&now-seen.get(p.id)>awayAfter
      if(away!==!!p.away){p.away=away;changed=true}
    }
    return changed
  }
  function timer(now=Date.now()){
    const changed=presence(now)
    // With only bots playing, a match would be over in seconds. One action a second leaves time to watch and join.
    const botsOnly=game.phase==='play'&&game.p.every(p=>p.kind==='bot')
    const moved=(!botsOnly||now-lastTick>=1000)&&game.tick()
    if(moved)lastTick=now
    if(moved||changed||dirty){dirty=false;emit()}
  }
  function heartbeat(){for(const c of listeners)c.res.write(': keep-alive\n\n')}
  return {handle,timer,heartbeat,urls,game}
}
function start(port=4173,host='0.0.0.0',open=false,bankFile=path.join(__dirname,'quiz','saved-banks.json')){
  let room
  //const server=http.createServer((req,res)=>room.handle(req,res))
  const server=http.createServer((req,res)=>{
    const address=room.urls[0] || 'http://127.0.0.1:' + room.game.port; // Use the first URL or default to localhost
    req.url = req.url.replace(/\/board/, '/' + address.split(':')[1] + '/board');
    return room.handle(req, res);
  })

  server.on('error',e=>{
    console.error(e.code==='EADDRINUSE'?'Port in use. Try PORT=4174 node server.js':e.message)
    process.exitCode=1
  })
  server.listen(port,host,()=>{
    const p=server.address().port
    room=service(p,host==='127.0.0.1'?['127.0.0.1']:ipv4(),bankFile)
    // Treasure Run is the crowd favorite, so a new room starts with it, after a minute
    // to plan. Setup can change both.
    room.game.admin({op:'config',cfg:{goal:'vault',tacticSeconds:60}})
    const admin='http://127.0.0.1:'+p+'/host'
    //console.log('\nRELIC RUN   •   Keep this window open. Ctrl+C stops the game.\nHost       '+admin+'\nProjector  http://127.0.0.1:'+p+'/board\nPhones     '+(room.urls.join('  ')||'Connect to Wi-Fi and restart.')+'\n')
    // Bots and expired countdowns only advance on this clock.
    const clock=setInterval(()=>room.timer(),100), beat=setInterval(room.heartbeat,12000)
    server.on('close',()=>{clearInterval(clock);clearInterval(beat)})
    //if(open&&process.platform==='darwin')require('node:child_process').execFile('open',[admin])
    console.log('\nRELIC RUN   •   Keep this window open. Ctrl+C stops the game.\nHost       '+admin+'\nBoard \t'+room.urls[0]+'board\nPhones     '+(room.urls.join('  ')||'Connect to Wi-Fi and restart.')+'\n')

  })
  return server
}
module.exports={service,start,qrSVG,wifiText}
if(require.main===module)start(Number(process.env.PORT||4173),'0.0.0.0',process.argv.includes('--open'))
