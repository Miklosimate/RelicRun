const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const Game=require('../game'),{service}=require('../server')
const rows=(name,n,type='estimate')=>Array.from({length:n},(_,i)=>[type,name+i,i])
const library=(...banks)=>banks.map(b=>({name:b.id,enabled:true,...b}))
function seat(g,banks){
  if(banks)g.admin({op:'bank',banks})
  g.add('A',0,'phone',0);g.add('B',1,'phone',1)
  return g
}
const ask=(g,type)=>{g.challenge(...g.p,type);return g.duel.prompt}
const many=(g,type,n)=>Array.from({length:n},()=>ask(g,type))
test('going through a bank carries over to new games and bank saves, then starts over without a direct repeat',()=>{
  const banks=library({id:'own',category:true,bank:rows('q',12)}),g=seat(new Game(),banks)
  for(let round=0;round<20;round++){
    const seen=many(g,'bank/own',5);g.lobby()
    seen.push(...many(g,'bank/own',4));g.admin({op:'bank',banks:JSON.parse(JSON.stringify(g.banks))})
    assert.equal(g.view(null,true).askedCounts.own,9);assert.equal(g.view(1).askedCounts,undefined)
    seen.push(...many(g,'bank/own',3));assert.equal(new Set(seen).size,12)
    const next=ask(g,'bank/own');assert.notEqual(next,seen[11])
    g.restoreAsked([])
  }
})
test('a new question joins the current round and removed ones leave the list',()=>{
  const g=seat(new Game(),library({id:'own',category:true,bank:rows('q',4)}));many(g,'bank/own',4)
  g.lobby();g.admin({op:'bank',banks:library({id:'own',category:true,bank:[...rows('q',2),['estimate','new',1]]})})
  assert.equal(g.asked.size,2);assert.equal(ask(g,'bank/own'),'new')
})
test('true random gives equal chances, allows repeats and notes nothing',()=>{
  const g=seat(new Game(),library({id:'own',category:true,order:'random',bank:rows('q',10)})),count={}
  for(const q of many(g,'bank/own',5000))count[q]=(count[q]||0)+1
  assert.equal(Object.keys(count).length,10)
  // Expected 500 each with a standard deviation of 21.
  for(const n of Object.values(count))assert(Math.abs(n-500)<150,JSON.stringify(count))
  assert.equal(g.asked.size,0);assert.equal(g.banks[0].order,'random')
  assert.throws(()=>g.admin({op:'bank',banks:library({id:'x',order:'other',bank:rows('q',1)})}),/order/)
})
test('mixed banks keep their own order and share',()=>{
  const g=seat(new Game(),library({id:'cycle',bank:rows('c',20)},{id:'random',order:'random',bank:rows('r',20)}))
  let run=[],random=0
  for(const q of many(g,'estimate',2000)){
    if(q[0]==='r'){random++;continue}
    run.push(q);if(run.length===20){assert.equal(new Set(run).size,20);run=[]}
  }
  assert(Math.abs(random-1000)<200)
})
test('the server remembers asked questions after a restart and survives a damaged list',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'relic-asked-')),file=path.join(dir,'saved-banks.json'),asked=path.join(dir,'asked-questions.json')
  const error=console.error
  try{
    fs.writeFileSync(file,JSON.stringify({banks:library({id:'own',category:true,bank:rows('q',10)})}))
    const open=()=>{const room=service(4173,[],file);seat(room.game);return room}
    // The question's own countdown runs out, which the server broadcasts like any other move.
    const expire=room=>{room.game.duel.deadline=1;room.game.refreshDeadline();room.timer()}
    const first=open();first.game.admin({op:'config',cfg:{teams:2}});first.game.start();const seen=many(first.game,'bank/own',6);expire(first)
    assert.equal(JSON.parse(fs.readFileSync(asked,'utf8')).length,6)
    seen.push(...many(open().game,'bank/own',4));assert.equal(new Set(seen).size,10)
    fs.writeFileSync(asked,'{broken');let warned=0;console.error=()=>warned++
    assert.equal(open().game.asked.size,0);assert.equal(warned,1)
  }finally{console.error=error;fs.rmSync(dir,{recursive:true,force:true})}
})
