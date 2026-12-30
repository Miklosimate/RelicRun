// Whole teams in duels, auto-pass, joining a running game, long arrows and extra portals.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Readable}=require('node:stream'),{EventEmitter}=require('node:events')
const H=require('../public/hex'),M=require('../map'),Game=require('../game'),{service}=require('../server')
const bank=[['quiz','Q?',['right','w1','w2','w3']],['estimate','E?',100],['text','T?','Asia'],['math','M?',7],['charades','Lion || Oroszlán']]
// Nine phones, three per team. Player 1 attacks player 2.
function room(type,cfg={}){
  const g=new Game()
  g.admin({op:'config',cfg:{teams:3,boosts:false,bows:false,chariots:false,portals:0,rps:false,ttt:false,...cfg},walls:[]})
  g.admin({op:'bank',bank})
  for(let i=0;i<9;i++)g.add('P'+(i+1),i,'phone',i%3)
  g.start();g.order=[0,1,2];g.begin(0)
  const [a,b]=g.p;a.at='0,1';b.at='0,2'
  if(type){
    g.act(1,{...g.actions(a).find(m=>m.target===2),turn:g.turn})
    g.act(2,{op:'choose',type,duel:g.duel.id})
  }
  return g
}
const say=(g,id,op,value)=>g.act(id,{op,value,duel:g.duel.id})
const wrong=g=>(g.duel.answer+1)%4
test('every phone gets the right role, and suggestions stay inside the team',()=>{
  const g=room('quiz')
  assert.deepEqual([1,2,4,5,3,9].map(id=>g.view(id).duel.role),['fighter','fighter','mate','mate','crowd','crowd'])
  say(g,3,'tip',1)
  assert.throws(()=>say(g,4,'tip',2),/closed/);assert.equal(g.view(4).duel.options.length,4)
  for(const id of [1,2,4])assert.equal(g.view(id).duel.tips,undefined)
  assert.deepEqual(g.view(6).duel.tips,[{id:3,value:1}])
  for(const v of [g.view(),g.view(null,true)]){assert.equal(v.duel.tips,undefined);assert.deepEqual(v.duel.tippedTeams,[2])}
  assert.throws(()=>say(g,1,'tip',1),/closed/);assert.throws(()=>say(g,3,'tip',9),/valid/)
})
test('a correct player in the duel still wins at once',()=>{
  const g=room('quiz');say(g,3,'tip',g.duel.answer)
  const right=g.duel.answer;say(g,2,'answer',wrong(g));say(g,1,'answer',right)
  assert.equal(g.outcome.winner,1);assert.equal(g.outcome.reason,'correct')
})
test('when both are wrong, a team that knew it votes for the winner',()=>{
  const g=room('quiz'),right=g.duel.answer
  say(g,3,'tip',right);say(g,1,'answer',(right+1)%4);say(g,2,'answer',(right+2)%4)
  assert.equal(g.duel.type,'verdict');assert.equal(g.duel.team,2)
  assert.equal(g.view(3).duel.role,'judge');assert.equal(g.view(3).duel.solution,'right')
  assert.equal(g.view(4).duel,null)
  assert.throws(()=>say(g,4,'pick',1),/closed/);assert.throws(()=>say(g,3,'pick',4),/two players/)
  say(g,3,'pick',2);assert.equal(g.duel.type,'verdict');say(g,6,'pick',2)
  assert.equal(g.duel,null);assert.equal(g.outcome.winner,2);assert.equal(g.outcome.reason,'crowd')
  assert.match(g.outcome.text,/Purple/);assert.equal(g.p[0].at,g.map.bases[0])
})
test('an even or missing vote goes to rock, paper, scissors',()=>{
  const g=room('quiz'),right=g.duel.answer
  say(g,3,'tip',right);say(g,1,'answer',(right+1)%4);say(g,2,'answer',(right+1)%4)
  g.tick(g.deadline+1);assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'split')
})
test('other teams get a short last call only while they could still matter',()=>{
  const g=room('quiz'),right=g.duel.answer
  say(g,1,'answer',(right+1)%4);say(g,2,'answer',(right+1)%4)
  assert.equal(g.duel.type,'quiz');assert(g.view(3).duel.lastCall);assert(g.deadline-Date.now()<=10000)
  say(g,3,'tip',(right+2)%4);say(g,6,'tip',(right+2)%4);say(g,9,'tip',(right+2)%4)
  assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'bothWrong')
  const off=room('quiz',{crowd:false})
  assert.equal(off.view(3).duel,null);assert.equal(off.view(4).duel.role,'mate')
  say(off,1,'answer',wrong(off));say(off,2,'answer',wrong(off));assert.equal(off.duel.type,'rps')
})
test('the closest team wins an estimate, using its middle guess',()=>{
  const g=room('estimate')
  say(g,3,'tip',98);say(g,6,'tip',5000);say(g,9,'tip',10)
  assert.equal(g.view(3).duel.teamTip,98)
  say(g,1,'answer',90);say(g,2,'answer',120)
  assert.equal(g.duel.type,'verdict')
  const h=room('estimate')
  for(const id of [3,6,9])say(h,id,'tip',10)
  say(h,1,'answer',90);say(h,2,'answer',120);assert.equal(h.outcome.winner,1)
})
test('an absent player is not answered for, and the opponent does not wait long',()=>{
  const g=room('text');g.p[0].away=true
  say(g,2,'answer','Africa');g.tick();assert(g.deadline-Date.now()<=10000);assert.deepEqual(Object.keys(g.duel.votes),['2'])
  g.tick(g.deadline+1);assert.equal(g.outcome.winner,2);assert.equal(g.outcome.reason,'time')
})
test('charades: any other team can guess first and then decides',()=>{
  const g=room('charades')
  assert.equal(g.view(3).duel.role,'crowd');assert.equal(g.view(3).duel.activityWord,undefined)
  say(g,3,'answer','tiger');say(g,3,'answer','oroszlán')
  assert.equal(g.duel.type,'verdict');assert.equal(g.duel.team,2)
})
test('auto-pass skips offline and repeatedly silent players, never the whole room',()=>{
  const g=room();g.p[3].away=true
  g.act(1,{op:'pass',turn:g.turn});g.tick();assert.equal(g.active,0)
  g.act(7,{op:'pass',turn:g.turn});assert.equal(g.active,1)
  const h=room();h.p.forEach(p=>p.away=true);h.tick();assert.equal(h.active,0)
  const i=room(),silent=i.p[0]
  for(let round=0;round<2;round++){
    for(const id of [4,7])i.act(id,{op:'pass',turn:i.turn})
    i.tick(i.turnDeadline+1)
    for(const id of [2,5,8,3,6,9])i.act(id,{op:'pass',turn:i.turn})
    if(i.active!==0){i.order=[0,1,2];i.begin(0)}
  }
  assert(silent.idle);i.tick();assert(silent.done)
  i.act(1,{op:'back'});assert(!silent.idle)
  const off=room(null,{autoPass:false});off.p[0].away=true;off.tick();assert(!off.p[0].done)
})
test('an absent chest carrier leaves the chest for teammates',()=>{
  const g=room(null,{goal:'vault'}),p=g.p[0]
  g.chest=null;g.carrier=1;p.away=true;g.tick()
  assert.equal(g.carrier,null);assert.equal(g.chest,'0,1')
})
test('latecomers join the smallest or a chosen team without disturbing the match',()=>{
  const g=room();g.p[1].away=true;g.cfg.lateJoin='open'
  const map=g.map,at=g.p[0].at,auto=g.who(g.add('Late',20,'phone',-1)),chosen=g.who(g.add('Pick',21,'phone',2))
  assert.equal(auto.team,1);assert.equal(auto.at,map.bases[1]);assert.equal(chosen.team,2)
  assert.equal(g.map,map);assert.equal(g.p[0].at,at);assert.equal(g.phase,'play')
  assert.throws(()=>g.add('late',22,'phone',-1),/taken/);assert.throws(()=>g.add(null,null,'bot'),/progress/)
  const solo=new Game();solo.admin({op:'config',cfg:{teams:0}});solo.add('A',0);solo.add('B',1);solo.start()
  assert.throws(()=>solo.add('C',2),/progress/)
})
test('timers change during a match and arrow range follows the setting',()=>{
  const g=room();g.admin({op:'timing',seconds:20,duelSeconds:60})
  assert.equal(g.cfg.seconds,20);assert.throws(()=>g.admin({op:'timing',seconds:5}))
  for(const [bowRange,hit] of [[5,false],[10,true]]){
    const h=room(null,{radius:7,bowRange});h.p[0].at='-5,0';h.p[1].at='4,0';h.p[0].bow=true
    assert.equal(h.actions(h.p[0]).some(a=>a.op==='shoot'),hit)
  }
})
test('up to twelve portal pairs build on large boards and smaller boards cap them',()=>{
  for(const [radius,want] of [[3,6],[4,9],[5,12],[6,12],[7,12]])for(const goal of ['hunt','vault'])for(let seed=0;seed<12;seed++){
    const m=M.build({radius,seed,goal,count:7,portals:12,density:33,bows:true,boosts:true,assist:true},Array(6).fill(5))
    assert.equal(m.portals.length,want);assert.equal(m.sites.length,goal==='hunt'?7:0)
    assert(M.graph(radius,m.walls,m.portals).connected())
  }
})
function client(r){
  return async(url,m,local=false)=>{
    const req=Readable.from(m?[Buffer.from(JSON.stringify(m))]:[])
    Object.assign(req,{url,method:m?'POST':'GET',socket:{remoteAddress:local?'127.0.0.1':'192.168.1.9'},headers:{host:(local?'127.0.0.1':'192.168.1.1')+':4173','content-type':'application/json'}})
    const res=Object.assign(new EventEmitter(),{setHeader(){},writeHead(n){this.status=n},destroy(){this.gone=true},
      write(x){if(x.startsWith('data: '))this.latest=JSON.parse(x.slice(6))},end(x){this.raw=x;try{this.data=JSON.parse(x)}catch{}}})
    await r.handle(req,res);return res
  }
}
test('server marks lost phones away, lets them take their seat back, and refuses a seat in use',async()=>{
  const r=service(4173,['192.168.1.1']),ask=client(r),api=(key,m,local)=>ask('/api',{key,m},local)
  const host=(await ask('/host-key',null,true)).data.key,seats=[]
  for(let i=0;i<4;i++){const {data}=await api(null,{op:'join',name:'S'+i,avatar:i});seats.push({...data,stream:await ask('/events?t='+data.key)})}
  await api(host,{op:'start'},true)
  const [a,b]=seats,now=Date.now()
  r.timer(now);assert.equal((await api(null,{op:'rejoin',id:a.id})).status,400)
  a.stream.emit('close');r.timer(now+2000);assert(!r.game.who(a.id).away)
  r.timer(now+9000);assert(r.game.who(a.id).away)
  const back=await api(null,{op:'rejoin',id:a.id});assert.equal(back.status,200);assert.equal(back.data.id,a.id)
  assert(!r.game.who(a.id).away);assert.equal((await api(a.key,{op:'back'})).status,403)
  // A phone that pinged once and then went silent is dropped even though its stream looks open.
  await api(b.key,{op:'ping'});r.timer(Date.now()+46000);assert(b.stream.gone)
  // If every phone vanishes together, it is the network.
  for(const s of seats)s.stream.emit('close')
  r.timer(now+200000);assert(r.game.p.every(p=>!p.away))
})

