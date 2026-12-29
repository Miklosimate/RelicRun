// Optional real HTTP loopback check. No active lobby is touched.
const {once}=require('node:events')
const assert=require('node:assert/strict')
const http=require('node:http')
const {start}=require('../server')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const count=Number(process.argv[2]||15)
if(![5,10,15,30].includes(count))throw Error('Use 5, 10, 15 or 30 seats.')
async function main(){
  // A separate folder keeps this check out of the real list of asked questions.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'relic-live-'))
  process.on('exit',()=>fs.rmSync(dir,{recursive:true,force:true}))
  const server=start(0,'127.0.0.1',false,path.join(dir,'saved-banks.json'))
  const streams=[]
  const timeout=setTimeout(()=>{console.error('Live check timed out');process.exit(1)},20000)
  try{
    await once(server,'listening')
    const base='http://127.0.0.1:'+server.address().port
    async function post(key,m){
      const res=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({key,m})})
      const reply=await res.json();assert(res.ok,reply.error);return reply
    }
    function watch(key=''){
      let buffer=''
      const meta={}
      streams.push(http.get(base+'/events?t='+key,{agent:false},res=>{
        res.setEncoding('utf8')
        res.on('data',data=>{
          buffer+=data
          const messages=buffer.split('\n\n');buffer=messages.pop()
          for(const msg of messages)if(msg.startsWith('data: '))meta.last=JSON.parse(msg.slice(6))
        })
      }))
      return meta
    }
    const until=async cond=>{while(!cond())await new Promise(resolve=>setTimeout(resolve,10))}
    const admin=(await (await fetch(base+'/host-key')).json()).key
    const tv=watch(),host=watch(admin)
    await post(admin,{op:'config',cfg:{tacticSeconds:0,portals:2,teams:count===15?3:2}})
    const players=await Promise.all(Array.from({length:count},async(_,i)=>{
      const p=await post(null,{op:'join',avatar:i,name:'Test '+i})
      return {...p,stream:watch(p.key)}
    }))
    await until(()=>host.last?.p.filter(p=>p.online).length===count&&players.every(p=>p.stream.last?.me===p.id))
    await post(admin,{op:'start'})
    await until(()=>tv.last?.phase==='play')
    const begin=performance.now()
    let actions=0
    for(let i=0;i<12;i++){
      const {active,turn,p}=tv.last
      const team=players.filter(x=>p.find(a=>a.id===x.id).team===active)
      assert.equal(team.length,Math.floor(count/tv.last.cfg.teams)+(active<count%tv.last.cfg.teams?1:0))
      actions+=team.length
      await Promise.all(team.map(x=>post(x.key,{op:'pass',turn})))
      await until(()=>[host,tv,...players.map(x=>x.stream)].every(x=>x.last?.turn>turn))
    }
    console.log('PASS | '+count+' players + host + projector | '+actions+' passes | '+Math.round(performance.now()-begin)+' ms on loopback')
  }finally{
    for(const req of streams)req.destroy()
    server.close();server.closeAllConnections();clearTimeout(timeout)
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1})
