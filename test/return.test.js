// The real phone page against the real server: dropping off and coming back.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const {EventEmitter}=require('node:events'),{Readable}=require('node:stream')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {service}=require('../server')
const web=path.join(__dirname,'..','public'),settle=async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate)}
function world(){
  const room=service(4173,['192.168.1.1'])
  const ask=async(url,body,local,onData)=>{
    const h=(local?'127.0.0.1':'192.168.1.1')+':4173',req=Readable.from(body?[Buffer.from(body)]:[])
    Object.assign(req,{url,method:body?'POST':'GET',socket:{remoteAddress:local?'127.0.0.1':'192.168.1.9'},headers:{host:h,'content-type':'application/json'}})
    const res=Object.assign(new EventEmitter(),{setHeader(){},writeHead(n){this.status=n},destroy(){},write(x){onData?.(x)},end(x){this.raw=x}})
    await room.handle(req,res);return res
  }
  return {room,ask}
}
function phone(w,name){
  const nodes={'#root':{},'#sky':{},'#overlay':{},'#canvas':{},'#pending':{},'#toast':{}},timers=[],store={},streams=[]
  const page={nodes,timers,streams,wifi:true,main:()=>nodes['#root'].innerHTML,
    async fire(ms){for(const t of timers.filter(t=>t.ms===ms&&!t.off)){if(!t.every)t.off=true;t.fn()}await settle()}}
  const timer=every=>(fn,ms)=>{timers.push({fn,ms,every});return timers.length-1}
  class EventSource{
    constructor(url){streams.push(this);this.readyState=1;this.live=true;Promise.resolve().then(()=>w.ask(url,null,false,x=>{if(this.live&&x.startsWith('data: '))this.onmessage?.({data:x.slice(6)})})).then(r=>this.res=r)}
    addEventListener(){}
    close(){this.readyState=2;this.live=false;this.res?.emit('close')}
  }
  const context=vm.createContext({EventSource,AbortController,atob,console,window:{},location:{protocol:'http:',pathname:'/',host:'192.168.1.1:4173'},
    localStorage:{getItem:k=>store[k],setItem:(k,v)=>store[k]=v},setInterval:timer(true),setTimeout:timer(false),clearTimeout:i=>{if(timers[i])timers[i].off=true},
    document:{addEventListener(){},querySelector:q=>nodes[q],querySelectorAll:()=>[]},
    fetch:(url,o)=>page.wifi?w.ask(url,o.body).then(r=>({ok:r.status===200,json:async()=>JSON.parse(r.raw)})):
      new Promise((_,no)=>o.signal?.addEventListener('abort',()=>no(Object.assign(Error('aborted'),{name:'AbortError'}))))})
  for(const [,src] of fs.readFileSync(web+'/index.html','utf8').matchAll(/<script src="([^"]+)"/g)){
    const file=[web,path.join(__dirname,'..','penalty','public')].map(d=>path.join(d,src)).find(f=>fs.existsSync(f))
    if(!src.includes('xlsx'))vm.runInContext(fs.readFileSync(file,'utf8'),context)
  }
  page.run=x=>vm.runInContext(x,context)
  page.join=async i=>{await settle();await page.run(`send({op:'join',name:'${name}',avatar:${i}})`);await settle()}
  return page
}
async function game(){
  const w=world(),pages=[]
  for(let i=0;i<4;i++){pages.push(phone(w,'P'+i));await pages[i].join(i)}
  w.room.game.start();await pages[0].run("send({op:'ping'})")
  return {...w,pages,p:w.room.game.p[0],page:pages[0]}
}
test('the button on an idle phone brings the player back',async()=>{
  const {p,page,pages}=await game()
  p.idle=true;p.misses=2;await pages[1].run("send({op:'back'})");await settle()
  const name=/class="idleNotice".*?data-do="(\w+)"/s.exec(page.main())[1]
  await page.run(`handleButton('${name}')`);await settle()
  assert.equal(p.idle,false);assert.equal(p.misses,0);assert.doesNotMatch(page.main(),/idleNotice/)
})
test('a request stuck on lost Wi-Fi gives up, and the next tap works',async()=>{
  const {p,page}=await game()
  p.idle=true;page.wifi=false
  page.run("handleButton('imBack')");await settle();assert.equal(page.run('busy'),true)
  await page.fire(8000);assert.equal(page.run('busy'),false);assert.match(page.nodes['#toast'].textContent,/Connection lost/)
  page.wifi=true;await page.run("handleButton('imBack')");assert.equal(p.idle,false)
})
test('a phone whose live updates died silently or were closed reconnects by itself',async()=>{
  const {page,pages,p}=await game()
  await page.fire(1500);const before=page.streams.length
  page.streams.at(-1).live=false
  p.idle=true;await pages[1].run("send({op:'back'})");await settle();assert.doesNotMatch(page.main(),/idleNotice/)
  await page.fire(10000);await page.fire(1500)
  assert.equal(page.streams.length,before+1);assert.match(page.main(),/idleNotice/)
  // A healthy connection is left alone.
  await page.fire(10000);await page.fire(1500);await page.fire(3000);assert.equal(page.streams.length,before+1)
  page.streams.at(-1).readyState=2;await page.fire(3000);assert.equal(page.streams.length,before+2)
})
test('every button name is handled once',()=>{
  const code=fs.readFileSync(web+'/app.js','utf8'),names=[...code.slice(code.indexOf('async function handleButton')).matchAll(/case '(\w+)'/g)].map(m=>m[1])
  assert.deepEqual(names.filter((n,i)=>names.indexOf(n)!==i),[])
})
