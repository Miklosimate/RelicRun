const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const Game=require('../game'),H=require('../public/hex'),M=require('../map')
const Art=require('../public/art'),CSV=require('../public/csv')
function two(extra={}){
  const g=new Game()
  g.admin({op:'config',cfg:{teams:2,radius:4,open:true,bows:false,chariots:false,boosts:false,...extra}})
  g.add('West',0);g.add('East',1)
  g.start();g.order=[0,1];g.begin(0)
  return g
}
function collide(g){
  const [a,b]=g.p
  a.at='0,0';b.at='0,1'
  const move={...g.actions(a).find(m=>m.target===b.id),turn:g.turn}
  assert.throws(()=>g.act(a.id,{...move,type:'math'}),/defender/)
  g.act(a.id,move)
  assert.equal(g.duel.type,'choose')
  return g.duel.id
}
test('only defender chooses, private text answers compare after normalization',()=>{
  const g=two()
  g.bank=[['text','Name it','Árvíz Tükör']]
  const id=collide(g)
  const choice={op:'choose',duel:id,type:'text'}
  assert(!g.view(1).duel.categories);assert(!g.view().duel.categories)
  assert(g.view(2).duel.categories.includes('text'))
  assert.throws(()=>g.act(1,choice),/defender/)
  assert.throws(()=>g.act(2,{duel:id,op:'answer',value:1}),/defender/)
  g.act(2,choice)
  assert.throws(()=>g.act(2,choice))
  const duel=g.duel.id
  g.act(1,{op:'answer',value:'  ÁRVÍZ    tükör ',duel})
  for(const s of [g.view(2),g.view(1),g.view(),g.view(null,true)]){
    assert(!JSON.stringify(s).toLowerCase().includes('árvíz'))
    assert.deepEqual(s.duel.locked,[1])
  }
  g.act(2,{op:'answer',value:'Other',duel})
  assert.equal(g.p[1].at,g.map.bases[1]);assert.equal(g.p[0].at,'0,1')
})
test('choice clock falls back to a question and invalidates the previous duel ID',()=>{
  const g=two({seconds:0}),id=collide(g)
  assert(g.deadline-Date.now()>14000)
  g.tick(g.deadline)
  assert.equal(g.duel.type,'math')
  assert.throws(()=>g.act(2,{op:'choose',duel:id,type:'math'}))
})
test('challenge deck draws every prompt once per category before refilling',()=>{
  const g=two()
  assert.equal(g.bank.length,88)
  for(const category of ['text','quiz','estimate','history']){
    const count=g.bank.filter(q=>q[0]===category).length,seen=new Set()
    for(let i=0;i<count;i++){g.challenge(...g.p,category);seen.add(g.duel.prompt)}
    assert.equal(seen.size,count)
    g.challenge(...g.p,category);assert(seen.has(g.duel.prompt))
  }
})
test('open board works for both objectives, allows a saved drawing and restores a maze',()=>{
  const g=new Game(),config=(cfg,walls)=>g.admin({op:'config',cfg,walls})
  for(const goal of ['hunt','vault']){
    config({open:true,goal});assert.equal(g.map.walls.length,0)
    config({open:false});assert(g.map.walls.length>0)
    config({},['0,0|1,0']);config({open:true});assert.deepEqual(g.map.walls,[])
    config({open:false});assert.deepEqual(g.map.walls,['0,0|1,0'])
    config({},[]);assert(g.cfg.open)
    config({open:false});assert(g.map.walls.length>0)
  }
  for(const portals of [-1,13,2.1,'3'])assert.throws(()=>config({portals}))
})
test('portal endpoints are distinct and never cover items, bases, vault or gems',()=>{
  const cfg={radius:4,count:6,bows:true,boosts:true}
  for(const goal of ['hunt','vault'])for(let portals=0;portals<=6;portals++){
    const m=M.build({...cfg,goal,portals,seed:30+portals},Array(15).fill(1))
    const ends=m.portals.flat()
    assert.equal(new Set(ends).size,2*portals)
    assert.equal(m.sites.length,goal==='hunt'?6:0)
    for(const t of [m.vault,...m.sites,...m.bases,...Object.keys(m.items)])assert(!ends.includes(t))
  }
})
function jump(g,p,to){
  const step=g.actions(p).find(m=>m.op==='move'&&m.to===to)
  assert(step)
  g.act(p.id,{...step,turn:g.turn})
}
// Hands are only offered when no other game is on.
function handsOnly(g){for(const t of H.contests)g.cfg[t]=t==='rps';g.banks=g.banks.map(b=>b.category?{...b,enabled:false}:b);return g}
function winDuel(g){
  handsOnly(g)
  const {id,a,b}=g.duel
  g.act(b,{op:'choose',type:'rps',duel:id})
  g.act(a,{op:'answer',value:0,duel:g.duel.id})
  g.act(b,{op:'answer',value:2,duel:g.duel.id})
}
test('landing in either direction warps once, using only the move, and walking away is ordinary',()=>{
  const g=two({portals:1}),[a,b]=g.p,[[x,y]]=g.map.portals
  const side=t=>g.graph.adj.get(t).find(v=>!g.map.bases.includes(v))
  a.at=side(x);a.boost='x2'
  assert.equal(g.graph.bfs(a.at)[y],1)
  assert.equal(g.graph.toGoal(y)[a.at],1)
  assert(!g.actions(a).some(m=>m.op==='portal'))
  assert.throws(()=>g.act(a.id,{op:'portal',to:y,turn:g.turn}))
  jump(g,a,x);assert.equal(a.at,y);assert.equal(a.boost,'');assert.equal(g.active,b.team)
  assert.deepEqual(a.warp,{entry:x,exit:y,from:side(x)})
  assert.match(Art.board(g.view(),{previous:{[a.id]:side(x)}}),/attributeName="opacity"/)
  g.act(b.id,{op:'pass',turn:g.turn})
  jump(g,a,side(y));assert.equal(a.at,side(y));assert.equal(a.warp,null)
  g.act(b.id,{op:'pass',turn:g.turn});jump(g,a,y);assert.equal(a.at,x)
})
test('entrance and exit guards can defend, and victory brings the attacker through exactly once',()=>{
  for(const end of [0,1]){
    const g=two({portals:1,goal:'vault'}),[a,b]=g.p,[[x,y]]=g.map.portals
    a.at=g.graph.adj.get(x)[0];b.at=[x,y][end];b.bow=true;g.chest=null;g.carrier=b.id
    const action=g.actions(a).find(m=>m.to===x)
    assert.equal(action.target,b.id)
    assert(Art.exits(g.view(),a.id).some(m=>m.to===x&&m.kind==='duel'))
    assert.throws(()=>g.act(a.id,{op:'move',to:x,turn:g.turn}))
    jump(g,a,x)
    assert.equal(g.duel.b,b.id);assert.equal(g.duel.type,'choose')
    winDuel(g)
    assert.equal(a.at,y);assert.equal(b.at,g.map.bases[1])
    assert.equal(a.bow,true);assert.equal(g.carrier,a.id)
  }
})
test('a rival on each gate gets a defense, while the entire trip uses one turn',()=>{
  const g=two({portals:1})
  g.lobby();g.add('South',3,'phone',1);g.start();g.order=[0,1];g.begin(0)
  const [a,b,c]=g.p,[[x,y]]=g.map.portals
  a.at=g.graph.adj.get(x)[0];b.at=x;c.at=y
  const turn=g.turn
  jump(g,a,x);assert.equal(g.duel.b,b.id)
  g.act(b.id,{op:'choose',type:'math',duel:g.duel.id})
  const {id,answer}=g.duel
  g.act(a.id,{op:'answer',duel:id,value:answer})
  g.act(b.id,{op:'answer',duel:id,value:answer+1})
  assert.equal(g.view(a.id).result.correct,answer)
  assert.equal(g.view(b.id).result.own.error,1)
  assert.equal(g.view().duel.followup,true)
  assert.equal(g.view().outcome.winner,a.id)
  assert.equal(g.duel.b,c.id);assert.equal(g.turn,turn)
  winDuel(g);assert.equal(a.at,y);assert.equal(g.active,1)
})
test('only the final boost tile fires a gate and an arrow never follows it',()=>{
  const g=two(),[a,b]=g.p
  a.at='0,0';b.at='-2,1';a.bow=true;a.boost='x3'
  g.map.portals=[['1,0',b.at]]
  g.graph=M.graph(4,[],g.map.portals)
  assert(!g.actions(a).some(x=>x.op==='shoot'&&x.target===b.id))
  assert(g.actions(a).some(x=>x.to==='1,0'&&x.target===b.id))
  jump(g,a,'2,0')
  assert.equal(a.at,'2,0');assert.equal(g.duel,null)
})
test('walls block the entrance for walkers and archers even if a portal has a clear exit',()=>{
  const g=two(),[a,b]=g.p
  a.at='0,0';b.at='1,0';a.bow=true
  g.map.portals=[['-2,1',b.at]]
  g.graph=M.graph(4,[H.edge(a.at,b.at)],g.map.portals)
  assert(!g.actions(a).some(x=>x.target))
})
test('all portal pairs are traversable and visibly distinct without numeric labels',()=>{
  const m=M.build({radius:4,goal:'hunt',seed:42,portals:6,count:4},[5,5,5])
  const routes=M.graph(4,m.walls,m.portals)
  assert(routes.connected())
  for(const tile of routes.all)assert.equal(Object.keys(routes.bfs(tile)).length,routes.all.length)
  const icons=m.portals.map((_,i)=>Art.portal(i+1))
  assert.equal(new Set(icons.map(svg=>svg.match(/<polygon [^>]*fill="(#\w+)" fill-opacity/)[1])).size,6)
  assert(icons.every((icon,i)=>icon.includes(H.gates[i])&&!/<text|<image|<use/.test(icon)))
})
test('the host sets the number of bows, spread fairly and off every other object',()=>{
  const count=m=>Object.values(m.items).filter(t=>t==='bow').length
  for(const teams of [2,3,4,6])for(const goal of ['hunt','vault'])for(const bowCount of [1,2,5,6,12]){
    const cfg={radius:5,count:4,goal,seed:70+teams,portals:3,density:33,bows:true,bowCount,boosts:true,assist:true}
    const m=M.build(cfg,Array(teams).fill(3)),again=M.build(cfg,Array(teams).fill(3))
    assert.equal(count(m),bowCount);assert.deepEqual(m.items,again.items)
    const taken=new Set([...m.camps.flat(),...m.portals.flat(),...m.sites,...(goal==='vault'?[m.vault]:[])])
    assert(!Object.keys(m.items).some(x=>taken.has(x)))
    for(const t of ['x2','x3','dash'])assert(Object.values(m.items).includes(t))
    const spots=Object.keys(m.items).filter(x=>m.items[x]==='bow').map(H.xy)
    if(bowCount<=6)for(const [q,r] of spots)for(const [u,v] of spots)assert(q===u&&r===v||H.dist(H.key(q-u,r-v))>1,'Bows sit side by side')
    if(bowCount===1&&teams===2){
      const d=M.graph(5,m.walls,m.portals).bfs(Object.keys(m.items).find(x=>m.items[x]==='bow'))
      assert(Math.abs(d[m.bases[0]]-d[m.bases[1]])<=2)
    }
  }
  const g=two({bows:true});assert.equal(count(g.map),2)
  g.lobby();for(const bad of [-1,21,2.5,'3'])assert.throws(()=>g.admin({op:'config',cfg:{bowCount:bad}}))
  g.admin({op:'config',cfg:{bowCount:9}});assert.equal(count(g.map),9)
  g.admin({op:'config',cfg:{bowCount:0}});assert.equal(count(g.map),0);assert.equal(g.cfg.bows,false)
})
test('the host sets the number of speed tiles, mixed fairly and without displacing bows',()=>{
  const speeds=m=>Object.values(m.items).filter(t=>t!=='bow')
  for(const teams of [2,3,4,6])for(const goal of ['hunt','vault'])for(const boostCount of [1,3,10,18,30]){
    const cfg={radius:5,count:4,goal,seed:70+teams,portals:3,density:33,bows:true,bowCount:5,boosts:true,boostCount,assist:true}
    const m=M.build(cfg,Array(teams).fill(3)),list=speeds(m)
    assert.equal(list.length,boostCount);assert.deepEqual(m.items,M.build(cfg,Array(teams).fill(3)).items)
    assert.equal(Object.values(m.items).filter(t=>t==='bow').length,5)
    const taken=new Set([...m.camps.flat(),...m.portals.flat(),...m.sites,...(goal==='vault'?[m.vault]:[])])
    assert(!Object.keys(m.items).some(x=>taken.has(x)))
    const each=['x2','x3','dash'].map(t=>list.filter(x=>x===t).length)
    assert(Math.max(...each)-Math.min(...each)<=(teams===4?1:teams),'One speed crowds out the others')
  }
  // Automatic boards keep their layout, and a small board keeps the bows it was given.
  const g=two({boosts:true});assert.equal(speeds(g.map).length,6)
  g.lobby();for(const bad of [-1,41,2.5,'3'])assert.throws(()=>g.admin({op:'config',cfg:{boostCount:bad}}))
  g.admin({op:'config',cfg:{boostCount:25}});assert.equal(speeds(g.map).length,25)
  g.admin({op:'config',cfg:{radius:3,bows:true,bowCount:6,boostCount:40}});assert.equal(Object.values(g.map.items).filter(t=>t==='bow').length,6)
  g.admin({op:'config',cfg:{boostCount:0}});assert.equal(speeds(g.map).length,0);assert.equal(g.cfg.boosts,false)
})
test('a chariot of fire adds a step to every move until its owner is defeated',()=>{
  const g=two({portals:0}),[a,b]=g.p,far=()=>Math.max(...g.actions(a).filter(m=>m.op==='move').map(m=>m.i))
  const go=(p,to)=>{g.begin(g.order.indexOf(p.team));g.act(p.id,{...g.actions(p).find(m=>m.to===to&&m.op==='move'),turn:g.turn})}
  g.map.sites=[];g.map.items={'0,0':'chariot','1,0':'chariot','3,0':'x2'};a.at='-1,0';b.at='0,3'
  assert.equal(far(),1);go(a,'0,0')
  assert.equal(a.chariot,true);assert(!('0,0' in g.map.items));assert(Art.board(g.view()).includes('data-rider'))
  // It is not used up, a second one stays on its tile, and it adds to a speed tile.
  go(a,'1,0');assert.equal(g.map.items['1,0'],'chariot')
  g.begin(g.order.indexOf(a.team));assert.equal(far(),2)
  go(a,'3,0');assert.equal(a.boost,'x2');g.begin(g.order.indexOf(a.team));assert.equal(far(),3)
  go(a,'0,0');assert.equal(a.chariot,true);assert.equal(a.boost,'')
  // The loser leaves it behind and the winner moves in and takes it.
  b.at='0,1';g.begin(g.order.indexOf(b.team));g.act(b.id,{...g.actions(b).find(m=>m.target===a.id),turn:g.turn})
  g.finish(b.id,'judge',g.duel.id)
  assert.equal(a.chariot,false);assert.equal(a.at,a.start);assert.equal(b.at,'0,0');assert.equal(b.chariot,true);assert(!g.chariotDrops['0,0'])
  // An arrow leaves it on the tile for anyone.
  a.at='-1,0';a.bow=true;g.begin(g.order.indexOf(a.team));g.act(a.id,{...g.actions(a).find(m=>m.op==='shoot'),turn:g.turn})
  assert.equal(b.chariot,false);assert.equal(g.chariotDrops['0,0'],1);assert.match(Art.board(g.view()),/data-object="chariot"/)
  g.lobby();const count=()=>Object.values(g.map.items).filter(t=>t==='chariot').length
  for(const bad of [-1,21,2.5,'3'])assert.throws(()=>g.admin({op:'config',cfg:{chariotCount:bad}}))
  g.admin({op:'config',cfg:{chariots:true}});assert.equal(count(),2)
  g.admin({op:'config',cfg:{chariotCount:9,bows:true,bowCount:4,boostCount:20,boosts:true}});assert.equal(count(),9)
  assert.equal(Object.keys(g.map.items).length,33)
  g.admin({op:'config',cfg:{chariotCount:0}});assert.equal(count(),0);assert.equal(g.cfg.chariots,false)
})
test('portal colors stay clear of every team color and all twelve pairs differ',()=>{
  // Oklab distance. Matching or similar shades score below .12.
  const lab=hex=>{
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
    const l=Math.cbrt(.41222*r+.53633*g+.05145*b),m=Math.cbrt(.2119*r+.6807*g+.1074*b),s=Math.cbrt(.0883*r+.28172*g+.62998*b)
    return [.21045*l+.79362*m-.00407*s,1.978*l-2.42859*m+.45059*s,.0259*l+.78277*m-.80868*s]
  }
  const gap=(a,b)=>{const q=lab(b);return Math.hypot(...lab(a).map((v,i)=>v-q[i]))}
  for(const gate of Art.gateColors)H.teams.forEach((team,t)=>assert(gap(gate,Art.colors[t])>.12,gate+' is too close to '+team))
  const looks=H.gates.map((_,i)=>Art.portal(i+1).match(/<(polygon|path).*?>/g).join(''))
  assert.equal(H.gates.length,12);assert.equal(H.gatesHU.length,12)
  assert.equal(new Set(looks).size,12);assert.equal(new Set(H.gates).size,12)
})
test('the number of portals follows the board size unless the host sets it',()=>{
  const g=new Game(),count=cfg=>{g.admin({op:'config',cfg});return g.map.portals.length}
  assert.equal(g.map.portals.length,5)
  for(const goal of ['hunt','vault'])for(const teams of [2,3,6])assert.deepEqual([3,4,5,6,7].map(radius=>count({goal,teams,radius})),[3,4,5,6,7])
  assert.equal(count({portals:2}),2);assert.equal(count({radius:3}),2);assert.equal(count({portals:0}),0)
  assert.equal(count({portals:null}),3)
})
test('portals keep their full tile under a player and the treasure only adds a soft light',()=>{
  const g=two({portals:1,goal:'vault'}),[a,b]=g.p,[x]=g.map.portals[0]
  const part=(svg,name)=>svg.match(new RegExp('<g transform="[^"]*"><g data-'+name+'=.*?</g></g>'))?.[0]
  a.at=g.map.bases[a.team];b.at=g.map.bases[b.team]
  const free=Art.board(g.view()),color=svg=>part(svg,'gate')
  assert(color(free));assert.equal(free.match(/data-gold/g).length,1)
  const golden=svg=>svg.match(/<g transform="([^"]*)"><g data-gold/)[1]
  const spot=tile=>'translate('+H.point(tile).map(v=>+(v*34).toFixed(2)).join(' ')+')'
  assert.equal(golden(free),spot(g.chest))
  for(const at of g.map.portals[0]){
    b.at=at;const svg=Art.board(g.view())
    assert.equal(svg.match(/data-gate/g).length,2);assert.equal(color(svg),color(free))
    assert(!svg.includes('data-object="portal"'))
  }
  // The gold moves with the carrier and leaves the portal edge visible.
  g.chest=null;g.carrier=b.id;b.at='0,0'
  assert.equal(golden(Art.board(g.view())),spot('0,0'))
  b.at=x;const both=Art.board(g.view())
  assert.equal(golden(both),spot(x));assert.equal(both.match(/data-gate/g).length,2);assert.equal(color(both),color(free))
  // The light is one see-through circle that ends inside the tile.
  const light=both.match(/<g data-gold.*?<\/g>/)[0]
  assert.equal(light.match(/<(circle|polygon|path)/g).length,1);assert(+light.match(/ r="(\d+)"/)[1]<=33);assert.match(light,/stop-opacity="0"/)
  assert(!Art.board(two().view()).includes('data-gold'))
})
test('a portal drops its colored edge exactly on the sides that have a wall',()=>{
  const g=two({portals:1}),[[x]]=g.map.portals
  g.p.forEach(p=>p.at=g.map.bases[p.team])
  const inner=H.cells(2).find(id=>id!==x&&!g.map.bases.includes(id));g.map.portals[0][0]=inner
  const mid=H.dirs.map(([q,r])=>H.point(H.key(q,r)).map(v=>v*17))
  const drawn=walls=>{
    const svg=Art.board(g.view(),{edit:walls}),spot='translate('+H.point(inner).map(v=>+(v*34).toFixed(2)).join(' ')+')'
    const part=svg.split('<g transform="'+spot+'"><g data-gate')[1].split('</g>')[0]
    assert.match(part,/<polygon[^>]*scale\(.86\)"[^>]*fill-opacity/)
    const path=part.match(/<path d="([^"]*)"/)?.[1]||''
    const sides=path.split('M').filter(Boolean).flatMap(run=>{
      const p=run.replace('Z','').split('L').map(c=>c.split(',').map(Number));if(run.endsWith('Z'))p.push(p[0])
      return p.slice(1).map((b,i)=>[(b[0]+p[i][0])/2,(b[1]+p[i][1])/2])
    })
    return sides.map(([u,v])=>mid.findIndex(m=>Math.hypot(m[0]-u,m[1]-v)<4)).sort()
  }
  // Every combination of walls around the tile.
  for(let mask=0;mask<64;mask++){
    const on=H.dirs.map((_,d)=>d).filter(d=>mask>>d&1)
    assert.deepEqual(drawn(on.map(d=>H.edge(inner,H.next(inner,d)))),[0,1,2,3,4,5].filter(d=>!on.includes(d)))
  }
})
test('profile changes preserve the current move and gear, allow a hen and reject duplicate animals',()=>{
  const g=two(),[a,b]=g.p
  a.bow=true;a.boost='x2'
  const turn=g.turn,at=a.at,deadline=g.deadline
  const hen=Art.species.indexOf('Hen')
  assert(hen>=0);assert.match(Art.face(hen),/data-animal="hen"/)
  assert.throws(()=>g.act(a.id,{op:'profile',avatar:b.avatar}))
  assert.throws(()=>g.act(a.id,{op:'profile',avatar:hen,as:b.id}))
  g.act(a.id,{op:'profile',avatar:hen,team:1})
  assert.equal(a.avatar,hen);assert.equal(a.team,0)
  assert.equal(a.at,at);assert.equal(g.turn,turn);assert.equal(g.deadline,deadline)
  assert(a.bow);assert.equal(a.boost,'x2')
  assert.equal(g.actions(a).length>0,true)
})
test('unequal vault routes use actual portal distances and prioritize smaller rosters',()=>{
  for(const sizes of [[2,3],[3,2,2],[4,5,6],[1,1,1],[6,1,2,3,1,2]]){
    for(const open of [false,true])for(const portals of [0,2,6]){
      const cfg={seed:95+portals,goal:'vault',radius:5,portals,open,assist:true}
      const m=M.build(cfg,sizes)
      const d=M.graph(cfg.radius,m.walls,m.portals).bfs(m.vault)
      assert.deepEqual(m.costs,m.bases.map(b=>d[b]*2))
      for(let i=0;i<sizes.length;i++)for(let j=0;j<sizes.length;j++)if(sizes[i]<sizes[j])assert(m.costs[i]<=m.costs[j])
      if(sizes.length===2)assert(m.costs[0]<m.costs[1])
      if(!m.assisted)assert.equal(m.vault,'0,0')
      assert.equal(M.build({...cfg,assist:false},sizes).vault,'0,0')
    }
  }
})
test('projector exits agree with legal steps, including wall overlays, focused stacks and different gems',()=>{
  const g=new Game()
  g.admin({op:'config',cfg:{count:6,portals:2,teams:2}})
  for(let i=0;i<5;i++)g.add('Seat'+i,i)
  g.start();g.order=[0,1];g.begin(0)
  const svg=Art.board(g.view())
  for(const name of Art.names.slice(0,g.map.sites.length))assert(svg.includes('data-shape="'+name+'"'))
  assert(!svg.includes('data-team-badge'));assert(!svg.includes('A·3'));assert(!svg.includes('B·2'))
  assert(svg.indexOf('data-barrier')>svg.lastIndexOf('data-party'))
  assert.equal(svg.match(/data-barrier/g).length,g.map.walls.length)
  assert.equal(svg.match(/data-gate/g).length,4)
  for(const tile of g.graph.all){
    const p=g.p[0];p.at=tile
    const legal=g.actions(p).filter(a=>a.op==='move').map(a=>a.to)
    assert.deepEqual(Art.exits(g.view(),p.id).map(a=>a.to),legal)
  }
})
const sample=name=>fs.readFileSync(__dirname+'/../examples/'+name+'.csv','utf8')
test('CSV template, quoted fields, decimal commas, clear errors and localized headers',()=>{
  assert.equal(CSV.template,sample('quiz-template'))
  const {bank}=CSV.parse(CSV.template)
  assert.equal(bank[0][2][0],'Budapest')
  assert.equal(bank[1][2][0],'Six || Hat')
  assert.deepEqual(bank.map(q=>q[0]),['quiz','quiz','text','history','estimate','math','physical','charades'])
  const g=new Game()
  g.admin({op:'bank',bank})
  assert(g.bank.every(q=>q[3]?.prompt))
  assert.equal(g.bank[1][3].answer[0],'Hat')
  assert.equal(g.bank[2][3].answer,'Lisszabon')
  const table=CSV.parse('\uFEFFKérdés;Helyes válasz\r\n"Which ""word""; here?";Szeged\nValue;2,5')
  assert.deepEqual(table.bank,[['text','Which "word"; here?','Szeged'],['estimate','Value',2.5]])
  assert.throws(()=>CSV.parse('Question,Correct answer\nUnknown,'),/Missing answer/)
  assert.throws(()=>CSV.parse('Question,Correct answer,A,B,C,D\nPick,Q,W,X,Y,Z'),/Key/)
})
test('Forms files require a key row and chosen question columns, skipping respondent fields',()=>{
  const f=CSV.parse(sample('forms-responses'))
  assert.equal(f.count,2);assert.deepEqual(f.columns.map(c=>c.i),[2,3])
  assert.throws(()=>f.read(-1,[2]))
  assert.deepEqual(f.read(1,[0,1,2,3]),[['text','What is the capital of Portugal?','Lisbon'],['estimate','How many sides does a hexagon have?',6]])
  const local=CSV.parse('Időbélyeg\tE-mail-cím\tNév\tVáros?\tSzám?\nnow\tuser\tguest\tPécs\t')
  assert.deepEqual(local.read(0,[0,1,2,3]),[['text','Város?','Pécs']])
  assert.throws(()=>local.read(0,[4]),/missing/)
})
test('all built-in questions are translated, with complete paired quiz and short answers',()=>{
  const g=new Game()
  assert.equal(g.bank.length,88)
  for(const [type,prompt,value,hu] of g.bank){
    if(type==='charades')assert(hu?.prompt,prompt)
    else assert(hu?.prompt&&hu.prompt!==prompt,prompt)
    if(type==='quiz')assert.equal(hu.answer.length,value.length)
    if(type==='text')assert(hu.answer)
  }
})
test('CSV options stay paired after shuffling and solutions are withheld until both lock',()=>{
  const g=two()
  g.lobby()
  const bank=CSV.parse('Question,Correct answer,Option A,Option B,Option C,Option D\nColor? || Szín?,B,Blue || Kék,Red || Piros,Green || Zöld,Yellow || Sárga').bank
  g.admin({op:'bank',bank});g.start();g.order=[0,1];g.begin(0)
  g.act(2,{op:'choose',duel:collide(g),type:'quiz'})
  const {options,optionsHU,id}=g.view(2).duel
  assert.deepEqual(optionsHU,options.map(v=>({Red:'Piros',Blue:'Kék',Green:'Zöld',Yellow:'Sárga'})[v]))
  assert.equal(g.view(1).duel.promptHU,'Szín?')
  g.act(1,{op:'answer',duel:id,value:options.indexOf('Blue')})
  for(const s of [g.view(1),g.view(2),g.view(),g.view(null,true)]){
    assert.equal(s.result,null)
    assert(!s.bank)
    assert.doesNotMatch(JSON.stringify(s.duel),/answer|correct|votes/i)
  }
  g.act(2,{op:'answer',duel:id,value:optionsHU.indexOf('Piros')})
  assert.equal(g.view(1).result.correctHU,'Piros')
  assert.equal(g.view(1).result.own.givenHU,'Kék')
  assert.equal(g.view(1).result.own.right,false)
  assert.equal(g.view(2).result.own.right,true)
  assert.equal(g.view().result.correct,'Red')
  assert(!g.view().result.own)
  assert.deepEqual(g.view(null,true).result.local,[])
  assert.equal(g.p[0].at,g.map.bases[0])
  g.lobby();assert.equal(g.view(1).result,null)
})
test('a bilingual text key accepts either language and never echoes private guesses to another client',()=>{
  for(const guess of ['  áZSIA ','ASIA']){
    const g=two()
    g.lobby()
    g.admin({op:'bank',bank:[['text','Continent? || Földrész?','Asia || Ázsia']]})
    g.admin({op:'bank',bank:JSON.parse(JSON.stringify(g.bank))})
    g.start();g.order=[0,1];g.begin(0)
    g.act(2,{op:'choose',duel:collide(g),type:'text'})
    const duel=g.duel.id
    g.act(1,{op:'answer',duel,value:'private guess'})
    assert.doesNotMatch(JSON.stringify(g.view(2)),/private guess|Asia|Ázsia/)
    g.act(2,{op:'answer',duel,value:guess})
    for(const s of [g.view(),g.view(2),g.view(null,true)])assert.doesNotMatch(JSON.stringify(s),/private guess/)
    assert.equal(g.view(2).result.own.right,true)
    assert.equal(g.view(1).result.correctHU,'Ázsia')
    assert.equal(g.view(1).result.own.given,'private guess')
  }
})
test('zero, absolute error, tiebreak and timeout reviews respect the answer deadline',()=>{
  const g=two()
  g.bank=[['estimate','Freezing point?',0]]
  g.act(2,{op:'choose',duel:collide(g),type:'estimate'})
  const duel=g.duel.id
  g.act(1,{op:'answer',duel,value:4})
  g.act(2,{op:'answer',duel,value:-4})
  assert.equal(g.duel.type,'rps')
  assert.equal(g.duel.tiebreak,'equal')
  assert.equal(g.view(1).result.correct,0)
  assert.equal(g.view(1).result.own.error,4)
  assert.equal(g.view(1).result.winner,null)
  g.tick(g.deadline)
  assert.equal(g.view(1).result.id,duel)
  g.challenge(...g.p,'estimate')
  assert.equal(g.view(1).result,null)
  g.act(1,{op:'answer',duel:g.duel.id,value:0})
  g.tick(g.deadline)
  assert.equal(g.view(1).result.own.right,true)
  assert.equal(g.view(2).result.own.given,undefined)
  assert.equal(g.view(2).result.expired,true)
  assert.equal(g.view(2).result.winner,1)
  assert.equal(g.view().result.correct,0)
})
test('equal quiz answers use RPS instead of response order and reject stale submissions',()=>{
  for(const [type,why] of [['quiz','bothRight'],['quiz','bothWrong']]){
    const g=two()
    g.act(2,{op:'choose',duel:collide(g),type})
    const {id:duel,answer}=g.duel
    const v=type==='rps'?1:type==='text'?'my private draft':why==='bothWrong'?(answer+1)%4:answer
    assert.throws(()=>g.act(1,{op:'answer',duel,value:null}))
    g.act(2,{op:'answer',duel,value:v,submittedAt:1000})
    assert.equal(g.view(1).outcome,null)
    assert.equal(g.view(1).duel.first,undefined)
    assert.throws(()=>g.act(2,{op:'answer',duel,value:v}))
    g.act(1,{op:'answer',duel,value:v,submittedAt:1})
    assert.equal(g.duel.type,'rps');assert.equal(g.outcome,null)
    const next=g.duel.id
    g.act(1,{op:'answer',duel:next,value:0});g.act(2,{op:'answer',duel:next,value:1})
    assert.equal(g.duel,null)
    assert.equal(g.outcome.winner,2);assert.equal(g.outcome.reason,'hands')
    assert.equal(g.p[0].at,g.map.bases[0])
    assert.doesNotMatch(JSON.stringify(g.view().outcome),/private draft/)
    assert.deepEqual(g.view(2).outcome,g.view().outcome)
    g.lobby();assert.equal(g.view().outcome,null)
  }
})
test('accuracy, RPS dominance and timeouts outrank speed and explain the verdict',()=>{
  for(const [type,first,last,why] of [['estimate',2,1,'closer'],['math',1,0,'exact'],['rps',2,0,'hands'],['text','typo',null,'correct']]){
    const g=two()
    if(type==='rps')handsOnly(g)
    g.act(2,{op:'choose',duel:collide(g),type})
    const {id:duel,answer}=g.duel
    g.act(1,{op:'answer',duel,value:['math','estimate'].includes(type)?answer+first:first})
    g.act(2,{op:'answer',duel,value:['math','estimate'].includes(type)?answer+last:last??answer})
    assert.equal(g.outcome.winner,2);assert.equal(g.outcome.reason,why)
    if(type==='rps')assert.equal(g.outcome.text,'Rock beats scissors.')
  }
  const g=two()
  g.act(2,{op:'choose',duel:collide(g),type:'text'})
  g.tick(g.deadline)
  assert.equal(g.outcome.winner,null);assert.equal(g.outcome.reason,'time')
  assert.match(g.outcome.text,/Neither/)
})
test('host switches gate defender choice and automatic fallback for supported solo-contest categories',()=>{
  for(const t of H.contests.filter(t=>t!=='charades')){
    const g=two();g.lobby()
    g.admin({op:'bank',bank:g.bank,enabled:[t]})
    g.start();g.order=[0,1];g.begin(0)
    const duel=collide(g)
    assert.deepEqual(g.view(2).duel.categories,[t])
    assert.equal(g.view(1).duel.categories,undefined)
    assert.throws(()=>g.act(2,{op:'choose',duel,type:t==='math'?'quiz':'math'}))
    g.tick(g.deadline)
    assert.equal(g.duel.type,t)
    if(t==='physical'){
      g.act(1,{op:'switch',duel:g.duel.id})
      assert(!g.duel);assert.equal(g.outcome.reason,'skipped')
    }
  }
})
test('host can turn off all contests, retain independent bows and restore the bank without a reset',()=>{
  const g=two(),[a,b]=g.p
  g.lobby()
  assert.throws(()=>g.admin({op:'bank',bank:[],enabled:['invalid']}))
  assert.equal(g.bank.length,88)
  g.admin({op:'bank',bank:g.bank,enabled:[]})
  g.start();g.order=[0,1];g.begin(0)
  a.at='0,0';b.at='0,1';a.bow=true
  assert(g.actions(a).some(m=>m.op==='shoot'&&m.target===2))
  const step=g.actions(a).find(m=>m.op==='move'&&m.to===b.at)
  assert(!step.target)
  assert.equal(Art.exits(g.view(),1).find(m=>m.to===b.at).kind,'walk')
  g.act(1,{...step,turn:g.turn});assert.equal(a.at,b.at);assert(!g.duel)
  g.lobby();g.admin({op:'bank',enabled:['physical'],bank:g.bank})
  b.auto=true;assert.deepEqual(g.actsFor(a,b),[])
  b.auto=false;assert.deepEqual(g.actsFor(a,b),['physical'])
  g.admin({op:'bank',bank:[]});assert.deepEqual(g.available(),[])
})
test('imported math supports CSV, JSON, generated fallback, Forms column typing and bilingual text',()=>{
  const g=two()
  const bank=CSV.parse('Type,Question,Answer\nFejszámolás,Half? || Fele?,2').bank
  assert.equal(bank[0][0],'math')
  g.lobby()
  g.admin({op:'bank',enabled:['math'],bank})
  g.admin({op:'bank',bank:JSON.parse(JSON.stringify(g.bank))})
  g.start();g.order=[0,1];g.begin(0)
  g.act(2,{op:'choose',duel:collide(g),type:'math'})
  assert.equal(g.duel.promptHU,'Fele?');assert.equal(g.duel.answer,2)
  assert(!JSON.stringify(g.view(2).duel).includes('answer'))
  const f=CSV.parse('Timestamp,What year?,Sum?,Pin?\nnow,1945,18,001')
  assert.deepEqual(f.read(0,[1,2,3],{1:'history',2:'math',3:'text'}),[['history','What year?',1945],['math','Sum?',18],['text','Pin?','001']])
  assert.throws(()=>CSV.parse('Type,Question,Answer\nrps,Game?,3'))
  g.lobby();g.admin({op:'bank',bank:[]});g.challenge(...g.p,'math')
  assert.match(g.duel.prompt,/×/)
})
test('paired CSV banks accept the files in reverse order, reject key mismatch and preserve options over 65 characters',()=>{
  const english={name:'library-en.csv',text:'Question,Answer,A,B,C,D\nSeason?,D,Fall,Winter,Summer,Spring'}
  const hu={name:'library-hu.csv',text:'Question,Answer,A,B,C,D\nÉvszak?,D,Ősz,Tél,Nyár,'+'x'.repeat(67)}
  const g=new Game(),bank=CSV.paired([hu,english])
  g.admin({op:'bank',bank})
  assert.equal(g.bank[0][2][0],'Spring')
  assert.equal(g.bank[0][3].answer[0].length,67)
  assert.throws(()=>CSV.paired([english,{...hu,text:hu.text.replace('?,D','?,B')}]),/matching/)
  assert.throws(()=>CSV.paired([english]),/equal row counts/)
})
test('gems, dropped bows and other tile objects stay visible together, with and without a player',()=>{
  const g=two(),tile='0,0'
  g.map.sites=[tile];g.map.items[tile]='x2';g.drops[tile]=1;g.chest=tile
  const objects=svg=>[...svg.matchAll(/data-object="([^"]+)" transform="([^"]+)"/g)]
    .filter(m=>['gem','bow','x2','chest'].includes(m[1]))
  for(const occupied of [false,true]){
    g.p[0].at=occupied?tile:'-1,0';g.p[1].at='2,0'
    const drawn=objects(Art.board(g.view()))
    for(const kind of ['gem','bow','x2','chest'])assert(drawn.some(m=>m[1]===kind),kind)
    const tileGroup=Art.board(g.view()).split('data-objects="0,0"')[1].split('data-party=')[0]
    const slots=[...tileGroup.matchAll(/data-object="(?:gem|bow|x2|chest)" transform="([^"]+)"/g)].slice(0,4)
    assert.equal(slots.length,4)
    assert.equal(new Set(slots.map(m=>m[1])).size,4)
  }
  g.p[0].at='-1,0'
  const personal=g.view(g.p[0].id)
  const lane=Art.board(personal,{viewer:g.p[0].id,lane:true,possible:[{op:'move',to:tile,i:1,d:0}]})
  for(const kind of ['gem','bow','x2','chest'])assert(lane.split('data-steps="1"')[1].includes('data-object="'+kind+'"'))
  const p=g.p[0];g.arrive(p,tile)
  assert(g.bags[p.team].includes(0));assert(p.bow);assert.equal(p.boost,'x2')
  assert.equal(g.carrier,p.id)
})
test('matching RPS hands replay with fresh votes and timer, preserving positions, gear and the contested move',()=>{
  const g=handsOnly(two());g.act(2,{op:'choose',duel:collide(g),type:'rps'})
  g.p[0].bow=true;g.p[1].boost='x2'
  const before=JSON.stringify({p:g.p,contested:g.contested,turn:g.turn,active:g.active,left:g.left})
  for(const hand of [0,1,2]){
    const id=g.duel.id,round=g.duel.round||1
    g.act(2,{op:'answer',duel:id,value:hand})
    assert.equal(g.view(1).duel.votes,undefined)
    g.act(1,{op:'answer',duel:id,value:hand})
    assert.notEqual(g.duel.id,id);assert.equal(g.duel.round,round+1)
    assert.deepEqual(g.view(1).duel.locked,[]);assert.equal(g.view(1).duel.tie,hand)
    assert.equal(g.duel.first,undefined);assert.equal(g.outcome,null)
    assert(g.deadline>Date.now()+24000)
    assert.equal(JSON.stringify({p:g.p,contested:g.contested,turn:g.turn,active:g.active,left:g.left}),before)
    assert.throws(()=>g.act(1,{op:'answer',duel:id,value:0}),/closed/)
  }
  const id=g.duel.id
  g.act(2,{op:'answer',duel:id,value:2})
  g.act(1,{op:'answer',duel:id,value:0})
  assert.equal(g.duel,null);assert.equal(g.outcome.winner,1);assert.equal(g.outcome.reason,'hands')
})
test('two wrong answers switch to RPS even when RPS is off, preserving the original move',()=>{
  for(const type of ['quiz','text','math','history']){
    const g=two();g.lobby()
    const value=type==='quiz'?['yes','no','maybe','never']:type==='text'?'yes':42
    g.admin({op:'bank',bank:[[type,'First?',value],[type,'Second?',value]],enabled:[type]})
    g.start();g.order=[0,1];g.begin(0)
    g.act(2,{op:'choose',duel:collide(g),type})
    const state=JSON.stringify({p:g.p,turn:g.turn,contested:g.contested,left:g.left})
    const {id,answer}=g.duel
    const wrong=type==='quiz'?(answer+1)%4:type==='text'?'private mistake':43
    g.act(2,{op:'answer',duel:id,value:wrong});g.act(1,{op:'answer',duel:id,value:wrong})
    assert.notEqual(g.duel.id,id);assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'bothWrong')
    assert.deepEqual(g.view(1).duel.locked,[]);assert.equal(g.outcome,null)
    assert.equal(JSON.stringify({p:g.p,turn:g.turn,contested:g.contested,left:g.left}),state)
    assert.throws(()=>g.act(1,{op:'answer',duel:id,value:wrong}),/closed/)
    assert(g.deadline>Date.now()+24000)
    const next=g.duel.id
    g.act(1,{op:'answer',duel:next,value:0});g.act(2,{op:'answer',duel:next,value:2})
    assert.equal(g.duel,null);assert.equal(g.outcome.winner,1)
  }
})
test('a one-question category still resolves both-wrong answers through RPS',()=>{
  const g=two();g.bank=[['text','Only question?','yes']]
  g.act(2,{op:'choose',duel:collide(g),type:'text'})
  const id=g.duel.id,positions=g.p.map(p=>p.at)
  g.act(1,{op:'answer',duel:id,value:'no'})
  g.act(2,{op:'answer',duel:id,value:'also no'})
  assert.equal(g.duel.type,'rps');assert.equal(g.outcome,null)
  assert.equal(g.duel.tiebreak,'bothWrong');assert.deepEqual(g.p.map(p=>p.at),positions)
})
test('host-judged physical ties use RPS and cannot be declared by a player',()=>{
  const g=two();g.lobby();g.admin({op:'bank',bank:[['physical','Mime']],enabled:['physical']})
  g.start();g.order=[0,1];g.begin(0);g.act(2,{op:'choose',duel:collide(g),type:'physical'})
  const id=g.duel.id
  assert.throws(()=>g.act(1,{op:'judge',duel:id,id:null}))
  g.admin({op:'judge',duel:id,id:null})
  assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'draw');assert.equal(g.outcome,null)
  const next=g.duel.id
  g.act(1,{op:'answer',duel:next,value:2});g.act(2,{op:'answer',duel:next,value:2})
  assert.equal(g.duel.type,'rps');assert.equal(g.duel.round,2)
  assert.equal(g.duel.tiebreak,'draw');assert.equal(g.outcome,null)
})
