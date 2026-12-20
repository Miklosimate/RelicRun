// Exercise Node's actual HTTP parser, response framing, content headers and
// SSE records using a virtual TCP socket. Runs without opening a network port.
const {Duplex}=require('node:stream')
const {once}=require('node:events')
const http=require('node:http')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {service}=require('../server')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
class Wire extends Duplex{
  constructor(ip){super();this.remoteAddress=ip;this.raw=''}
  _read(){}
  _write(data,enc,done){this.raw+=data.toString();this.emit('packet');done()}
  setTimeout(){return this}
  setNoDelay(){return this}
}
test('HTTP parser sends the host key only locally, issues a seat, and streams a real SSE response', {timeout:3000}, async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'relic-http-')),bankFile=path.join(dir,'saved-banks.json')
  const room=service(4173,['192.168.10.1'],bankFile),server=http.createServer(room.handle)
  const wires=[]
  async function get(url,local=false,payload){
    const wire=new Wire(local?'127.0.0.1':'192.168.10.55')
    wires.push(wire);server.emit('connection',wire)
    const body=payload?JSON.stringify(payload):''
    const h=(local?'127.0.0.1':'192.168.10.1')+':4173'
    const request=[(body?'POST':'GET')+' '+url+' HTTP/1.1','Host: '+h,'Origin: http://'+h,'Content-Type: application/json','Content-Length: '+Buffer.byteLength(body),'',''].join('\r\n')
    const done=once(wire,'packet')
    wire.push(Buffer.from(request+body));await done
    return wire
  }
  try{
    assert.match((await get('/')).raw,/img-src 'self' data: blob:/)
    assert.match((await get('/host-key')).raw,/403 Forbidden/)
    const key=(await get('/host-key',true)).raw.match(/"key":"([a-f0-9]{48})"/)[1]
    const joined=await get('/api',false,{m:{op:'join',avatar:2,name:'Léna'}})
    const token=joined.raw.match(/"key":"([a-f0-9]{48})"/)[1]
    const stream=await get('/events?t='+token)
    assert.match(stream.raw,/text\/event-stream/)
    assert.match(stream.raw,/data: \{.*"me":1/)
    assert(!stream.raw.includes(key))
    assert(!stream.raw.includes('"bank":'))
    const added=await get('/api',true,{key,m:{op:'add',bot:true}})
    assert.match(added.raw,/200 OK/)
    await new Promise(resolve=>setImmediate(resolve))
    assert.match(stream.raw,/"kind":"bot"/)
    const banks=JSON.parse(JSON.stringify(room.game.banks))
    banks[0].enabled=false;banks[1].enabled=true
    const saved=await get('/api',true,{key,m:{op:'bank',banks,enabled:['quiz','text']}})
    assert.match(saved.raw,/200 OK/)
    const restored=service(4173,[],bankFile).game
    assert.equal(restored.bank.length,100)
    assert.equal(restored.banks[0].enabled,false)
    assert.equal(restored.cfg.math,false)
    assert.equal(restored.cfg.quiz,true)
    assert.equal(fs.existsSync(bankFile+'.tmp'),false)
    assert.match((await get('/xlsx.full.min.js',true)).raw,/200 OK/)
    assert(!stream.raw.includes('"banks":'))
  }finally{for(const socket of wires)socket.destroy();server.close();fs.rmSync(dir,{recursive:true,force:true})}
})
