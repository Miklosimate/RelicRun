// One shootout between two players, 0 and 1. No network, no names and no clock of its own, so any
// game can run it: call act() when a player swipes, tick() often, and read winner.
// Both choose in secret. When both have chosen, or time is up, the kick and the dive happen together.
const Shootout=(P=>{
const SET=1300, AIM=10000, SHOW=2600, IDLE=3
const num=(v,a,b)=>Number.isFinite(v)?P.clamp(v,a,b):null
class Penalty{
  // kicks: how many each player takes before sudden death. extra: how many more rounds may follow.
  constructor({kicks=5,extra=Infinity,now=Date.now()}={}){
    this.kicks=kicks;this.extra=extra;this.acted=[false,false];this.level=false;this.marks=[[],[]];this.late=[0,0];this.winner=null;this.kicker=0;this.set(now)
  }
  set(now){Object.assign(this,{phase:'set',at:now,kick:null,dive:null,chosen:[false,false],result:null})}
  to(phase,at){this.phase=phase;this.at=at}
  get keeper(){return 1-this.kicker}
  // m: {op:'shoot',x,y,power,curl} or {op:'dive',x,y}. Returns whether it counted.
  act(slot,m,now=Date.now()){
    if(this.phase!=='aim'||this.chosen[slot]!==false)return false
    if(m.op==='shoot'&&slot===this.kicker){
      const x=num(m.x,-8,8),y=num(m.y,P.BALL,6),power=num(m.power,0,1),curl=num(m.curl,-1,1)
      if([x,y,power,curl].includes(null))return false
      this.kick={x,y,power,curl};this.late[slot]=0
    }else if(m.op==='dive'&&slot===this.keeper){
      const x=num(m.x,-9,9),y=num(m.y,0,6)
      if(x===null||y===null)return false
      const d=P.reach(x,y)
      this.dive=Math.hypot(d.x,d.y-1.1)<.4?null:d       // Hardly a dive: stay in the middle.
    }else return false
    this.chosen[slot]=this.acted[slot]=true
    if(this.chosen[0]&&this.chosen[1])this.to('run',now)
    return true
  }
  // Moves on when it is time. Returns whether anything changed.
  tick(now=Date.now()){
    const past=now-this.at,before=this.phase
    if(this.phase==='set'&&past>=SET)this.to('aim',now)
    else if(this.phase==='aim'&&past>=AIM){
      // Without a dive the goalkeeper just stands there. Without a shot there is no goal.
      if(this.kick)this.to('run',now)
      else{this.late[this.kicker]++;this.score('late',now)}
    }
    else if(this.phase==='run'&&past>=P.RUN)this.to('fly',this.at+P.RUN)
    else if(this.phase==='fly'&&past>=P.flight(this.kick.power)){
      const at=this.at+P.flight(this.kick.power)
      this.score(P.outcome(this.kick,this.dive),at)
    }else if(this.phase==='result'&&past>=SHOW){
      this.winner=this.decided()
      this.level=this.winner===null&&this.marks.every(m=>m.length>=this.kicks+this.extra)
      if(this.winner!==null||this.level)this.to('done',now)
      else{this.kicker=1-this.kicker;this.set(now)}
    }
    return this.phase!==before
  }
  // The game around this one stood still for a while.
  shift(ms){this.at+=ms}
  score(result,at){this.result=result;this.marks[this.kicker].push(result==='goal');this.to('result',at)}
  goals(slot){return this.marks[slot].filter(Boolean).length}
  decided(){
    const idle=this.late.findIndex(n=>n>=IDLE)
    if(idle>=0)return 1-idle
    const [a,b]=[this.goals(0),this.goals(1)],[m,n]=this.marks.map(x=>x.length)
    if(m>=this.kicks&&n>=this.kicks)return m===n&&a!==b?(a>b?0:1):null
    if(a>b+this.kicks-n)return 0
    if(b>a+this.kicks-m)return 1
    return null
  }
  // Where the goalkeeper is seen to go: on a save, right to the ball.
  get shown(){
    const {kick:k,dive:d}=this
    return d&&P.near(k,d)<P.HANDS&&P.outcome(k,d)==='save'?{x:k.x,y:k.y}:d
  }
  // For every screen. Until both have chosen, chosen only says who is done. Then nothing can change any more,
  // so the screens get it all at once and can play it smoothly: fate is what the kick will come to.
  view(now=Date.now()){
    const flying=!!this.kick&&['run','fly','result'].includes(this.phase),dive=flying&&this.shown
    // The hands arrive together with the ball.
    const struck=flying&&(this.phase==='run'?this.at+P.RUN:this.phase==='fly'?this.at:this.at-P.flight(this.kick.power))
    return {phase:this.phase,ago:now-this.at,kicker:this.kicker,kicks:this.kicks,marks:this.marks,winner:this.winner,
      kick:flying?this.kick:null,fate:flying?P.outcome(this.kick,this.dive):null,result:this.result,level:this.level,chosen:this.chosen,
      dive:dive?{...dive,ago:now-struck-P.flight(this.kick.power)+P.diving(dive)}:null,
      left:this.phase==='aim'?AIM-(now-this.at):null}
  }
}
// A stand-in player. It guesses, like everybody else.
class Bot{
  constructor(){this.turn=null}
  think(game,slot,now=Date.now()){
    const turn=game.marks[0].length+game.marks[1].length
    if(this.turn!==turn)Object.assign(this,{turn,wait:700+Math.random()*1500})
    if(game.phase!=='aim'||game.chosen[slot]||now-game.at<this.wait)return false
    const side=Math.random()<.5?-1:1,middle=Math.random()<.12
    if(slot===game.kicker)return game.act(slot,{op:'shoot',x:middle?0:side*(1.4+Math.random()*2),y:.2+Math.random()*1.9,power:.2+Math.random()*.7,curl:(Math.random()-.5)*1.4},now)
    return game.act(slot,middle?{op:'dive',x:0,y:1.1}:{op:'dive',x:side*(1.8+Math.random()*1.1),y:.4+Math.random()*1.4},now)
  }
}
return {Penalty,Bot,SET,AIM,SHOW}
})(typeof require==='function'?require('./public/pitch'):Pitch)
if(typeof module!=='undefined')module.exports=Shootout
