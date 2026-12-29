'use strict'
const scene=Scene($('c'),{big:true})
let urls=[],index=0,s=null
$('sound').onclick=()=>{Sound.on();$('sound').hidden=true}
$('code').onclick=()=>{if(urls.length>1){index=(index+1)%urls.length;address()}}
function address(){
  $('qr').hidden=!urls.length
  if(urls.length)$('qr').src='/qr.svg?i='+index
  set($('url'),urls.length?urls[index].replace(/^http:\/\/|\/$/g,''):'Connect this computer to Wi-Fi and restart.')
}
function show(next){
  s=next
  if(s.urls.join()!==urls.join()||!urls.length){urls=s.urls;index=0;address()}
  const g=s.game,name=i=>s.seats[i]?.name||'Somebody'
  document.body.dataset.phase=s.phase
  scoreboard(s);scene.show(g);noises(g)
  $('big').className=g&&g.result||''
  set($('big'),s.phase==='over'?name(s.winner)+' wins!':g&&g.phase==='result'?WORDS[g.result]:'')
  timer(g);tip()
}
function tip(){
  const g=s?.game,name=i=>s.seats[i]?.name||'Somebody'
  const even=g&&g.marks[0].length===g.marks[1].length&&g.marks[0].length>=g.kicks
  set($('tip'),s.phase==='play'&&['set','aim'].includes(g.phase)?`${name(g.kicker)} kicks, ${name(1-g.kicker)} keeps goal`+(even||g.marks[g.kicker].length>=g.kicks?' (sudden death)':'')
    +(g.phase!=='aim'?'':' · '+(g.chosen.some(Boolean)?`waiting for ${name(g.chosen.indexOf(false))} · `:'')+seconds()):'')
}
setInterval(tip,200)
function queue(){
  set($('line'),s.waiting.length?'Next: '+s.waiting.slice(0,6).join(', ')+(s.waiting.length>6?` and ${s.waiting.length-6} more`:''):'')
}
new EventSource('/events').onmessage=e=>{show(JSON.parse(e.data));queue()}
;(function loop(now){scene.draw(now);requestAnimationFrame(loop)})()
