const {test}=require('node:test')
const {Readable}=require('node:stream')
const {EventEmitter}=require('node:events')
const assert=require('node:assert/strict')
const {service}=require('../server')
function mock(r){
  const run=async (url,m,local=false,origin)=>{
    const req=Readable.from(m?[Buffer.from(JSON.stringify(m))]:[])
    req.url=url;req.method=m?'POST':'GET'
    req.socket={remoteAddress:local?'127.0.0.1':'192.168.10.3'}
    req.headers={host:(local?'127.0.0.1':'192.168.10.1')+':4173','content-type':'application/json',origin}
    const res=new EventEmitter()
    Object.assign(res,{count:0,bytes:0,setHeader(){},writeHead(status){this.status=status},
      write(s){if(s.startsWith('data: ')){this.count++;this.latest=JSON.parse(s.slice(6));this.bytes+=Buffer.byteLength(s)}},
      end(buf){this.raw=buf;try{this.data=JSON.parse(buf)}catch{}}
    })
    await r.handle(req,res)
    return res
  }
  return run
}
test('a full bilingual bank can be saved on the Mac and stays off the LAN streams',async()=>{
  const request=mock(service(4173,['192.168.10.1']))
  const key=(await request('/host-key',null,true)).data.key
  const tv=await request('/events')
  const answers=['A','B','C','D'].map(letter=>letter.repeat(119))
  const bank=Array.from({length:500},(_,i)=>['quiz','Question '+i+' '+ 'x'.repeat(85),answers,
    {prompt:'Kérdés '+i+' '+ 'y'.repeat(85),answer:answers}])
  const payload={key,m:{op:'bank',enabled:['quiz'],bank}}
  assert.equal((await request('/api',payload)).status,413)
  const saved=await request('/api',payload,true)
  assert.equal(saved.status,200)
  assert.equal(saved.data.snapshot.bank.length,500)
  assert.deepEqual(tv.latest.available,['quiz'])
  assert(!tv.latest.bank)
})
test('real request handler with 30 simulated phone streams, projector, host, reconnect and 120 actions',async t=>{
  const r=service(4173,['192.168.10.1']),request=mock(r)
  const hostKey=(await request('/host-key',null,true)).data.key
  const send=(key,m,local=false)=>request('/api',{key,m},local)
  const host=await request('/events?t='+hostKey,null,true),tv=await request('/events')
  const seats=await Promise.all(Array.from({length:30},async(_,i)=>{
    const result=await send(null,{op:'join',avatar:i,name:'Seat '+i,team:i%3})
    assert.equal(result.status,200)
    return {...result.data,stream:await request('/events?t='+result.data.key)}
  }))
  assert.equal(tv.latest.p.length,30);assert.equal(host.latest.p.length,30)
  assert((await request('/qr.svg')).raw.includes('<svg'))
  assert(!tv.latest.bank);assert(host.latest.bank)
  assert.equal((await send(null,{op:'join',name:'extra',avatar:1})).status,400)
  assert.notEqual((await send(seats[0].key,{op:'start'})).status,200)
  assert.equal((await send(hostKey,{op:'start'},true)).status,200)
  const start=performance.now()
  for(let turn=0;turn<12;turn++){
    const snapshot=tv.latest
    const active=seats.filter(x=>snapshot.p.find(p=>p.id===x.id).team===snapshot.active)
    assert.equal(active.length,10)
    const a=await Promise.all(active.map(x=>{
      const action=x.stream.latest.actions[x.id].find(m=>!m.target&&m.op==='move')
      return send(x.key,{turn:snapshot.turn,...(turn===0?action:{op:'pass'})})
    }))
    assert(a.every(y=>y.status===200))
    assert.notEqual(tv.latest.turn,snapshot.turn)
    for(const seat of seats){
      const packet=seat.stream.latest
      assert.equal(packet.turn,tv.latest.turn)
      assert.equal(packet.me,seat.id);assert(!packet.bank)
      assert.deepEqual(Object.keys(packet.actions),[String(seat.id)])
    }
  }
  t.diagnostic('120 accepted requests and broadcasts in '+Math.round(performance.now()-start)+' ms in memory. Median stream bytes including lobby '+seats.map(x=>x.stream.bytes).sort((a,b)=>a-b)[7])
  seats[0].stream.emit('close')
  assert.equal(tv.latest.p.find(p=>p.id===seats[0].id).online,false)
  const restored=await request('/events?t='+seats[0].key)
  assert.equal(restored.latest.me,seats[0].id)
  assert.equal(restored.latest.turn,tv.latest.turn)
  assert.equal(tv.latest.p.filter(p=>p.online).length,30)
})
test('host control is local only, unknown resources are denied, actions do not trust claimed identity',async()=>{
  const r=service(4173,['192.168.10.1']),request=mock(r)
  assert.equal((await request('/host-key')).status,403)
  assert.equal((await request('/host-key',null,true,'http://other.invalid')).status,403)
  assert.equal((await request('/game.js')).status,404)
  assert.equal((await request('/api',{key:'bogus',m:{op:'config'}})).status,403)
  const {key}=(await request('/host-key',null,true)).data
  assert.equal((await request('/api',{key,m:{op:'add',bot:true}})).status,403)
  assert.equal((await request('/api',{key,m:{op:'add',bot:true}},true)).status,200)
  assert.equal((await request('/api',{key,m:{op:'pass',as:1}},true)).status,400)
  for(const file of ['/','/board','/host','/app.js','/art.js','/hex.js','/style.css'])assert.equal((await request(file)).status,200)
})
test('photos are checked, included on first stream load and restored on reconnect',async()=>{
  const r=service(4173,['192.168.10.1']),request=mock(r)
  const tv=await request('/events')
  const pic=require('node:fs').readFileSync(__dirname+'/portrait.jpg')
  const uri=buf=>'data:image/jpeg;base64,'+buf.toString('base64')
  const join=photo=>request('/api',{m:{op:'join',name:'Portrait',photo}})
  const wrong=Buffer.from(pic)
  wrong[wrong.indexOf(Buffer.from([255,192]))+6]=95
  for(const sample of [uri(wrong),uri(pic.subarray(0,100)),'data:image/svg+xml,<svg/>']){
    assert.equal((await join(sample)).status,400)
  }
  const seat=await join(uri(pic))
  assert.equal(seat.status,200)
  assert.equal(tv.latest.p[0].photo,uri(pic))
  const stream=await request('/events?t='+seat.data.key)
  assert.equal(stream.latest.p[0].photo,uri(pic))
  assert.equal(tv.latest.p[0].photo,true)
  stream.emit('close')
  assert.equal((await request('/events?t='+seat.data.key)).latest.p[0].photo,uri(pic))
  assert.equal((await request('/csv.js')).status,200)
})
test('a phone can replace its portrait, remove it and change back with a fresh stream image',async()=>{
  const r=service(4173,['192.168.10.1']),request=mock(r)
  const pic=require('node:fs').readFileSync(__dirname+'/portrait.jpg')
  const uri=buf=>'data:image/jpeg;base64,'+buf.toString('base64')
  const changed=Buffer.concat([pic.subarray(0,2),Buffer.from([255,254,0,3,65]),pic.subarray(2)])
  const post=(key,m)=>request('/api',{key,m})
  const first=(await post(null,{op:'join',name:'One',photo:uri(pic)})).data
  const friend=(await post(null,{op:'join',name:'Two',avatar:2,team:0})).data
  const streams=[await request('/events'),await request('/events?t='+friend.key)]
  const edit=m=>post(first.key,{op:'profile',...m})
  assert.equal((await edit({photo:uri(changed)})).status,200)
  for(const stream of streams)assert.equal(stream.latest.p[0].photo,uri(changed))
  assert.equal((await edit({photo:'invalid'})).status,400)
  assert.equal((await edit({avatar:15,as:friend.id})).status,400)
  assert.equal((await edit({avatar:15,photo:null})).status,200)
  for(const stream of streams){
    assert.equal(stream.latest.p[0].photo,null)
    assert.equal(stream.latest.p[0].avatar,15)
    assert.equal(stream.latest.p[1].avatar,2)
  }
  assert.equal((await edit({photo:uri(changed)})).status,200)
  for(const stream of streams)assert.equal(stream.latest.p[0].photo,uri(changed))
  const reconnected=await request('/events?t='+first.key)
  assert.equal(reconnected.latest.p[0].photo,uri(changed))
  assert.equal(streams[0].latest.p[0].photo,true)
})
test('LAN clients can load UI translations and cannot request the question bank',async()=>{
  const get=mock(service(4173,['192.168.10.1']))
  assert.match((await get('/locale.js')).raw.toString(),/Helyes válasz/)
  for(const file of ['/examples/challenges.json','/game.js','/RelicRun.html'])assert.equal((await get(file)).status,404)
})
