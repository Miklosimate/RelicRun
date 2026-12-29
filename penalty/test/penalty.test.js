'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {Penalty,Bot,SET,AIM,SHOW}=require('../penalty'),P=require('../public/pitch'),Swipe=require('../public/swipe')
// Takes one kick. dive: [x, y], or nothing to stay in the middle.
function kick(g,now,shot,dive=[0,1.1]){
  while(g.phase!=='aim'){now+=20;g.tick(now)}
  assert.ok(g.act(g.keeper,{op:'dive',x:dive[0],y:dive[1]},now))
  assert.ok(g.act(g.kicker,{op:'shoot',power:.5,curl:0,...shot},now))
  while(g.phase!=='result'){now+=10;g.tick(now)}
  return now
}
const result=(shot,dive)=>{const g=new Penalty({now:0});kick(g,0,shot,dive);return g.result}
test('goal, save, post and wide',()=>{
  assert.equal(result({x:2.5,y:.5}),'goal')
  assert.equal(result({x:0,y:1}),'save','straight at a goalkeeper who stays')
  assert.equal(result({x:0,y:1},[2.5,.5]),'goal','down the middle past a dive')
  assert.equal(result({x:2.5,y:.5},[2.2,.9]),'save','close enough')
  assert.equal(result({x:2.5,y:.5},[-2.5,.5]),'goal');assert.equal(result({x:3.3,y:2.2},[1.8,.4]),'goal','right side, but not far or high enough')
  assert.equal(result({x:3.68,y:1},[3,1]),'post');assert.equal(result({x:1,y:2.45}),'post')
  assert.equal(result({x:4.4,y:1}),'wide');assert.equal(result({x:0,y:3}),'wide')
})
test('only the places count, not the speed or the bend, and every corner can be saved',()=>{
  for(const power of [0,.5,1])for(const curl of [-1,0,1])for(const x of [-3.5,3.5])for(const y of [.2,2.3]){
    assert.equal(result({x,y,power,curl},[x,y]),'save');assert.equal(result({x,y,power,curl},[-x,y]),'goal')
  }
})
test('nothing happens until both have chosen, and neither can tell what the other chose',()=>{
  for(const first of [0,1]){
    const g=new Penalty({now:0}),m=[{op:'shoot',x:2,y:1,power:.5,curl:0},{op:'dive',x:2,y:1}]
    assert.equal(g.act(0,m[0],10),false);g.tick(SET)
    assert.equal(g.act(first,m[1-first],SET),false,'the wrong role')
    assert.equal(g.act(first,{...m[first],x:'a'},SET),false)
    assert.equal(g.act(first,m[first],SET),true);assert.equal(g.act(first,m[first],SET+5),false,'only once')
    g.tick(SET+900);assert.equal(g.phase,'aim')
    let v=g.view(SET+900);assert.equal(v.kick,null);assert.equal(v.dive,null);assert.equal(v.chosen[first],true)
    assert.equal(g.act(1-first,m[1-first],SET+900),true);assert.equal(g.phase,'run')
    const early=g.view(SET+950);assert.equal(early.fate,'save');assert.equal(early.result,null)
    g.tick(SET+900+P.RUN);v=g.view(SET+900+P.RUN);assert.ok(v.kick&&v.dive)
    assert.ok(Math.abs(early.dive.ago+P.RUN-50-v.dive.ago)<1,'the same moment, told early')
    // The hands and the ball arrive together.
    const left=P.flight(v.kick.power);assert.ok(Math.abs(v.dive.ago+left-P.diving(v.dive))<1);assert.ok(v.dive.ago<=0)
    const hands=P.keeper(v.dive,v.dive.ago+left).hands;assert.ok(Math.hypot(hands.x-2,hands.y-1)<.05)
  }
})
test('time runs out: no dive stays in the middle, no shot is a miss',()=>{
  const g=new Penalty({now:0});g.tick(SET);g.act(0,{op:'shoot',x:2,y:1,power:.5,curl:0},SET)
  g.tick(SET+AIM);assert.equal(g.phase,'run');assert.equal(g.dive,null)
  const h=new Penalty({now:0});h.tick(SET);h.act(1,{op:'dive',x:2,y:1},SET);h.tick(SET+AIM)
  assert.equal(h.result,'late');assert.deepEqual(h.marks,[[false],[]]);assert.equal(h.view(SET+AIM).dive,null)
})
test('players take turns, a decided shootout stops early, a level one goes on',()=>{
  const g=new Penalty({now:0,kicks:3});let now=0
  for(const goal of [1,0,1,0]){now=kick(g,now,{x:goal?2.5:5,y:.5});now+=SHOW;g.tick(now)}
  assert.equal(g.winner,0);assert.deepEqual(g.marks,[[true,true],[false,false]]);assert.equal(g.phase,'done')
  const s=new Penalty({now:0,kicks:1});now=0
  for(const goal of [1,1,0]){now=kick(s,now,{x:goal?2.5:5,y:.5});now+=SHOW;s.tick(now);assert.equal(s.winner,null)}
  now=kick(s,now,{x:2.5,y:.5});s.tick(now+SHOW);assert.equal(s.winner,1)
})
test('sudden death can have an end, and time can stand still',()=>{
  const g=new Penalty({now:0,kicks:1,extra:1});let now=0
  for(let i=0;i<4;i++){assert.equal(g.phase==='done',false);now=kick(g,now,{x:2.5,y:.5})+SHOW;g.tick(now)}
  assert.equal(g.phase,'done');assert.equal(g.level,true);assert.equal(g.winner,null)
  const h=new Penalty({now:0});h.tick(SET);h.shift(60000);h.tick(SET+AIM+1);assert.equal(h.phase,'aim')
  h.tick(SET+60000+AIM);assert.equal(h.result,'late')
})
test('somebody who never kicks loses',()=>{
  const g=new Penalty({now:0,kicks:9});let now=0
  while(g.winner===null&&now<400000){now+=50;g.tick(now);if(g.phase==='aim'&&g.kicker===1)g.act(1,{op:'shoot',x:5,y:1,power:.5,curl:0},now)}
  assert.equal(g.winner,1);assert.ok(now>AIM*3)
})
test('swipes: where the finger ends, how fast, and how curved',()=>{
  // 100 px is a metre at the goal, the goal line is at y=400 and the ball at (200,700).
  const view={ball:{x:200,y:700},ground:400,height:800,toGoal:(x,y)=>({x:(x-200)/100,y:(400-y)/100})}
  const line=(dx,dy,ms,bow=0)=>Array.from({length:11},(_,i)=>({x:50+dx*i/10+bow*Math.sin(i/10*Math.PI),y:600+dy*i/10,t:ms*i/10}))
  const s=Swipe.shot(line(200,-450,200),view)
  assert.ok(Math.abs(s.x-2)<.01&&Math.abs(s.y-1.5)<.01,JSON.stringify(s));assert.ok(Math.abs(s.curl)<.01)
  assert.ok(Swipe.shot(line(200,-450,120),view).power>s.power&&s.power>Swipe.shot(line(200,-450,500),view).power)
  const low=Swipe.shot(line(50,-150,100),view);assert.ok(Math.abs(low.x-1)<.01);assert.equal(low.y,P.BALL)
  assert.ok(Swipe.shot(line(0,-450,200,60),view).curl>.3,'bow to the right bends to the right')
  assert.deepEqual(Swipe.dive(line(3,3,50),view),{x:0,y:1.1},'a tap stays')
  assert.equal(Swipe.shot(line(100,100,100),view),null);assert.equal(Swipe.shot(line(0,-10,100),view),null)
  const d=Swipe.dive(line(-160,-40,100),view);assert.ok(Math.abs(d.x+2)<.01&&Math.abs(d.y-1.6)<.01)
  assert.ok(Math.abs(Swipe.dive(line(-900,0,100),view).x)<=P.REACH)
})
test('bots finish a shootout and guess right often enough',()=>{
  let goals=0,kicks=0
  for(let k=0;k<200;k++){
    const g=new Penalty({now:0}),bots=[new Bot(),new Bot()];let now=0
    while(g.winner===null){now+=20;g.tick(now);bots.forEach((b,i)=>b.think(g,i,now));assert.ok(now<600000)}
    for(const m of g.marks.flat()){kicks++;goals+=m}
  }
  assert.ok(goals/kicks>.5&&goals/kicks<.75,'scored '+goals/kicks)
})
