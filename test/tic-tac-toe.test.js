const {test}=require('node:test'),assert=require('node:assert/strict')
const Game=require('../game'),CSV=require('../public/csv')
function duel(){
  const g=new Game();g.admin({op:'config',cfg:{teams:2,open:true}})
  g.add('A',0,'phone',0);g.add('B',1,'phone',1);g.add('Spectator',2,'phone',1)
  g.start();g.order=[0,1];g.begin(0)
  g.p[0].at='0,0';g.p[1].at='1,0';g.p[2].at='-2,0'
  g.act(1,{op:'move',to:'1,0',target:2,turn:g.turn})
  g.act(2,{op:'choose',type:'ttt',duel:g.duel.id})
  return g
}
const play=(g,value)=>g.act(g.duel.next,{op:'answer',duel:g.duel.id,value})
test('all eight winning lines finish a tic-tac-toe duel',()=>{
  const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
  for(const line of lines){
    const g=duel(),winner=g.duel.x,other=[0,1,2,3,4,5,6,7,8].filter(i=>!line.includes(i))
    for(const i of [line[0],other[0],line[1],other[1],line[2]])play(g,i)
    assert.equal(g.duel,null);assert.equal(g.outcome.winner,winner)
    assert.equal(g.outcome.reason,'threeInRow');assert.equal(g.outcome.grid.length,9)
  }
})
test('wrong player, spectator, paused, occupied, invalid and stale moves are rejected',()=>{
  const g=duel(),id=g.duel.id,next=g.duel.next,opponent=next===1?2:1
  for(const player of [opponent,3])assert.throws(()=>g.act(player,{op:'answer',duel:id,value:0}))
  for(const value of [-1,9,1.5,'0',null])assert.throws(()=>g.act(next,{op:'answer',duel:id,value}))
  g.admin({op:'pause'});assert.throws(()=>play(g,0));g.admin({op:'pause'})
  play(g,0);assert.notEqual(g.duel.id,id)
  assert.throws(()=>g.act(next,{op:'answer',duel:id,value:1}))
  assert.throws(()=>play(g,0));assert.equal(g.duel.grid.filter(v=>v!==null).length,1)
  assert.deepEqual(g.view(next).duel.grid,g.view().duel.grid)
  assert(!('answer' in g.view().duel))
})
test('draws switch to RPS with unchanged maze positions and turn',()=>{
  const g=duel(),starter=g.duel.x,positions=g.p.map(p=>p.at),turn=g.turn,entry=g.contested
  for(const i of [0,1,2,4,3,5,7,6,8])play(g,i)
  assert.equal(g.duel.type,'rps');assert.equal(g.duel.tiebreak,'draw')
  assert.equal(g.duel.grid,undefined);assert.equal(g.outcome,null)
  assert.deepEqual(g.p.map(p=>p.at),positions);assert.equal(g.turn,turn);assert.equal(g.contested,entry)
  assert(g.deadline>Date.now()+24000)
})
test('move timeout forfeits to the opponent, and automatic players make legal moves',()=>{
  const g=duel(),loser=g.duel.next
  g.tick(g.deadline)
  assert.equal(g.outcome.winner,loser===1?2:1);assert.equal(g.outcome.reason,'tttTimeout')
  const h=duel();h.who(h.duel.next).auto=true
  assert(h.tick(h.nextBot));assert.equal(h.duel.grid.filter(v=>v!==null).length,1)
})
test('tic-tac-toe needs no bank, can be disabled, and rejects imported questions',()=>{
  const g=new Game();g.admin({op:'bank',bank:[],enabled:['ttt']})
  assert.deepEqual(g.available(),['ttt'])
  g.admin({op:'config',cfg:{ttt:false}});assert.deepEqual(g.available(),[])
  assert.throws(()=>g.admin({op:'bank',bank:[['ttt','Question?',1]]}))
  assert.throws(()=>CSV.parse('Type,Question,Answer\nttt,Question?,1'),/no question bank/)
})
