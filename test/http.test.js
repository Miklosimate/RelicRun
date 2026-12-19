// Exercise Node's actual HTTP parser, response framing, content headers and
// SSE records using a virtual TCP socket. Runs without opening a network port.
const {Duplex}=require('node:stream')
const {once}=require('node:events')
const http=require('node:http')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {service}=require('../server')
class Wire extends Duplex{
  constructor(ip){super();this.remoteAddress=ip;this.raw=''}
  _read(){}
  _write(data,enc,done){this.raw+=data.toString();this.emit('packet');done()}
  setTimeout(){return this}
  setNoDelay(){return this}
}
test('HTTP parser sends the host key only locally, issues a seat, and streams a real SSE response', {timeout:3000}, async()=>{
  const room=service(4173,['192.168.10.1']),server=http.createServer(room.handle)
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
  }finally{for(const socket of wires)socket.destroy();server.close()}
})
