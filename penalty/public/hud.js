'use strict'
// The scoreboard, the words and the noises that both screens share.
const $=id=>document.getElementById(id)
const set=(el,t)=>{if(el.textContent!==t)el.textContent=t}
const WORDS={goal:'GOAL!',save:'Saved!',post:'Off the post!',wide:'Wide!',late:'Too slow!'}
function scoreboard(s){
  const g=s.game,html=s.seats.map((p,i)=>{
    const row=document.createElement('div'),name=document.createElement('b'),dots=document.createElement('span'),sum=document.createElement('strong')
    row.className='s'+i+(g&&s.phase==='play'&&g.kicker===i?' kicks':'')
    name.textContent=p?p.name:'Free place'
    if(g){
      const marks=g.marks[i],from=Math.max(0,Math.max(...g.marks.map(m=>m.length),g.kicks)-g.kicks)
      for(let k=from;k<from+g.kicks;k++){const d=document.createElement('i');d.className=marks[k]===undefined?'':marks[k]?'in':'out';dots.append(d)}
      sum.textContent=marks.filter(Boolean).length
    }else dots.textContent=!p?'':p.bot||p.ready?'Ready':'Not ready yet'
    row.append(name,dots,sum);return row
  })
  $('score').replaceChildren(...html)
}
// Seconds left to choose. The server sends the time once, the screens count.
let ends=0
const timer=g=>{ends=g&&g.phase==='aim'?performance.now()+g.left:0}
const seconds=()=>ends?Math.max(0,Math.ceil((ends-performance.now())/1000)):''
let heard=''
function noises(g){
  if(!g)return
  const key=g.phase+g.marks[0].length+'-'+g.marks[1].length
  if(key===heard)return
  heard=key
  if(g.phase==='aim')Sound.whistle()
  if(g.phase==='fly')Sound.kick()
  if(g.phase==='result')Sound[g.result]()
}
