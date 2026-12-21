const test=require('node:test')
const assert=require('node:assert/strict')
const H=require('../public/hex'),M=require('../map'),Game=require('../game')
function playing(n=2,cfg={},bank){
  const g=new Game()
  g.admin({op:'config',cfg:{teams:2,boosts:false,bows:false,...cfg},walls:[]})
  if(bank)g.admin({op:'bank',bank})
  for(let i=0;i<n;i++)g.add('P'+i,i)
  g.start();g.order=[0,1];g.begin(0)
  return g
}
function move(g,p,to,type){
  const m=g.actions(p).find(a=>a.to===to&&a.op==='move')
  assert.ok(m,'legal move to '+to)
  g.act(p.id,{turn:g.turn,...m})
  if(type)g.act(m.target,{op:"choose",type,duel:g.duel.id})
}
function battle(type='rps',cfg={},n=2){
  const g=playing(n,cfg),[a,b]=g.p
  a.at='0,1';b.at='0,2'
  move(g,a,b.at,type)
  return g
}
function vote(g,i,value){
  g.act(g.p[i].id,{op:'answer',duel:g.duel.id,value})
}
test('all supported maze sizes connected, no illegal or duplicate edges, sixfold rotational walls',()=>{
  for(const R of [3,4,5,6,7]){
    const all=H.cells(R),walls=M.maze(R,28,'hunt'),g=M.graph(R,walls)
    assert.equal(all.length,1+3*R*(R+1))
    assert.ok(g.connected())
    assert.equal(new Set(walls).size,walls.length)
    for(const w of walls){
      const [a,b]=w.split('|')
      assert(!g.adj.get(a).includes(b));assert(!g.adj.get(b).includes(a))
      assert(walls.includes(H.edge(H.rotate(a),H.rotate(b))))
    }
    for(let n=2;n<=15;n++)assert.equal(new Set(M.homes(R,n)).size,n)
  }
})
test('fairness DP and partition are exact on a tiny line',()=>{
  const D={o:{a:2,b:3},a:{b:5},b:{a:5}}
  assert.equal(M.makespan(D,'o',['a','b'],1),7)
  assert.equal(M.makespan(D,'o',['a','b'],2),3)
})
test('default three teams have equal ideal costs, custom walls must preserve connectivity',()=>{
  const g=new Game(),before=JSON.stringify(g.map)
  assert.equal(new Set(g.map.costs).size,1)
  assert.throws(()=>g.admin({op:'config',walls:H.edges(5)}),/cut off/)
  assert.equal(JSON.stringify(g.map),before)
  assert.throws(()=>g.admin({op:'config',walls:['0,0|1,1']}),/Invalid/)
  assert.throws(()=>g.admin({op:'config',cfg:{count:100}}))
})
test('shared team actions, occupied friendly hexes, out of turn and stale requests',()=>{
  const g=playing(4),[a,b,c]=g.p,turn=g.turn
  assert.throws(()=>g.act(b.id,{turn,op:'pass'}))
  move(g,a,'4,0');assert.equal(g.active,0)
  assert.throws(()=>g.act(a.id,{op:'pass',turn}))
  move(g,c,'4,0');assert.equal(g.active,1)
  g.admin({op:'skip'})
  assert.throws(()=>g.act(a.id,{op:'pass',turn}))
  assert.throws(()=>g.act(a.id,{op:'move',to:'-4,0',turn:g.turn}))
})
test('a rival cannot spoof an empty destination or shoot through a wall, ally or sanctuary',()=>{
  const g=playing(4),[a,b,c]=g.p;a.at='0,0';b.at='3,0';a.bow=true
  c.at='1,0';assert(!g.actions(a).some(x=>x.op==='shoot'))
  c.at='0,2';g.graph=M.graph(5,['1,0|2,0'])
  assert(!g.actions(a).some(x=>x.op==='shoot'))
  g.graph=M.graph(5,[]);b.at='5,0'
  assert(!g.actions(a).some(x=>x.op==='shoot'))
  b.at='1,0'
  assert.throws(()=>g.act(a.id,{op:'move',turn:g.turn,to:b.at}),/path/)
})
test('one shot returns the target, drops both bows and the chest, any player can recover one',()=>{
  const g=playing(2,{goal:'vault',bows:true}),[a,b]=g.p
  a.at='0,0';b.at='2,0';a.bow=b.bow=true;g.chest=null;g.carrier=b.id
  g.act(a.id,{...g.actions(a).find(m=>m.op==='shoot'),turn:g.turn})
  assert.equal(b.at,'-5,0');assert.equal(g.drops['2,0'],2);assert.equal(g.chest,'2,0')
  assert(!a.bow&&!b.bow);g.arrive(a,'2,0');assert(a.bow);assert.equal(g.carrier,a.id)
  g.arrive(a,g.map.bases[a.team]);assert.equal(g.winner,0)
})
test('x2, x3 and dash expire on use and cannot pass through an opponent',()=>{
  for(const [speed,limit] of [['x2',2],['x3',3],['dash',5]]){
    const g=playing(),[a,b]=g.p;a.at='0,0';a.boost=speed;b.at='0,-2'
    assert.equal(g.actions(a).filter(x=>x.d===0).length,limit)
    assert.equal(g.actions(a).filter(x=>x.d===4).length,2)
    move(g,a,limit+',0');assert.equal(a.boost,'')
  }
})
test('every side can score the same sites but cannot double-count them',()=>{
  const g=playing(4,{count:2}),[a,b,c]=g.p,[first,last]=g.map.sites
  g.arrive(a,first);g.arrive(c,first);g.arrive(b,first)
  assert.deepEqual(g.bags,[[0],[0]])
  g.resetPlayer(a);g.arrive(c,last);assert.equal(g.winner,0)
})
test('sealed RPS, tied-hand replay, locked choices, player reset, attacker advances',()=>{
  const g=battle(),[a,b]=g.p
  vote(g,0,0);assert.throws(()=>vote(g,0,1))
  assert(!('votes' in g.view(b.id).duel));vote(g,1,0)
  assert.equal(g.duel.round,2);assert.equal(g.outcome,null)
  vote(g,1,2);vote(g,0,0)
  assert.equal(g.duel,null);assert.equal(g.outcome.winner,a.id);assert.equal(g.outcome.reason,'hands')
  assert.equal(a.at,'0,2');assert.equal(b.at,'-5,0')
  assert.equal(g.active,1)
})
test('rival stack keeps the tile when one defender loses',()=>{
  const g=battle('rps',{},4);g.p[3].at=g.p[1].at
  vote(g,0,2);vote(g,1,1)
  assert.equal(g.p[0].at,'0,1');assert.equal(g.p[1].at,'-5,0')
})
test('two independent duels accept moves and resolve independently',()=>{
  const g=playing(4),[a,b,c,d]=g.p
  ;[[a,'0,0'],[b,'0,1'],[c,'2,0'],[d,'2,1']].forEach(([p,tile])=>p.at=tile)
  for(const [attacker,defender] of [[a,b],[c,d]]){
    const move=g.actions(attacker).find(x=>x.target===defender.id)
    assert(move)
    g.act(attacker.id,{...move,turn:g.turn})
  }
  assert.equal(g.duels.length,2)
  assert.equal(g.view(a.id).duel.a,a.id)
  assert.equal(g.view(c.id).duel.a,c.id)
  assert.equal(g.view(null,true).duels.length,2)
  const choices=g.duels.slice()
  for(const duel of choices)g.act(duel.b,{op:'choose',type:'rps',duel:duel.id})
  const [first,second]=g.duels
  g.act(first.a,{op:'answer',duel:first.id,value:0})
  g.act(first.b,{op:'answer',duel:first.id,value:2})
  assert.equal(g.duels.length,1)
  assert.equal(g.duels[0].id,second.id)
  g.act(second.a,{op:'answer',duel:second.id,value:0})
  g.act(second.b,{op:'answer',duel:second.id,value:2})
  assert.equal(g.duels.length,0)
  assert.equal(g.outcome.id,second.id)
})
test('closest guess wins, correct answer excluded from all match snapshots, timed forfeits',()=>{
  for(const t of ['estimate']){
    const g=battle(t),[a,b]=g.p
    assert(!('answer' in g.view(a.id).duel));assert(!g.view(null,true).bank)
    const ans=g.duel.answer
    vote(g,0,ans+6);vote(g,1,ans+2)
    assert.equal(a.at,'5,0');assert.equal(b.at,'0,2')
  }
  const g=battle();vote(g,0,0);g.tick(g.deadline+1);assert.equal(g.p[1].at,'-5,0')
  const h=battle();h.tick(h.deadline+1);assert.equal(h.p[1].at,'0,2')
})
test('physical contest is optional and replaceable, host judges only physical contests',()=>{
  assert.throws(()=>battle('physical'))
  const g=battle('physical',{physical:true})
  g.act(g.p[1].id,{op:'switch',duel:g.duel.id})
  assert.equal(g.duel.type,'rps')
  assert.throws(()=>g.admin({op:'judge',id:1,duel:g.duel.id}))
  const h=battle('physical',{physical:true})
  h.admin({op:'judge',id:2,duel:h.duel.id});assert.equal(h.p[0].at,'5,0')
})
test('Charades reveals bilingual words only to the host and lets either team win by guessing',()=>{
  const g=playing(4,{},[['charades','apple || alma']]),[a,b,allyA,allyB]=g.p
  assert.equal(g.cfg.teams,2)
  a.at='0,1';b.at='0,2'
  move(g,a,b.at,'charades')
  const duel=g.duel.id
  assert.equal(g.duel.type,'charades')
  assert.equal(g.duel.deadline-Date.now()<=60000,true)
  const host=g.view(null,true)
  assert.equal(host.duel.activityWord,'apple')
  assert.equal(host.duel.activityWordHU,'alma')
  for(const id of [a.id,b.id,allyA.id,allyB.id]){
    const snapshot=g.view(id)
    assert.ok(snapshot.duel)
    assert.equal(snapshot.duel.activityWord,undefined)
    assert.equal(snapshot.duel.activityWordHU,undefined)
  }
  assert.equal(g.view().duel.activityWord,undefined)
  assert.throws(()=>g.act(a.id,{op:'answer',duel,value:'apple'}),/phone teammate/)
  g.act(allyA.id,{op:'answer',duel,value:'pear'})
  assert.equal(g.view(allyA.id).duel.activityGuess,'pear')
  assert.equal(g.view(allyB.id).duel.activityGuess,undefined)
  g.act(allyA.id,{op:'answer',duel,value:'ALMA'})
  assert.equal(g.outcome.winner,a.id)
  assert.equal(g.outcome.reason,'guessed')
  assert.equal(JSON.stringify(g.view(null,true)).includes('apple'),false)
  assert.equal(JSON.stringify(g.view(null,true)).includes('alma'),false)
})
test('Charades requires phone teammates and timeout leaves both contestants in place',()=>{
  const g=playing(4,{},[['charades','apple || alma']])
  for(const p of g.p.slice(2))g.admin({op:'takeover',id:p.id})
  assert.equal(g.actsFor(g.p[0],g.p[1]).includes('charades'),false)
  for(const p of g.p.slice(2))g.admin({op:'takeover',id:p.id})
  g.p[0].at='0,1';g.p[1].at='0,2'
  move(g,g.p[0],g.p[1].at,'charades')
  const positions=[g.p[0].at,g.p[1].at],deadline=g.duel.deadline
  g.tick(deadline+1)
  assert.equal(g.outcome.winner,null)
  assert.deepEqual([g.p[0].at,g.p[1].at],positions)
})
test('pause blocks input and clocks, lobby resets the match, question bank validation',()=>{
  const g=playing(),turn=g.turn
  g.admin({op:'pause'});assert.equal(g.tick(g.deadline+100),false)
  assert.throws(()=>g.act(1,{op:'pass',turn}))
  g.admin({op:'pause'});g.tick(g.deadline+10);assert.notEqual(g.turn,turn)
  g.lobby();assert.throws(()=>g.admin({op:'bank',bank:[['history','year?','not numeric']]}))
  g.admin({op:'bank',bank:[['estimate','Distance?',13]]})
  assert.deepEqual(g.bank,[['estimate','Distance?',13]]);assert(!g.view(1).bank)
})
test('multiple choice shuffles options, validates guesses and sends ties to RPS',()=>{
  const g=battle('quiz')
  assert.equal(g.view(1).duel.options.length,4)
  assert.equal(g.view(1).duel.answer,undefined)
  const answer=g.duel.answer
  assert.throws(()=>vote(g,0,4))
  vote(g,0,answer);vote(g,1,(answer+1)%4)
  assert.equal(g.p[0].at,'0,2')
  const h=battle('quiz')
  const correct=h.duel.answer
  vote(h,1,correct);vote(h,0,correct);assert.equal(h.duel.type,'rps');assert.equal(h.outcome,null)
})
test('all seats get exactly one turn per round and the opener rotates with three teams',()=>{
  const g=new Game()
  for(let i=0;i<3;i++)g.add('P'+i,i,'phone',i)
  g.start();const order=g.order.slice()
  for(let i=0;i<3;i++){
    assert.equal(g.active,order[i])
    for(let k=0;k<3;k++)g.admin({op:'skip'})
  }
  assert.equal(g.round,4);assert.deepEqual(g.order,order)
})
test('takeover remains playable with physical contests and no opponents in range',()=>{
  const g=playing(2,{physical:true})
  g.admin({op:'takeover',id:1})
  g.nextBot=0;assert.equal(g.tick(),true);assert.equal(g.active,1)
  g.admin({op:'lobby'});assert.equal(g.who(1).auto,false)
  assert.throws(()=>g.add('Same avatar',1))
})