test('teams start side by side on their own safe row',()=>{
  const g=new Game();g.admin({op:'config',cfg:{goal:'vault'}})
  for(let i=0;i<30;i++)g.add('P'+i,i)
  g.admin({op:'generate',cfg:{portals:12}})
  assert.equal(new Set(g.p.map(p=>p.at)).size,30)
  for(const row of g.map.camps){assert.equal(row.length,5);assert(row.every(t=>H.dist(t)===7))}
  const home=g.map.camps.flat()
  assert.equal(new Set(home).size,30)
  for(const t of [...g.map.portals.flat(),g.map.vault,...Object.keys(g.map.items)])assert(!home.includes(t))
  const last=g.p.at(-1),spot=last.at;last.at='0,0';g.resetPlayer(last);assert.equal(last.at,spot)
  g.start();g.chest=null;g.carrier=last.id;g.arrive(last,g.map.camps[last.team][3]);assert.equal(g.winner,last.team)
  for(const [radius,teams] of [[3,6],[3,2],[4,5],[5,6],[7,6]]){
    const m=M.build({radius,seed:4,goal:'vault',count:4,assist:true},Array(teams).fill(5)),all=m.camps.flat()
    assert.equal(new Set(all).size,all.length)
    m.camps.forEach((c,i)=>assert.equal(c[0],m.bases[i]))
  }
})
test('tactic time blocks moves until every team is ready, time is up or the host starts',()=>{
  const fresh=()=>{const g=new Game();g.admin({op:'config',cfg:{teams:3,tacticSeconds:60}});for(let i=0;i<9;i++)g.add('P'+(i+1),i,'phone',i%3);g.start();return g}
  const g=fresh()
  assert.equal(g.round,0);assert.deepEqual(g.actions(g.p[0]),[]);assert(g.view(1).ms>59000);assert.deepEqual(g.view(1).tactics,{ready:[],teams:g.order})
  g.act(1,{op:'ready'});g.act(4,{op:'ready'});g.act(2,{op:'ready'});assert(g.tactics)
  g.act(3,{op:'ready'});assert.equal(g.tactics,null);assert.equal(g.round,1);assert(g.turnDeadline)
  assert.throws(()=>g.act(1,{op:'ready'}),/started/)
  const h=fresh();h.admin({op:'pause'});h.freeze-=5000;h.admin({op:'pause'});assert(h.tactics.deadline-Date.now()>64000)
  h.tick(h.tactics.deadline+1);assert.equal(h.round,1)
  const i=fresh();i.admin({op:'skip'});assert.equal(i.round,1)
  const j=fresh();j.act(1,{op:'ready'});j.act(2,{op:'ready'});for(const id of [3,6,9])j.who(id).away=true
  j.tick();assert.equal(j.round,1)
  const bots=new Game();bots.admin({op:'config',cfg:{tacticSeconds:60}});for(let k=0;k<4;k++)bots.add(null,null,'bot');bots.start();assert.equal(bots.tactics,null)
})
test('teammates of the attacker can move while the duel runs',()=>{
  const g=room('quiz');const move=g.view(4).actions[4].find(a=>a.op==='move'&&!a.target)
  assert(move);g.act(4,{...move,turn:g.turn});assert.equal(g.who(4).at,move.to);assert.equal(g.duel.type,'quiz')
})
test('late phones ask the host, who admits them to a chosen team or declines',async()=>{
  const r=service(4173,['192.168.1.1']),ask=client(r),api=(key,m,local)=>ask('/api',{key,m},local),g=r.game
  const host=(await ask('/host-key',null,true)).data.key
  const tv=await ask('/events'),desk=await ask('/events?t='+host,null,true)
  for(let i=0;i<4;i++)await api(null,{op:'join',name:'S'+i,avatar:i})
  await api(host,{op:'start'},true)
  const late=async(name,avatar=9,team=-1)=>{const x=await api(null,{op:'join',name,avatar,team});return {...x,stream:x.data.key&&await ask('/events?t='+x.data.key)}}
  const a=await late('Ann',9,0),b=await late('Bob'),c=await late('Cy')
  assert.equal(g.p.length,4);assert.equal(a.data.pending,true)
  assert.deepEqual(a.stream.latest.pending,{name:'Ann',team:0});assert(!a.stream.latest.me)
  assert.deepEqual(desk.latest.requests.map(x=>x.name),['Ann','Bob','Cy'])
  assert(!tv.latest.requests);assert(!a.stream.latest.requests)
  assert.equal((await late('ann')).status,400);assert.equal((await api(a.data.key,{op:'join',name:'Two',avatar:8})).status,400)
  const [ia,ib]=g.requests.map(x=>x.id)
  for(const k of [null,a.data.key])assert.notEqual((await api(k,{op:'admit',id:ia,team:1})).status,200)
  assert.equal((await api(host,{op:'admit',id:ia,team:9},true)).status,400);assert.equal(g.requests.length,3)
  assert.equal((await api(host,{op:'admit',id:ia,team:1},true)).status,200)
  const ann=g.p.find(p=>p.name==='Ann')
  assert.equal(ann.team,1);assert.equal(a.stream.latest.me,ann.id);assert(!a.stream.latest.pending)
  assert.equal((await api(a.data.key,{op:'back'})).status,200)
  assert.equal((await ask('/events?t='+a.data.key)).latest.me,ann.id)
  await api(host,{op:'decline',id:ib},true)
  assert.match(b.stream.raw,/event: removed\ndata: {"declined":true}/)
  assert.match((await ask('/events?t='+b.data.key)).raw,/removed/)
  assert.equal((await api(c.data.key,{op:'withdraw'})).status,200);assert.match(c.stream.raw,/removed/);assert.equal(g.requests.length,0)
  // Two people waiting with the same animal can both get in.
  await late('Dee',12);await late('Eve',12)
  for(const x of [...g.requests])assert.equal((await api(host,{op:'admit',id:x.id,team:0},true)).status,200)
  assert.equal(new Set(g.p.map(p=>p.avatar)).size,g.p.length)
  const f=await late('Fay',20);g.win(0);r.timer();await api(host,{op:'lobby'},true)
  assert.match(f.stream.raw,/removed/);assert.equal(g.requests.length,0)
  assert.equal((await api(f.data.key,{op:'join',name:'Fay',avatar:20})).status,200)
})
test('late joining can be open or closed',()=>{
  const g=room(null,{lateJoin:'no'})
  assert.throws(()=>g.add('Z',20,'phone',0),/progress/);assert.throws(()=>g.apply('Z',20,0),/progress/)
  assert.throws(()=>g.configValues({lateJoin:'maybe'}))
})
test('robots alone act once a second, and at full speed once a person plays',()=>{
  const r=service(4173,[]),g=r.game,now=Date.now();let ticks=0
  g.admin({op:'config',cfg:{teams:2}});for(let i=0;i<4;i++)g.admin({op:'add',bot:true})
  g.admin({op:'start'});g.tick=()=>{ticks++;return true}
  for(let i=0;i<30;i++)r.timer(now+i*100)
  assert.equal(ticks,3)
  g.admit(g.apply('Zed',20,0),0);ticks=0
  for(let i=30;i<40;i++)r.timer(now+i*100)
  assert.equal(ticks,10)
})
