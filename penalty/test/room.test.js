'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http')
const Room=require('../room'),{service}=require('../server')
function run(r,from,ms,each){for(let t=from;t<from+ms;t+=20){each?.(t);r.tick(t)}return from+ms}
const alive=r=>t=>r.players.forEach(p=>{p.seen=t})
test('two people play, the loser goes to the back of the line',()=>{
  const r=new Room(1),[a,b,c]=['A','B','C'].map(n=>r.join(n,0));let now=0
  assert.deepEqual(r.seats,[a,b]);assert.equal(r.view(c,0).you.line,1)
  r.act(a,{op:'ready'},0);r.tick(20);assert.equal(r.phase,'lobby');r.act(b,{op:'ready'},0);r.tick(40);assert.equal(r.phase,'play')
  now=run(r,40,60000,t=>{alive(r)(t);const g=r.game;if(g?.phase==='aim')r.act(r.seats[g.kicker],{op:'shoot',x:g.kicker?6:2.8,y:.5,power:.2,curl:0},t)})
  assert.equal(a.wins,1);assert.equal(r.phase,'lobby');assert.deepEqual(r.seats,[a,c]);assert.equal(r.view(b,now).you.line,1)
})
test('the bot plays with one person and leaves when a second arrives',()=>{
  const r=new Room(),a=r.join('A',0);r.act(a,{op:'bot'},0);assert.ok(r.seats[1].bot)
  const b=r.join('B',0);assert.deepEqual(r.seats,[a,b]);assert.equal(r.players.length,2)
})
test('a phone that goes silent loses, and a waiting player cannot interfere',()=>{
  const r=new Room(),a=r.join('A',0),b=r.join('B',0),c=r.join('C',0)
  for(const p of [a,b])r.act(p,{op:'ready'},0)
  run(r,0,1500);assert.equal(r.game.phase,'aim');assert.equal(r.act(c,{op:'shoot',x:1,y:1,power:1,curl:0},1500),false)
  run(r,1500,8000,()=>{b.seen=c.seen=1e9});assert.equal(r.phase,'over');assert.equal(b.wins,1)
})
test('over http: pages, join, live news, play and refusals',async()=>{
  let app;const server=http.createServer((q,s)=>app.handle(q,s))
  await new Promise(f=>server.listen(0,'127.0.0.1',f));const port=server.address().port
  app=service(port,['10.0.0.9'])
  const ask=(path,{method='GET',body,headers={}}={})=>new Promise((ok,no)=>{
    const q=http.request({port,host:'127.0.0.1',path,method,headers:{...(body?{'Content-Type':'application/json'}:{}),...headers}},s=>{let t='';s.on('data',d=>t+=d);s.on('end',()=>ok({status:s.statusCode,text:t}))})
    q.on('error',no);q.end(body&&JSON.stringify(body))})
  const post=(body,headers)=>ask('/api',{method:'POST',body,headers})
  const first=path=>new Promise(ok=>{const q=http.get({port,host:'127.0.0.1',path},s=>s.once('data',d=>{q.destroy();ok(String(d))}));q.on('error',()=>{})})
  try{
    for(const page of ['/','/board'])for(const [,src] of (await ask(page)).text.matchAll(/(?:src|href)="(\/[^"]+)"/g))assert.equal((await ask(src)).status,200,src)
    for(const p of ['/server.js','/../server.js'])assert.equal((await ask(p)).status,404,p)
    assert.equal((await ask('/',{headers:{Host:'evil.example'}})).status,403)
    assert.equal((await post({op:'join',name:'A'},{Origin:'http://evil.example'})).status,403)
    assert.equal((await post({op:'shoot',key:'no'})).status,403);assert.equal((await post({op:'join',name:' '})).status,400)
    const {key}=JSON.parse((await post({op:'join',name:'Ann'})).text)
    const mine=JSON.parse((await first('/events?t='+key)).split('data: ')[1]);assert.equal(mine.you.name,'Ann');assert.equal(mine.urls,undefined)
    const board=await first('/events');assert.ok(board.includes('10.0.0.9'));assert.ok(!board.includes(key))
    assert.ok((await first('/events?t=wrong')).startsWith('event: removed'))
  }finally{server.close()}
})
