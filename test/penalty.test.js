const {test}=require('node:test'),assert=require('node:assert/strict')
const Game=require('../game'),CSV=require('../public/csv'),{AIM}=require('../penalty/penalty')
function duel(kinds=['phone','phone']){
  const g=new Game();g.admin({op:'config',cfg:{teams:2,open:true}})
  g.add('A',0,kinds[0],0);g.add('B',1,kinds[1],1);g.add('Spectator',2,'phone',1)
  g.start();g.order=[0,1];g.begin(0)
  g.p[0].at='0,0';g.p[1].at='1,0';g.p[2].at='-2,0'
  g.contest(g.p[0],g.p[1],'1,0')
  if(kinds[1]!=='bot')g.act(2,{op:'choose',type:'penalty',duel:g.duel.id})
  return g
}
// Moves the shootout's clock back instead of waiting.
function until(g,...phases){
  for(let i=0;i<20&&g.duel?.penalty&&!phases.includes(g.duel.penalty.phase);i++){g.duel.penalty.shift(-AIM);g.tick()}
}
const send=(g,id,value)=>g.act(id,{op:'answer',duel:g.duel.id,value})
function kick(g,goal){
  until(g,'aim')
  const k=g.duel.penalty.kicker
  send(g,1+k,{op:'shoot',x:2.8,y:.5,power:.5,curl:0});send(g,2-k,{op:'dive',x:goal?-2.5:2.6,y:.5})
  until(g,'result');assert.equal(g.duel.penalty.result,goal?'goal':'save')
  const p=g.duel.penalty;p.shift(-AIM);g.tick()
}
test('three kicks each decide the duel, and the loser goes home',()=>{
  const g=duel(),id=g.duel.id
  for(const goal of [true,false,true,true])kick(g,goal)
  assert.equal(g.duel.id,id,'one duel from the first kick to the last')
  kick(g,true) // 3–1 with one kick left: it can no longer be caught.
  assert.equal(g.duel,null);assert.equal(g.outcome.winner,1);assert.equal(g.outcome.reason,'penalties')
  assert.equal(g.outcome.text,'Won the shootout 3–1.')
  assert.deepEqual(g.outcome.shootout.marks,[[true,true,true],[false,true]])
  assert.equal(g.p[0].at,'1,0')
})
test('a draw after three kicks each goes to rock, paper, scissors',()=>{
  const g=duel(),entry=g.contested
  for(let i=0;i<6;i++){assert.equal(g.duel.type,'penalty');kick(g,i%4<2)}
  assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'draw');assert.equal(g.outcome,null);assert.equal(g.contested,entry)
})
test('choices stay secret until both are in, and only the two players may choose once',()=>{
  const g=duel();until(g,'aim')
  assert.throws(()=>send(g,3,{op:'dive',x:0,y:1}));assert.throws(()=>send(g,2,{op:'shoot',x:0,y:1,power:1,curl:0}))
  for(const bad of [null,5,'x',{},{op:'shoot',x:'1',y:1,power:1,curl:0}])assert.throws(()=>send(g,1,bad))
  send(g,1,{op:'shoot',x:2.1234,y:.5,power:.5,curl:0});assert.throws(()=>send(g,1,{op:'shoot',x:0,y:1,power:1,curl:0}))
  for(const v of [g.view(2),g.view(3),g.view(),g.view(null,true)]){
    assert.doesNotMatch(JSON.stringify(v),/2\.1234/);assert.deepEqual(v.duels[0].locked,[1])
  }
  send(g,2,{op:'dive',x:-2,y:1});assert.match(JSON.stringify(g.view()),/2\.1234/)
})
test('pausing stops the shootout clock',()=>{
  const g=duel();until(g,'aim')
  g.admin({op:'pause'});assert.throws(()=>send(g,1,{op:'dive',x:0,y:1}))
  const left=g.view().duel.shootout.left
  g.freeze-=60000;g.duel.penalty.at-=60000;g.duel.deadline-=60000
  assert(Math.abs(g.view().duel.shootout.left-left)<50)
  g.admin({op:'pause'});g.tick();assert.equal(g.duel.penalty.phase,'aim')
  assert(Math.abs(g.view().duel.ms-left)<100)
})
test('nobody plays: both stay put; one plays: the other loses',()=>{
  const g=duel();for(let i=0;i<30&&g.duel;i++){g.duel.penalty.shift(-AIM);g.tick()}
  assert.equal(g.outcome.winner,null);assert.equal(g.outcome.reason,'time')
  const h=duel()
  for(let i=0;i<60&&h.duel?.penalty;i++){
    until(h,'aim');const p=h.duel?.penalty;if(!p)break
    if(p.kicker===0)send(h,1,{op:'shoot',x:2.5,y:.5,power:.5,curl:0})
    p.shift(-AIM);h.tick();until(h,'set','done')
  }
  assert.equal(h.outcome.winner,1)
})
test('bots stand in for bots and absent players, and two bots pick something quicker',()=>{
  const g=duel();g.p[1].auto=true;until(g,'aim')
  g.duel.penalty.shift(-5000);g.tick();assert.deepEqual(g.duel.penalty.chosen,[false,true])
  for(let i=0;i<20;i++){const b=duel(['bot','bot']);b.tick();assert.notEqual(b.duel?.type,'penalty')}
})
test('it needs no bank, can be switched off, and rejects imported questions',()=>{
  const g=new Game();g.admin({op:'bank',bank:[],enabled:['penalty']});assert.deepEqual(g.available(),['penalty'])
  g.admin({op:'config',cfg:{penalty:false}});assert.deepEqual(g.available(),[])
  assert.throws(()=>g.admin({op:'bank',bank:[['penalty','Question?',1]]}))
  assert.throws(()=>CSV.parse('Type,Question,Answer\npenalty,Question?,1'),/no question bank/)
})
