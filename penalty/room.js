'use strict'
// Who is here, who plays next, and the rhythm: lobby -> play -> over -> lobby
const {randomBytes}=require('node:crypto')
const {Penalty,Bot}=require('./penalty')
const OVER=7000, AWAY=8000, MOST=40
class Room{
  constructor(kicks=5){this.kicks=kicks;this.players=[];this.seats=[null,null];this.phase='lobby';this.at=0;this.game=null;this.winner=null;this.ids=0}
  find(key){return typeof key==='string'?this.players.find(p=>p.key===key):undefined}
  add(name,bot=null,now=Date.now()){
    const p={id:++this.ids,key:randomBytes(18).toString('hex'),name,bot,wins:0,ready:!!bot,seen:now}
    this.players.push(p);this.seat();return p
  }
  join(name,now){
    name=String(name||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,16)
    if(!name)throw Error('Enter a name.')
    if(this.players.length>=MOST)throw Error('The room is full.')
    return this.add(name,null,now)
  }
  // The practice bot makes room as soon as two people are here.
  seat(){
    if(this.phase!=='lobby')return
    const people=this.players.filter(p=>!p.bot)
    if(people.length!==1&&this.players.some(p=>p.bot)){
      this.players=people;this.seats=this.seats.map(p=>p&&p.bot?null:p)
    }
    for(const i of [0,1])if(!this.seats[i])this.seats[i]=this.players.find(p=>!this.seats.includes(p))||null
  }
  lobby(){
    Object.assign(this,{phase:'lobby',game:null,winner:null})
    for(const p of this.players)p.ready=!!p.bot
    this.seat()
  }
  leave(p,now=Date.now()){
    const i=this.seats.indexOf(p)
    this.players=this.players.filter(x=>x!==p)
    if(i<0)return
    this.seats[i]=null
    if(this.phase==='play')this.finish(1-i,now)
    else if(this.phase==='lobby')this.lobby()
  }
  finish(winner,now){
    this.phase='over';this.at=now;this.winner=winner
    if(this.seats[winner])this.seats[winner].wins++
  }
  // Whoever loses goes to the back of the line, if anybody is waiting.
  rotate(){
    const p=this.seats[1-this.winner]
    if(p&&this.players.length>2){this.players=this.players.filter(x=>x!==p).concat(p);this.seats[1-this.winner]=null}
    this.lobby()
  }
  act(p,m,now=Date.now()){
    p.seen=now
    const slot=this.seats.indexOf(p)
    if(m.op==='shoot'||m.op==='dive')return this.phase==='play'&&slot>=0&&this.game.act(slot,m,now)
    if(m.op==='ready'){if(this.phase==='lobby'&&slot>=0)p.ready=true}
    else if(m.op==='bot'){
      if(this.phase!=='lobby'||this.players.length>1)throw Error('Somebody is already here to play.')
      this.add('Practice bot',new Bot(),now)
    }else if(m.op!=='ping')throw Error('Unknown action.')
    return m.op!=='ping'
  }
  // Phones ping while they are open. Returns whether the screens need news.
  tick(now=Date.now()){
    let changed=false
    for(const p of [...this.players])if(!p.bot&&now-p.seen>AWAY){this.leave(p,now);changed=true}
    if(this.phase==='lobby'&&this.seats.every(p=>p&&p.ready)){
      this.game=new Penalty({kicks:this.kicks,now});this.phase='play';changed=true
    }
    if(this.phase==='play'){
      changed=this.game.tick(now)||changed
      this.seats.forEach((p,i)=>{if(p?.bot)changed=p.bot.think(this.game,i,now)||changed})
      if(this.game.winner!==null){this.finish(this.game.winner,now);changed=true}
    }else if(this.phase==='over'&&now-this.at>OVER){this.rotate();changed=true}
    return changed
  }
  view(p=null,now=Date.now()){
    const line=this.players.filter(x=>!this.seats.includes(x))
    return {phase:this.phase,winner:this.winner,game:this.game&&this.game.view(now),
      seats:this.seats.map(s=>s&&{name:s.name,wins:s.wins,ready:s.ready,bot:!!s.bot}),
      waiting:line.map(x=>x.name),
      you:p&&{slot:this.seats.indexOf(p),line:line.indexOf(p)+1,name:p.name,wins:p.wins,alone:this.players.length===1}}
  }
}
module.exports=Room
