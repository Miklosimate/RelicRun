'use strict'
const store={get:k=>{try{return sessionStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{v?sessionStorage.setItem(k,v):sessionStorage.removeItem(k)}catch{}}}
const scene=Scene($('c'))
let key=store.get('key'),s=null,source=null,path=null
async function post(m){
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...m,key})})
  const body=await r.json()
  if(!r.ok)throw Object.assign(Error(body.error),{status:r.status})
  return body
}
function quit(why=''){
  key=null;s=null;store.set('key',null);source?.close();scene.show(null)
  for(const id of ['score','lobby'])$(id).hidden=true
  $('join').hidden=false;set($('note'),why);set($('big'),'');set($('tip'),'')
}
function connect(){
  source?.close()
  source=new EventSource('/events?t='+encodeURIComponent(key))
  source.onmessage=e=>show(JSON.parse(e.data))
  source.addEventListener('removed',()=>quit('You were away too long. Join again.'))
}
// ---------- Screen ----------
const kicks=()=>s&&s.phase==='play'&&s.you.slot===s.game.kicker
const keeps=()=>s&&s.phase==='play'&&s.you.slot===1-s.game.kicker
let was=''
function show(next){
  s=next
  const g=s.game,you=s.you,foe=you.slot<0?null:s.seats[1-you.slot]
  scoreboard(s);scene.show(g)
  if(you.slot>=0)noises(g)
  $('join').hidden=true;$('score').hidden=s.phase==='lobby'
  $('lobby').hidden=s.phase!=='lobby'
  const ready=you.slot>=0&&s.seats[you.slot].ready
  set($('say'),you.slot<0?`You are number ${you.line} in line.`:!foe?'Waiting for somebody to play against.':ready?`Waiting for ${foe.name}…`:`You play ${foe.name}.`)
  $('ready').hidden=!foe||ready;$('bot').hidden=!you.alone
  $('big').className=g&&g.result||''
  set($('big'),s.phase==='over'?(you.slot===s.winner?'You win!':you.slot>=0?'You lose.':(s.seats[s.winner]?.name||'Somebody')+' wins!'):g&&g.phase==='result'?WORDS[g.result]:'')
  timer(g);tip()
  if(!g||!['aim','run'].includes(g.phase))scene.mark(null)
  const beat=g?g.phase+g.kicker:''
  if(beat!==was&&you.slot>=0){was=beat;if(g?.phase==='aim'&&kicks())navigator.vibrate?.(40);if(g?.phase==='result')navigator.vibrate?.(g.result==='goal'?[60,40,60]:120)}
}
function tip(){
  const g=s?.game,you=s?.you,mine=g&&s.phase==='play'&&g.phase==='aim'&&you.slot>=0&&!g.chosen[you.slot]
  $('tip').classList.toggle('now',!!mine)
  set($('tip'),!g||s.phase!=='play'?'':you.slot<0?`Number ${you.line} in line`
    :g.phase==='set'?(kicks()?'You kick':'You keep goal')
    :mine?(kicks()?'Swipe up to shoot':'Swipe to dive')+' · '+seconds()
    :g.phase==='aim'?`Waiting for ${s.seats[1-you.slot]?.name}…`:'')
}
setInterval(tip,200)
// ---------- Swiping ----------
const canvas=$('c')
const point=e=>({x:e.clientX,y:e.clientY,t:e.timeStamp})
canvas.addEventListener('pointerdown',e=>{
  Sound.on()
  if(path||!(kicks()||keeps()))return
  e.preventDefault();try{canvas.setPointerCapture(e.pointerId)}catch{}
  path=[point(e)];path.id=e.pointerId;scene.finger(path)
})
canvas.addEventListener('pointermove',e=>{
  if(!path||e.pointerId!==path.id)return
  const all=e.getCoalescedEvents?.()||[]
  path.push(...(all.length?all:[e]).map(point))
})
function release(e){
  if(!path||e.pointerId!==path.id)return
  const done=path;path=null
  setTimeout(()=>{if(!path)scene.finger(null)},250)
  if(e.type==='pointercancel')return
  const g=s?.game
  if(g?.phase!=='aim'||g.chosen[s.you.slot])return
  let m=null
  if(kicks()){const x=Swipe.shot(done,scene.view());if(x)m={op:'shoot',...x}}
  else if(keeps()){const x=Swipe.dive(done,scene.view());if(x)m={op:'dive',...x}}
  if(!m)return
  navigator.vibrate?.(20);scene.mark(m);post(m).then(r=>{if(!r.counted)scene.mark(null)},failed)
}
canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release)
function failed(e){if(e.status===403)quit('You were away too long. Join again.')}
// ---------- Buttons ----------
$('join').onsubmit=async e=>{
  e.preventDefault();Sound.on()
  try{
    const name=$('name').value.trim()
    key=(await post({op:'join',name})).key
    store.set('key',key);store.set('name',name);$('name').blur();set($('note'),'');connect()
  }catch(err){set($('note'),err.message||'The server did not answer.')}
}
$('ready').onclick=()=>{Sound.on();post({op:'ready'}).catch(failed)}
$('bot').onclick=()=>{Sound.on();post({op:'bot'}).catch(e=>set($('say'),e.message))}
setInterval(()=>{if(key)post({op:'ping'}).catch(failed)},2000)
// Phones drop the connection while they sleep.
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&key){post({op:'ping'}).catch(failed);if(source?.readyState===2)connect()}})
document.addEventListener('contextmenu',e=>{if(e.target.tagName!=='INPUT')e.preventDefault()})
$('name').value=store.get('name')||''
if(key)connect()
;(function loop(now){scene.draw(now);requestAnimationFrame(loop)})()
