const {test}=require('node:test')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const {start}=require('../server')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
// Bots and expired turns must advance on a running server without any player input.
test('the running server advances bots by itself',async()=>{
  // A separate folder keeps the bots' duels out of the real list of asked questions.
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'relic-clock-'))
  const server=start(0,'127.0.0.1',false,path.join(dir,'saved-banks.json')),stop=new AbortController()
  try{
    await once(server,'listening')
    const base='http://127.0.0.1:'+server.address().port
    const {key}=await (await fetch(base+'/host-key')).json()
    const post=m=>fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,m})})
    for(let i=0;i<4;i++)assert.equal((await post({op:'add',bot:true})).status,200)
    assert.equal((await post({op:'start'})).status,200)
    const stream=await fetch(base+'/events?t='+key,{signal:AbortSignal.any([stop.signal,AbortSignal.timeout(20000)])})
    let text='';const turns=new Set(),decoder=new TextDecoder()
    for await(const chunk of stream.body){
      text+=decoder.decode(chunk,{stream:true})
      const messages=text.split('\n\n');text=messages.pop()
      for(const m of messages)if(m.startsWith('data: '))turns.add(JSON.parse(m.slice(6)).turn)
      if(turns.size>=3)break
    }
    assert(turns.size>=3)
  }finally{stop.abort();server.closeAllConnections?.();server.close();fs.rmSync(dir,{recursive:true,force:true})}
})
