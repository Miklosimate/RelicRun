// After a question every screen shows the correct answer for at least five seconds.
const fs=require('node:fs'),vm=require('node:vm')
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Game=require('../game')
const html=fs.readFileSync(__dirname+'/../RelicRun.html','utf8')
function room(cfg={},n=6,teams=3,kind){
  const g=new Game()
  for(let i=0;i<n;i++)g.add('P'+(i+1),i,i<2?undefined:kind)
  g.admin({op:'config',cfg:{teams,open:true,seconds:60,...cfg}})
  g.p.forEach((p,i)=>p.team=i%teams);g.layout()
  g.start();g.order=[...Array(teams).keys()];g.begin(0)
  return g
}
function duel(g,type='quiz',a=1,b=2){
  g.who(a).at='0,0';g.who(b).at='0,1'
  g.act(a,{...g.actions(g.who(a)).find(m=>m.target===b),turn:g.turn})
  g.act(b,{op:'choose',type,duel:g.duel.id})
  return g.duel
}
const answer=(g,id,value,d=g.duel)=>g.act(id,{op:'answer',duel:d.id,value})
const tip=(g,id,value)=>g.act(id,{op:'tip',duel:g.duel.id,value})
const near=(ms,want)=>assert(Math.abs(ms-want)<400,ms+' is not about '+want)
function screen(){
  const nodes={'#root':{},'#sky':{},'#overlay':{},'#canvas':{},'#pending':{},'#toast':{}},timers=[]
  const document={addEventListener(){},querySelector:q=>nodes[q],querySelectorAll:()=>[]}
  const context=vm.createContext({atob,location:{protocol:'file:'},window:{},setInterval(){},setTimeout:(fn,ms)=>timers.push([fn,ms]),clearTimeout(){},document,console})
  for(const tag of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(tag[1],context)
  return {timers,show(packet,phone=true){
    context.packet=JSON.parse(JSON.stringify(packet))
    vm.runInContext(`s=null;phone=${phone};projectorOnly=${!phone};receive(packet)`,context)
    return nodes['#root'].innerHTML
  },run:x=>vm.runInContext(x,context),main:()=>nodes['#root'].innerHTML}
}
test('fighters, teammates, other teams and the projector all get the answer for five seconds or more',()=>{
  const g=room({crowd:false}),d=duel(g),right=d.options[d.answer]
  for(const id of [null,1,3])assert.deepEqual(g.view(id).reveals,[])
  answer(g,2,d.answer);answer(g,1,(d.answer+1)%4)
  for(const id of [null,1,2,3,4,5,6]){
    const [r]=g.view(id).reveals
    assert.equal(r.correct,right);assert.equal(r.winner,2);assert(r.ms>=5000)
    assert(!('given' in r)&&!('votes' in r))
  }
  const b=screen()
  for(const id of [1,3,4]){
    const page=b.show(g.view(id))
    assert.match(page,/class="review reveal".*Correct answer/s);assert.doesNotMatch(page,/data-do="dismiss|data-do="dir:/)
    assert.equal(/Your answer/.test(page),id===1)
  }
  assert.match(b.show(g.view(),false),/showdown.*Correct answer.*P2 wins!/s)
  // The page closes the answer by itself, without another packet.
  const [close,ms]=b.timers.filter(t=>t[1]>3000).at(-1);assert(ms>=5000)
  b.run('s.reveals[0].until=0;spotlightUntil=0');close();assert.match(b.main(),/class="board"/)
})
test('a tie and a stolen question show the answer before the next step, with full time afterwards',()=>{
  const g=room(),d=duel(g),wrong=(d.answer+1)%4,b=screen()
  answer(g,1,wrong);answer(g,2,wrong)
  for(const id of [3,4,5,6])if(g.duel.type==='quiz'&&g.role(g.duel,g.who(id))==='crowd')tip(g,id,wrong)
  assert.equal(g.duel.type,'rps');near(g.duel.deadline-Date.now(),31000)
  let page=b.show(g.view(1))
  assert.match(page,/Both answers were wrong/);assert.doesNotMatch(page,/data-do="hand:/)
  page=b.show(g.view(),false);assert.match(page,/Correct answer/);assert.equal(page.match(/<main class="showdown"/g).length,1)
  g.reveals=[];assert.match(b.show(g.view(1)),/data-do="hand:/)
  const h=room(),q=duel(h);answer(h,1,(q.answer+1)%4);answer(h,2,(q.answer+1)%4);tip(h,3,q.answer);if(h.duel.type==='quiz')tip(h,6,q.answer)
  assert.equal(h.duel.type,'verdict');near(h.duel.deadline-Date.now(),26000)
  assert.doesNotMatch(b.show(h.view(3)),/data-do="pick:/)
  h.reveals=[];assert.match(b.show(h.view(3)),/data-do="pick:/)
})
test('bots and the turn clock wait for the answer, and a pause does not use it up',()=>{
  const g=room({crowd:false},4,2,'bot'),d=duel(g)
  answer(g,1,(d.answer+1)%4);answer(g,2,d.answer)
  near(g.turnDeadline-Date.now(),g.view().reveals[0].ms+(g.active===0?g.turnDeadline-g.reveals[0].until:60000))
  const spots=()=>g.p.map(p=>p.at+p.done).join(),before=spots()
  assert.equal(g.tick(),false);assert.equal(spots(),before)
  g.admin({op:'pause'});g.freeze-=20000;near(g.view().reveals[0].ms,26000)
  g.admin({op:'pause'});assert(g.view().reveals[0].ms>=5000)
  g.reveals[0].until=Date.now()-1
  assert.equal(g.tick(),true);assert.deepEqual(g.view().reveals,[])
  g.lobby();assert.deepEqual(g.reveals,[])
})
test('a player in another duel keeps the controls, and the projector shows both',()=>{
  const g=room({crowd:false}),first=duel(g)
  g.p[3].at='1,0';g.p[4].at='1,1'
  g.active=0;g.p[3].team=0;g.p[3].done=false;g.p[4].team=2
  g.act(4,{...g.actions(g.p[3]).find(m=>m.target===5),turn:g.turn})
  const other=g.duels.find(d=>d.a===4);g.act(5,{op:'choose',type:'quiz',duel:other.id})
  answer(g,1,(first.answer+1)%4,first);answer(g,2,first.answer,first)
  const b=screen(),page=b.show(g.view(4))
  assert.match(page,/data-do="hand:0".*class="review reveal"/s)
  const board=b.show(g.view(),false)
  assert.equal(board.match(/<main class="showdown"/g).length,2);assert.match(board,/Correct answer.*showOptions/s)
})
test('games without an answer show none',()=>{
  const g=room(),first=duel(g,'ttt').next;for(const square of [0,3,1,4,2])answer(g,g.duel.next,square)
  assert.equal(g.outcome.winner,first);assert.deepEqual(g.view().reveals,[])
  const h=room();duel(h);h.admin({op:'skip'});assert.deepEqual(h.view().reveals,[])
})
