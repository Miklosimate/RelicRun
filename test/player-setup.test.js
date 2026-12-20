const {test}=require('node:test'),assert=require('node:assert/strict')
const H=require('../public/hex'),Game=require('../game'),Art=require('../public/art')
test('player-count plans match requested groups and keep all 2–30 player setups within bounds',()=>{
  assert.deepEqual(H.playerPlan(4).sizes,[2,2]);assert.equal(H.playerPlan(4).count,3)
  assert.deepEqual(H.playerPlan(9).sizes,[3,3,3]);assert.equal(H.playerPlan(9).count,5)
  assert.deepEqual(H.playerPlan(30).sizes,[5,5,5,5,5,5]);assert.equal(H.playerPlan(30).count,7)
  for(let n=2;n<=30;n++){
    const p=H.playerPlan(n)
    assert.equal(p.sizes.reduce((a,b)=>a+b),n)
    assert(Math.max(...p.sizes)-Math.min(...p.sizes)<=1)
    assert(p.count<=7);assert.equal(p.count,Math.ceil(Math.max(...p.sizes)*1.4))
    assert(H.cells(p.radius).length>=5*n)
  }
  for(const n of [0,1,31,4.2,NaN])assert.throws(()=>H.playerPlan(n))
})
test('30 distinct characters join, seat 31 is refused, generation makes six equal teams and seven rendered gems',()=>{
  const g=new Game()
  g.admin({op:'config',cfg:{open:true}})
  for(let i=0;i<30;i++)g.add('P'+i,i)
  assert.equal(new Set(g.p.map(p=>p.avatar)).size,30)
  assert.throws(()=>g.add('Extra',0),/30 seats/)
  g.admin({op:'generate'})
  assert.deepEqual(Array.from({length:6},(_,t)=>g.p.filter(p=>p.team===t).length),[5,5,5,5,5,5])
  assert.equal(g.cfg.radius,7);assert.equal(g.map.sites.length,7)
  assert.equal(new Set(g.map.sites).size,7)
  assert(g.graph.connected())
  assert(!Art.board(g.view()).includes('undefined'))
  for(let i=0;i<30;i++)assert(!Art.face(i).includes('undefined'))
  g.start();assert.throws(()=>g.admin({op:'generate'}),/lobby/)
})
test('generation rebalances even with the same team count and preserves duel settings and vault objective',()=>{
  const g=new Game();g.admin({op:'config',cfg:{teams:2,open:true,goal:'vault',quiz:false}})
  for(let i=0;i<4;i++)g.add('P'+i,i,'phone',0)
  g.admin({op:'generate'})
  assert.deepEqual(g.p.map(p=>p.team),[0,1,0,1])
  assert.equal(g.map.sites.length,0);assert(g.map.vault);assert.equal(g.cfg.quiz,false)
  g.start()
})
test('free-for-all expands a too-small rim for 30 unique home positions',()=>{
  const g=new Game();g.admin({op:'config',cfg:{teams:0,radius:4,open:true}})
  for(let i=0;i<30;i++)g.add('P'+i,i)
  assert.equal(g.cfg.radius,5);assert.equal(new Set(g.map.bases).size,30)
  g.start();assert(!Art.board(g.view()).includes('undefined'))
})
test('generation applies current wallless and other settings atomically, while sizing from joined players',()=>{
  const g=new Game()
  for(let i=0;i<4;i++)g.add('P'+i,i)
  assert(g.map.walls.length)
  g.admin({op:'generate',cfg:{open:true,goal:'vault',seconds:60,portals:2,bows:false,boosts:false,requirePhotos:true,radius:7,count:7,teams:6}})
  assert.equal(g.cfg.radius,3);assert.equal(g.graph.all.length,37)
  assert.equal(g.cfg.teams,2);assert.equal(g.cfg.count,3)
  assert.deepEqual(g.map.walls,[]);assert.equal(g.cfg.goal,'vault');assert.equal(g.cfg.seconds,60)
  assert.equal(g.map.portals.length,2);assert.deepEqual(g.map.items,{})
  assert(g.cfg.requirePhotos)
  const before=JSON.stringify(g.view(null,true))
  assert.throws(()=>g.admin({op:'generate',cfg:{open:'yes',seconds:17}}),/settings/)
  assert.equal(JSON.stringify(g.view(null,true)),before)
  g.admin({op:'generate',cfg:{open:false,goal:'hunt'}})
  assert(g.map.walls.length);assert.equal(g.map.sites.length,3);assert.equal(g.cfg.radius,3)
})
test('player count selects progressively larger full hexagons in both board modes',()=>{
  const expected=[[4,37],[9,61],[15,91],[20,127],[30,169]]
  for(const [players,tiles] of expected){
    const g=new Game();g.admin({op:'config',cfg:{open:true}})
    for(let i=0;i<players;i++)g.add('P'+i,i)
    for(const open of [false,true]){
      g.admin({op:'generate',cfg:{open,portals:6}})
      assert.equal(g.graph.all.length,tiles);assert.equal(g.map.walls.length===0,open)
      assert(g.graph.connected());assert.equal(g.map.sites.length,g.cfg.count)
      assert.equal(new Set(g.map.sites).size,g.cfg.count)
      assert(!g.map.portals.flat().some(p=>g.map.sites.includes(p)))
    }
  }
})
test('small boards still place seven distinct gems alongside six portal pairs',()=>{
  const M=require('../map')
  for(let seed=0;seed<12;seed++){
    const m=M.build({radius:3,count:7,teams:2,seed,goal:'hunt',portals:6,open:true,bows:true,boosts:true},[2,2])
    assert.equal(m.sites.length,7);assert.equal(new Set(m.sites).size,7)
    assert(!m.portals.flat().some(p=>m.sites.includes(p)))
  }
})
