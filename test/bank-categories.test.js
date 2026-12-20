const {test}=require('node:test'),assert=require('node:assert/strict')
const Game=require('../game'),CSV=require('../public/csv'),XLSX=require('../public/xlsx.full.min'),Art=require('../public/art')
const mixed=[['quiz','Group choice?',['Yes','No','Maybe','Never'],{prompt:'Csoportos választás?',answer:['Igen','Nem','Talán','Soha']}],['estimate','Group guess?',42,{prompt:'Csoportos becslés?'}]]
function room(bank=mixed){
  const g=new Game();g.admin({op:'config',cfg:{teams:2,open:true}})
  const workbook=XLSX.write(CSV.toWorkbook(bank,XLSX),{type:'buffer',bookType:'xlsx'})
  g.admin({op:'bank',enabled:[],banks:[{id:'group',name:'Our group',category:true,enabled:true,bank:CSV.workbook(workbook,XLSX).bank},{id:'other',name:'Unrelated',enabled:true,bank:[['quiz','Outside question',['A','B','C','D']]]}]})
  g.add('A',0,'phone',0);g.add('B',1,'phone',1);g.start();g.order=[0,1];g.begin(0)
  g.p[0].at='0,0';g.p[1].at='1,0'
  return g
}
test('XLSX bank is one defender choice and cycles across its formats without leaking other questions',()=>{
  const g=room();assert.deepEqual(g.available(),['bank/group'])
  g.act(1,{op:'move',to:'1,0',target:2,turn:g.turn})
  assert.deepEqual(g.view(2).duel.categories,['bank/group'])
  assert.equal(g.view(1).duel.categories,undefined)
  assert.equal(g.view().categoryNames['bank/group'],'Our group')
  assert(!JSON.stringify(g.view()).includes('Outside question'))
  assert.throws(()=>g.act(2,{op:'choose',duel:g.duel.id,type:'quiz'}))
  g.act(2,{op:'choose',duel:g.duel.id,type:'bank/group'})
  const first=g.duel.prompt,types=new Set([g.duel.type])
  g.challenge(...g.p,'bank/group');types.add(g.duel.type)
  assert.notEqual(g.duel.prompt,first);assert.deepEqual([...types].sort(),['estimate','quiz'])
  for(let i=0;i<8;i++){
    const d=g.view(1).duel
    assert.equal(d.category,'bank/group');assert(d.prompt.startsWith('Group'));assert(d.promptHU)
    assert(!('answer' in d));assert.equal(d.locked.length,0)
    if(d.type==='quiz')assert.deepEqual(d.optionsHU,d.options.map(v=>({Yes:'Igen',No:'Nem',Maybe:'Talán',Never:'Soha'})[v]))
    g.challenge(...g.p,'bank/group')
  }
})
test('bank ties switch to RPS while unequal closest guesses keep their scoring',()=>{
  const g=room()
  do{g.challenge(...g.p,'bank/group')}while(g.duel.type!=='quiz')
  const id=g.duel.id,wrong=(g.duel.answer+1)%4
  g.act(1,{op:'answer',duel:id,value:wrong});g.act(2,{op:'answer',duel:id,value:wrong})
  assert.equal(g.duel.category,undefined);assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'bothWrong')
  do{g.challenge(...g.p,'bank/group')}while(g.duel.type!=='estimate')
  const next=g.duel.id
  g.act(1,{op:'answer',duel:next,value:30});g.act(2,{op:'answer',duel:next,value:40})
  assert.equal(g.outcome.winner,2);assert.equal(g.outcome.reason,'closer');assert.equal(g.outcome.category,'bank/group')
})
test('category switches persist through serialization, exclude pooled games and prevent cross-bank fallback',()=>{
  const g=room([mixed[0]])
  assert(!g.bank.some(q=>q[1]==='Group choice?'))
  g.challenge(...g.p,'bank/group');const id=g.duel.id,wrong=(g.duel.answer+1)%4
  g.act(1,{op:'answer',duel:id,value:wrong});g.act(2,{op:'answer',duel:id,value:wrong})
  assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'bothWrong')
  g.lobby();const banks=JSON.parse(JSON.stringify(g.banks));banks[0].enabled=false
  g.admin({op:'bank',banks});assert.deepEqual(g.available(),[])
  assert.throws(()=>g.challenge(...g.p,'bank/group'))
  banks[0].enabled=true;g.admin({op:'bank',banks});assert(g.banks[0].category)
})
test('physical questions respect human eligibility and switching stays within the bank',()=>{
  const g=room([['physical','Mime'],['estimate','Group guess?',42]])
  do{g.challenge(...g.p,'bank/group')}while(g.duel.type!=='physical')
  g.act(1,{op:'switch',duel:g.duel.id})
  assert.equal(g.duel.category,'bank/group');assert.equal(g.duel.type,'estimate')
  g.p[1].auto=true
  for(let i=0;i<5;i++){g.challenge(...g.p,'bank/group');assert.equal(g.duel.type,'estimate')}
  g.lobby();g.admin({op:'bank',banks:[{id:'physical',name:'Physical',category:true,enabled:true,bank:[['physical','Mime']]}],enabled:[]})
  g.p[1].auto=true
  assert.deepEqual(g.actsFor(...g.p),[])
  g.start();g.order=[0,1];g.begin(0);g.p[0].at='0,0';g.p[1].at='1,0'
  assert(!g.actions(g.p[0]).find(m=>m.to==='1,0').target)
  assert(!Art.exits(g.view(),1).some(m=>m.to==='1,0'&&m.kind==='duel'))
})
