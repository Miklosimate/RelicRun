
'use strict'
const $=q=>document.querySelector(q)
const {icon,avatar,frame,item,logo,colors,species,names}=Art
const offline=location.protocol==='file:'||window.PRACTICE
const admin=offline||location.pathname==='/host'
let projectorOnly=location.pathname==='/board',phone=!admin&&!projectorOnly
const stage=$('#root'),overlay=$('#overlay')
const types={verdict:'Another team decides',ttt:'Tic-tac-toe',penalty:'Penalty shootout',choose:'Defender’s choice',text:'Short answer',quiz:'Knowledge quiz',rps:'Rock · Paper · Scissors',math:'Mental math',history:'History',estimate:'Closest guess',physical:'In the room',charades:'Charades · team race'}
const esc=x=>String(x??'').replace(/[<>"&']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const art=(t,n=30)=>frame(item(t),n)
const btn=(a,t,cls='',attrs='')=>`<button type="button" class="${cls}" data-do="${a}" ${attrs}>${t}</button>`
const ib=(a,i,title,cls='')=>btn(a,icon(i),`square ${cls}`,`aria-label="${title}" title="${title}"`)
const opt=(v,txt,sel)=>`<option value="${esc(v)}" ${sel===v?'selected':''}>${esc(txt)}</option>`
const picklist=(name,rows,v)=>`<select name="${name}">${rows.map(([k,t])=>opt(k,t,v)).join('')}</select>`
const storage={get(k){try{return localStorage.getItem('rr:'+k)}catch{}},set(k,v){try{localStorage.setItem('rr:'+k,v)}catch{}}}
const languageKey='language-'+(offline?'practice':phone?'phone':admin?'host':'board')
let language=storage.get(languageKey)==='hu'?'hu':'en',dismissed=null
const localize=(en,hu)=>language==='hu'?hu??en:en
const tr=k=>language==='hu'&&Object.hasOwn(Hungarian,k)?Hungarian[k]:k
const gateHint=i=>localize(' via '+Hex.gates[i]+' portal',' · kapu · '+Hex.gatesHU[i])
// These players choose how far to go.
const fast=p=>!!(p?.boost||p?.chariot)
const boostName=v=>v==='dash'?localize('Dash','Roham'):v
const eventText=e=>localize(e?.text,e?.hu)
function message(text){
  if(language!=='hu')return text
  const row=/^Row (\d+) — (.+)$/.exec(text)
  if(row)return row[1]+'. sor — '+tr(row[2])
  const file=/^(.+\.(?:xlsx|csv|tsv)) — (.+)$/i.exec(text)
  if(file)return file[1]+' — '+message(file[2])
  const missing=/^Answer missing for (.*)\. Uncheck it or choose another row\.$/.exec(text)
  if(missing)return 'Hiányzó válasz · '+missing[1]+'. Hagyd ki, vagy válassz másik sort!'
  if(text?.includes('JSON'))return 'Hibás JSON-fájl. Ellenőrizd a formátumot!'
  return tr(text)
}
function languageMenu(){
  return `<select name="language" class="language" aria-label="Language / Nyelv">${opt('en','English',language)}${opt('hu','Magyar',language)}</select>`
}
function changeLanguage(value){
  const nick=$('#join [name=name]')?.value,teamChoice=$('#join [name=team]')?.value
  language=value==='hu'?'hu':'en'
  storage.set(languageKey,language)
  render()
  if(sheet==='bank')showBank()
  if(sheet==='review')showReview()
  if(nick!=null)$('#join [name=name]').value=nick
  if(teamChoice!=null)$('#join [name=team]').value=teamChoice
}
let s,practice,storedAsked,key=phone?storage.get('seat')||'':'',source,previous={},deadline=0,localSeat,selected,mode='move',sheet='',busy=false,muted=true,audioCtx,selectedDuel=null
let libraryDraft=null,bankIndex=0,importName=null
let laneDir=null,enabledDraft,sumsDraft,spotlightUntil=0,spotlightTimer,revealTimer,dismissedDuel=null
let inspect=null,portraitDraft=null,importDraft=null,pendingImport=null,languageTarget='',profileId=null
const duelDeadlines=new Map()
let pressing=false,renderPending=null,pressTimer
const person=(p,size)=>avatar(p.avatar,p.team,size,p.photo)
let connection='Connecting…',walls,historyStack=[],paint,formAvatar=0,bankDraft,urlIndex=0,phoneMap=false,helpTimer,answerDraft='',lastTurn,lastDuel
const player=id=>s.p.find(p=>p.id===id)
const team=i=>s.cfg.teams?localize(Hex.teams,Hex.teamsHU)[i]:playerByTeam(i)?.name||`${localize('Seat','Játékos')} ${i+1}`
const playerByTeam=i=>s.p.find(p=>p.team===i)
const teamText=i=>'<span class="teamName" style="--team:'+colors[i]+'">'+esc(team(i))+'</span>'
const activeLabel=()=>teamText(s.active)
const contestName=key=>esc(s.categoryNames?.[key]??tr(types[key]))
const goal=()=>s.cfg.goal==='hunt'?tr('Relic Hunt'):tr('Treasure Run')
const who=()=>{
  if(phone)return player(s.me)
  if(projectorOnly)return null
  const local=s.p.filter(p=>p.kind==='local'),duels=s.duels||[]
  const eligible=local.filter(p=>{
    const d=duels.find(x=>[x.a,x.b].includes(p.id))
    return d?(d.type==='choose'?d.b===p.id:d.type==='ttt'?d.next===p.id:!d.locked.includes(p.id)):
      p.team===s.active&&!p.done
  })
  const ready=eligible.filter(p=>!duels.some(d=>[d.a,d.b].includes(p.id)))
  return eligible.find(p=>p.id===localSeat)||ready[0]||eligible[0]||local.find(p=>p.id===localSeat)||local[0]
}
function duelActor(d){
  if(!d)return null
  const p=d.type==='choose'?player(d.b):d.type==='ttt'?player(d.next):
    [d.a,d.b].map(player).find(x=>x.kind==='local'&&!x.auto&&!d.locked.includes(x.id))
  return p?.kind==='local'?p:null
}
function toast(text){
  clearTimeout(helpTimer)
  $('#toast').textContent=message(text);$('#toast').className='show'
  helpTimer=setTimeout(()=>$('#toast').className='',4000)
}
function sound(kind){
  if(!audioCtx||muted)return
  const tones=kind==='win'?[392,494,587,784,988]:kind==='pickup'?[620,830,1046]:kind==='duel'?[293,246]:[440]
  tones.forEach((f,i)=>{
    const o=audioCtx.createOscillator(),v=audioCtx.createGain(),t=audioCtx.currentTime+i*.095
    o.frequency.value=f;v.gain.setValueAtTime(.052,t);v.gain.exponentialRampToValueAtTime(.001,t+.22)
    o.connect(v);v.connect(audioCtx.destination);o.start(t);o.stop(t+.22)
  })
}
// On lost Wi-Fi a request can hang for minutes and block every later tap, so phones give up early.
// Joining is the exception: the server may already have made the seat.
async function post(m){
  const stop=phone&&m.op!=='join'&&typeof AbortController==='function'?new AbortController():null
  const timer=stop&&setTimeout(()=>stop.abort(),8000)
  try{
    const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,m}),signal:stop?.signal})
    return {ok:response.ok,reply:await response.json()}
  }catch(e){throw e.name==='AbortError'?Error('Connection lost. Try again!'):e}
  finally{clearTimeout(timer)}
}
// The server says which update is the latest. If it does not arrive, the live connection is dead: open a new one.
function checkStream(reply){
  if(reply.rev===undefined)return
  const old=source
  setTimeout(()=>{if(source===old&&(s?.session!==reply.session||s.rev<reply.rev))connect()},1500)
}
async function ping(){
  if(!key||!s?.me)return
  try{checkStream((await post({op:'ping'})).reply)}catch{}
}
async function send(m){
  if(busy)return false
  busy=true
  try{
    if(offline){
      if(m.as)practice.act(m.as,m)
      else practice.admin(m)
      receive(JSON.parse(JSON.stringify(practice.view(null,true))))
    }else{
      const {ok,reply}=await post(m)
      if(!ok)throw Error(reply.error)
      if(reply.snapshot)receive(reply.snapshot)
      if(reply.key){key=reply.key;storage.set('seat',key);connect()}
      else if(phone)checkStream(reply)
    }
    return true
  }catch(e){toast(e.message);return false}
  finally{busy=false}
}
function connect(){
  source?.close()
  source=new EventSource('/events'+(key?'?t='+encodeURIComponent(key):projectorOnly?'?board=1':''))
  source.onmessage=ev=>{connection='';receive(JSON.parse(ev.data))}
  source.addEventListener('removed',ev=>{
    source.close();key=''
    if(admin){location.reload();return}
    storage.set('seat','');connect()
    if(JSON.parse(ev.data||'{}').declined)toast(localize('The host did not let you in this time.','A játékvezető most nem engedett be.'))
  })
  source.onerror=()=>{connection='Reconnecting…';if($('#network'))$('#network').textContent=tr(connection)}
}
const joinable=x=>x.phase==='lobby'||x.phase==='play'&&x.cfg.teams>0&&x.cfg.lateJoin!=='no'
// Update the open join form in place, so a crowd arriving never clears someone's typing.
function refreshJoinForm(){
  if($('#joinedCount'))$('#joinedCount').textContent=joinedText()
  const pickTeam=$('#join [name=team]'),slot=$('#joinTeam')
  const fields=teamField()
  // Leave an open team list alone unless its contents changed.
  if(slot&&slot.drawn!==fields){slot.drawn=fields;const value=pickTeam?.value;slot.innerHTML=fields;if(value!=null&&+value<s.map.bases.length&&$('#join [name=team]'))$('#join [name=team]').value=value}
  if($('#returning'))$('#returning').innerHTML=returningSeats()
}
const joinedText=()=>`${s.p.length} / ${Hex.maxPlayers} ${tr('joined')}`
function receive(packet){
  if(practice&&practice.asked!==storedAsked){storedAsked=practice.asked;storage.set('asked',JSON.stringify([...storedAsked]))}
  if(s?.rev>packet.rev&&s.session===packet.session)return
  const before=s,oldActor=s&&who()?.id
  for(const p of packet.p)if(p.photo===true)p.photo=before?.p.find(x=>x.id===p.id&&x.photoRev===p.photoRev)?.photo||null
  if(before?.session!==packet.session||packet.phase==='lobby'){
    dismissed=dismissedDuel=null;spotlightUntil=0;clearTimeout(spotlightTimer)
  }
  s=packet
  duelDeadlines.clear()
  for(const d of packet.duels||[])duelDeadlines.set(d.id,Date.now()+d.ms)
  clearTimeout(revealTimer)
  for(const r of s.reveals||[])r.until=Date.now()+r.ms
  if(!s.paused)nextReveal()
  if(projectorOnly&&((s.duels||[]).length||revealing().length)&&sheet)closePanel()
  if(projectorOnly&&before&&before.session===s.session&&s.outcome&&s.outcome.id!==before.outcome?.id&&!s.duel){
    spotlightUntil=Date.now()+5000
    clearTimeout(spotlightTimer)
    spotlightTimer=setTimeout(()=>{spotlightUntil=0;if(projectorOnly)render()},5000)
  }
  if(oldActor!==who()?.id){answerDraft='';laneDir=null;selected=null}
  if(inspect&&(!player(inspect)||player(inspect).done||player(inspect).team!==s.active||s.phase!=='play'||(s.duels||[]).some(d=>[d.a,d.b].includes(inspect))||s.paused))inspect=null
  if(s.turn!==lastTurn||s.duel?.id!==lastDuel){
    selected=null;inspect=null;laneDir=null;mode='move';answerDraft=''
    lastTurn=s.turn;lastDuel=s.duel?.id
  }
  if(laneDir!=null&&!(s.actions[who()?.id]||[]).some(a=>a.op==='move'&&a.d===laneDir))laneDir=null
  if(before?.phase!==s.phase){closePanel();phoneMap=false}
  if(profileId&&(!player(profileId)||(s.duels||[]).some(d=>[d.a,d.b].includes(profileId))))closePanel()
  if(s.log[0]&&before&&before.log[0]?.n!==s.log[0].n)sound(s.log[0].kind)
  const asking=admin&&!projectorOnly&&before?.requests&&(s.requests||[]).filter(r=>!before.requests.some(x=>x.id===r.id))
  if(asking?.length){sound('duel');toast(localize(asking[0].name+' wants to join the game.',asking[0].name+' szeretne beszállni a játékba.'))}
  if(sheet==='setup'&&before&&s.phase==='lobby'&&rosterKey(before)!==rosterKey(s))rosterChanged(before)
  deadline=Date.now()+s.ms
  // Replacing a button between press and release would lose the click, so the redraw waits.
  if(pressing)renderPending??={before}
  else redraw(before)
  previous=Object.fromEntries(s.p.map(p=>[p.id,p.at]))
}
// Correct answers that are on every screen right now.
const revealing=()=>(s.reveals||[]).filter(r=>s.paused||r.until===undefined||r.until>Date.now())
const waiting=d=>d.held&&revealing().length>0
function nextReveal(){
  const ends=revealing().map(r=>r.until)
  if(ends.length)revealTimer=setTimeout(()=>{
    if(pressing)renderPending??={before:s}
    else redraw(s)
    nextReveal()
  },Math.max(20,Math.min(...ends)-Date.now()+20))
}
function redraw(before){
  if(sheet==='seats')seats()
  if((phone&&!s.me)||sheet==='local'||sheet==='profile'){
    if(avatarTaken(formAvatar)&&!profileId)formAvatar=firstAvailable()
    if($('.picker')){$('.picker').outerHTML=avatarPicker();$('#character').textContent=portraitDraft?tr('Photo'):tr(species[formAvatar])}
  }
  if(before?.cfg.requirePhotos!==s.cfg.requirePhotos&&$('#appearanceFields'))$('#appearanceFields').outerHTML=appearanceForm()
  if(phone&&!s.me&&!s.pending&&$('#join')&&joinable(s)&&before&&joinable(before)){refreshJoinForm();return}
  render()
  if(phone&&revealing().some(r=>!before?.reveals?.some(x=>x.id===r.id)))$('.reveal')?.scrollIntoView?.({block:'nearest'})
  else if(phone&&s.outcome&&!s.duel&&[s.outcome.a,s.outcome.b].includes(s.me)&&s.outcome.id!==before?.outcome?.id){
    $('.review')?.scrollIntoView?.({block:'nearest'})
  }
}
function brand(){
  return `<div class="brand">${logo}<span>RELIC <b>RUN</b></span></div>`
}
function header(){
  const lobby=s.phase==='lobby'
  return `<header>${brand()}${admin&&!projectorOnly?`<nav>${btn('room',icon('home')+tr('Game room'),'on')}${btn('setup',icon('gear')+tr('Setup'))}${btn('bank',icon('swords')+tr('Challenges'),'',lobby?'':'disabled')}</nav>`:''}
  <div class="tools">${languageMenu()}${offline?`<span class="practice">${tr('Practice')}</span>`:''}<small id="network">${esc(tr(connection))}</small>${ib('help','help',tr('How to play'),'quiet')}${ib('audio',muted?'mute':'sound',muted?tr('Turn sound on'):tr('Mute sound'),'quiet')}${projectorOnly?ib('fullscreen','expand',tr('Full screen')):btn('project',icon('tv')+tr('Projector'),'outline')}${offline&&projectorOnly?ib('back','back',tr('Back to controls')):''}</div></header>`
}
function settingsLine(){
  return `<div class="spread rules"><div>${art(s.cfg.goal==='hunt'?0:'chest',40)}<div><strong>${goal()}</strong><small>${s.cfg.teams?s.cfg.teams+localize(' teams',' csapat'):tr('Free-for-all')} · ${s.cfg.goal==='hunt'?s.cfg.count+localize(' relics',' ereklye'):tr('Bring it home')} · ${s.cfg.seconds?s.cfg.seconds+localize('s',' mp'):tr('Untimed')}</small></div></div></div>`
}
const hostPage=()=>admin&&!projectorOnly
// Two steps when the host shares the Wi-Fi: first the network, then the game.
function qr(large=false){
  if(offline)return ''
  if(urlIndex>=s.urls.length)urlIndex=0
  if(!s.urls.length)return `<p>${tr('No LAN address. Connect the Mac to Wi-Fi and restart.')}</p>`
  const url=s.urls[urlIndex]||s.urls[0],wifi=s.wifi?.show?s.wifi:null
  const code=(src,alt)=>`<button type="button" data-do="qr" class="qr" aria-label="${tr('Enlarge join code')}"><img src="${esc(src)}" alt="${alt}"></button>`
  const network=!wifi?'':`<div class="joinBox wifiBox ${large?'large':''}">${code('/wifi.svg?v='+wifi.id,localize('Wi-Fi QR code','Wi-Fi QR-kód'))}<div><strong>1. ${localize('Join the Wi-Fi','Wi-Fi hálózat')}</strong>
    <small>${localize('Network','Hálózat')}</small><b class="wifiText">${esc(wifi.name)}</b>${wifi.password?`<small>${localize('Password','Jelszó')}</small><b class="wifiText">${esc(wifi.password)}</b>`:`<small>${localize('No password needed','Nem kell jelszó')}</small>`}</div></div>`
  return `<div class="joinCodes ${wifi?'both':''}">${network}<div class="joinBox ${large?'large':''}">${code('/qr.svg?i='+urlIndex+'&u='+encodeURIComponent(url),tr('Join QR'))}<div><strong>${wifi?'2. '+localize('Join the game','Lépj be a játékba'):tr('Scan to join')}</strong>${wifi?'':`<small>${tr('Use the same Wi-Fi')}</small>`}${btn('copy',url.replace(/^http:\/\//,'').replace(/\/$/,'')+icon('copy',15),'copy')}${s.urls.length>1&&hostPage()?btn('address',tr('Change network'),'text'):''}</div></div></div>`
}
const wifiButton=()=>offline||!hostPage()?'':btn('wifi',icon('wifi',16)+' '+(s.wifi?localize('Edit Wi-Fi','Wi-Fi módosítása'):localize('Show Wi-Fi password','Wi-Fi jelszó megjelenítése')),'text')
// Latecomers scan the host's screen, so the projector can stay on the board.
function lateJoinCard(){
  if(offline||!hostPage())return ''
  const open=storage.get('joinCard')!=='closed'
  return `<section class="lateCard"><div class="spread"><b>${localize('Late joiners','Később érkezők')}</b><span>${open?wifiButton():''}${btn('joinCard',open?localize('Hide','Elrejtés'):icon('plus',15)+' '+localize('Show QR code','QR-kód mutatása'),'text',`aria-expanded="${open}"`)}</span></div>
    ${open?`${joinable(s)?'':`<small>${s.cfg.teams?localize('New players cannot join this match. Players who lost their connection can return.','Ebbe a játékba már nem lehet belépni. Aki kiesett, visszatérhet.'):localize('New players can join in the next lobby. Players who lost their connection can return.','Új játékosok a következő előszobában léphetnek be. Aki kiesett, visszatérhet.')}</small>`}${qr()}`:''}</section>`
}
function wifiSettings(){
  sheet='wifi'
  const w=s.wifi||{name:'',password:'',show:true}
  modal(localize('Wi-Fi for players','Wi-Fi a játékosoknak'),`<form id="wifiForm">
    <p>${localize('Players scan one code to join the Wi-Fi and a second one to join the game.','A játékosok az első kóddal a Wi-Fihez, a másodikkal a játékhoz csatlakoznak.')}</p>
    <label>${localize('Network name','Hálózat neve')}<input name="name" maxlength="32" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(w.name)}"></label>
    <label>${localize('Password (empty = open network)','Jelszó (üres = nyílt hálózat)')}<input name="password" maxlength="63" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(w.password)}"></label>
    <label class="check"><input type="checkbox" name="show" ${w.show?'checked':''}>${localize('Show it beside the join code','Megjelenítés a belépőkód mellett')}</label>
    <small>${localize('Everyone who sees this page or the lobby on the projector can read the password. A guest network is the safest choice. It is saved on this Mac only. Clear the name to delete it.','A jelszót mindenki elolvashatja, aki látja ezt az oldalt vagy a kivetített előszobát. A legbiztonságosabb egy vendéghálózat. Csak ezen a Macen tároljuk. A név törlésével eltávolítod.')}</small>
    <button class="primary wide">${icon('tick')} ${localize('Save','Mentés')}</button></form>`)
}
function rosterRow(p,edit=false){
  const playing=s.phase==='play',turn=playing&&p.team===s.active
  return `<div class="row ${turn?'current':''}" style="--team:${colors[p.team]}">${person(p,40)}
    <div class="name"><b>${esc(p.name)}</b><small>${s.cfg.requirePhotos&&p.kind!=='bot'&&!p.photo?tr('Photo required'):p.kind==='bot'?tr('Bot'):p.kind==='local'?tr('On this Mac'):p.auto?tr('Auto'):p.online?tr('Connected'):tr('Offline')}</small></div>
    ${edit&&s.cfg.teams?`<select aria-label="${tr('Team for')} ${esc(p.name)}" data-team="${p.id}" style="color:${colors[p.team]}">${s.map.bases.map((_,i)=>opt(i,team(i),p.team)).join('')}</select>`:s.cfg.teams?teamText(p.team):''}
    ${edit&&p.kind==='local'?ib('profile:'+p.id,'edit',tr('Edit profile for')+' '+esc(p.name),'quiet'):''}
    ${edit?ib('remove:'+p.id,'close',tr('Remove')+' '+esc(p.name),'quiet'):p.bow||fast(p)?(p.chariot?art('chariot',28):'')+(p.bow?art('bow',28):p.boost?`<b>${boostName(p.boost)}</b>`:''):turn&&p.done?icon('tick'):''}</div>`
}
function lobbyTeam(t){
  const members=s.p.filter(p=>p.team===t)
  return `<section class="lobbyTeam" data-team="${t}" data-count="${members.length}" aria-label="${esc(team(t))}: ${members.length}" style="--team:${colors[t]}">
    <div class="lobbyTeamHead"><b>${teamText(t)}</b><span>${members.length}</span></div>
    ${members.length?members.map(p=>`<div class="lobbyPlayer">${person(p,36)}<div class="name"><b>${esc(p.name)}</b><small>${p.kind==='bot'?tr('Bot'):p.kind==='local'?tr('On this Mac'):p.online?tr('Connected'):tr('Offline')}</small></div></div>`).join(''):`<small class="lobbyEmpty">${localize('Waiting for players','Játékosokra vár')}</small>`}
  </section>`
}
function lobbyPanel(){
  const num=s.p.length,missingPhotos=s.cfg.requirePhotos?s.p.filter(p=>p.kind!=='bot'&&!p.photo):[]
  const roster=s.cfg.teams?
    `<div class="lobbyTeams">${s.map.bases.map((_,t)=>lobbyTeam(t)).join('')}</div>`:
    `<div class="list">${num?s.p.map(p=>rosterRow(p)).join(''):`<div class="empty"><div class="buddies">${[3,0,1].map((v,i)=>avatar(v,i,58)).join('')}</div><b>${tr('Waiting for players')}</b><small>${tr('Join by phone or add bots to play.')}</small></div>`}</div>`
  return `<div class="spread"><h2>${tr('Game lobby')}</h2><span class="live"><i></i>${offline?tr('Local'):num===Hex.maxPlayers?tr('Full'):tr('Open')}</span></div>
    <div class="lobbyGrid"><section class="lobbyConnect">${qr(projectorOnly)}${wifiButton()}${settingsLine()}
    ${s.map.assisted&&s.mapReady?`<small class="trip">`+tr('Assisted round trips')+' · '+s.map.costs.map((n,i)=>esc(team(i))+' '+n).join('  /  ')+localize(' turns',' kör')+'</small>':''}</section><section class="lobbyRoster">
    <div class="spread"><h3>${icon('users')}${tr('Players')} <span>${num} / ${Hex.maxPlayers}</span></h3>${s.cfg.teams?`<small class="teamMode" aria-label="${s.autoTeams!==false?localize('Automatic team sizing','Automatikus csapatbeosztás'):localize('Manual team assignments','Kézi csapatbeosztás')}">${s.autoTeams!==false?localize('Auto','Automatikus'):localize('Manual','Kézi')}</small>`:''}${!projectorOnly?btn('seats',num?tr('Manage'):tr('Add player')+' '+icon('plus',15),'text'):''}</div>
    ${roster}
    ${missingPhotos.length?`<small class="warn">${tr('Every human player needs a photo before starting.')} ${missingPhotos.map(p=>esc(p.name)).join(', ')}</small>`:''}
    ${!projectorOnly?`<div class="foot">${num<Hex.maxPlayers?btn('bot',icon('bot')+' '+tr('Add bot'),'wide soft'):''}${num>=2?btn('generate',s.mapReady?tr('Regenerate map'):tr('Set up map'),'wide soft'):''}${btn(num?'start':'demo',icon('play',20)+(num?tr('Start game'):tr('Play demo')),'primary wide',num===1||missingPhotos.length||!num&&s.cfg.requirePhotos?'disabled':'')}</div>`:''}</section></div>`
}
function bag(t){
  if(s.cfg.goal==='vault')return s.carrier&&player(s.carrier)?.team===t?art('chest',35)+' '+tr('Carrying'):tr('Find the chest')
  return `<div class="bag">${s.map.sites.map((_,i)=>`<span class="${s.bags[t].includes(i)?tr('collected'):'missing'}" role="img" aria-label="${tr(names[i])} ${s.bags[t].includes(i)?tr('collected'):tr('needed')}" title="${tr(names[i])} · ${s.bags[t].includes(i)?tr('collected'):tr('needed')}">${art(i,31)}</span>`).join('')}</div>`
}

function scoreboard(){
  const pin=s.phase==='play'&&!s.paused&&!s.tactics&&!phone
  return `<div class="score ${!s.cfg.teams&&s.p.length>6?'compact':''}">
    ${pin&&s.cfg.teams?`<small class="inspectHelp">${inspect?btn('unpin',tr('Show team moves')+' '+icon('close',14),'text'):tr('Select a ready player to see their exits.')}</small>`:''}
    ${s.order.map(t=>{
      const ps=s.p.filter(p=>p.team===t)
      return `<section style="--team:${colors[t]}" class="${s.active===t?'current':''}"><div class="spread"><b>${teamText(t)}</b>${bag(t)}</div>
        <div class="members">${ps.map(p=>{
          const content=`${person(p,34)}<span>${esc(p.name)}${!p.online?localize(' • off',' • offline'):''}</span>${p.chariot?art('chariot',24):''}${p.bow?art('bow',24):p.boost?' '+boostName(p.boost):''}`
          return pin&&s.cfg.teams&&s.active===t&&!p.done?btn('pin:'+p.id,content,'member'+(inspect===p.id?' pinned':''),`aria-pressed="${inspect===p.id}"`):`<div class="${p.done?'spent':''}">${content}${p.done?icon('tick',15):''}</div>`
        }).join('')}</div></section>`
    }).join('')}</div>`
}

function clock(ms,id){
  const until=id!=null?duelDeadlines.get(id):null
  const timer=ms===undefined?'':`data-ms="${ms}" data-until="${until??Date.now()+ms}"`
  return `<span class="clock">${icon('clock',18)}<span data-clock ${timer}></span></span>`
}
function updateClock(){
  if(!s)return
  document.querySelectorAll('[data-clock]').forEach(n=>{
    const snapshot=n.dataset.ms===undefined?s.ms:Number(n.dataset.ms)
    const until=n.dataset.until===undefined?deadline:Number(n.dataset.until)
    const val=snapshot===null?'∞':Math.max(0,Math.ceil((s.paused?snapshot:until-Date.now())/1000))
    n.textContent=val==='∞'?val:val+localize('s',' mp');n.style.color=val<=5?'#ff8b79':''
  })
}

const answerText=v=>esc(typeof v==='number'&&language==='hu'?String(v).replace('.',','):v)
const revealTitle=r=>r.winner?esc(player(r.winner)?.name)+' '+tr('wins!'):r.next==='verdict'?verdictTitle(r):
  r.next==='rps'?(r.tiebreak==='bothWrong'?localize('Both answers were wrong','Mindkét válasz hibás'):tr('Tie'))+'.':localize('No winner','Nincs győztes')
const revealNext=r=>r.next==='rps'?localize('Rock, paper, scissors decides the winner.','Kő, papír, olló dönti el a győztest.'):''
// Pages are rebuilt while the bar runs, so it always starts from the time that is left.
const revealBar=r=>`<div class="returnProgress" aria-hidden="true" style="animation-duration:${r.span}ms;animation-delay:${Math.round((r.until===undefined?r.ms:r.until-Date.now())-r.span)}ms${s.paused?';animation-play-state:paused':''}"></div>`
function revealCard(r){
  const own=s.result?.id===r.id?s.result.own:null,given=own&&localize(own.given,own.givenHU)
  return `<section class="review reveal" role="status">
    <div class="spread"><small>${contestName(r.category||r.type)}</small>${own&&r.winner?`<b>${tr(own.id===r.winner?'You won':'You lost')}</b>`:''}</div>
    <div class="asked">${esc(localize(r.prompt,r.promptHU))}</div>
    <div class="solution"><small>${tr('Correct answer')}</small><strong>${answerText(localize(r.correct,r.correctHU))}</strong></div>
    ${own?`<div class="submission ${own.right?'right':'miss'}"><small>${tr('Your answer')}${given!=null?' · '+tr(own.right?'Correct':'Incorrect'):''}</small><strong>${given==null?tr('No answer'):answerText(given)}</strong></div>`:''}
    ${r.next?`<div class="asked"><b>${revealTitle(r)}</b> ${revealNext(r)}</div>`:outcomeSummary(r)}${revealBar(r)}</section>`
}
// Keep the solution in reach until the player dismisses it or finishes another question.
function resultCard(){
  const r=s.result
  if(!r||dismissed===r.id)return ''
  const answers=projectorOnly?[]:r.own?[r.own]:r.local||[]
  const title=!r.winner?tr(r.expired?'Time expired':'Tie'):r.own?tr(r.own.id===r.winner?'You won':'You lost'):tr('Question result')
  return `<section class="review" role="status">
    <div class="spread"><b>${r.own?localize('Last question','Legutóbbi kérdés')+' · ':''}${title}${r.expired&&r.winner?' · '+tr('Time expired'):''}</b>${ib('dismiss','close',tr('Dismiss result'),'quiet')}</div>
    ${s.outcome?.id===r.id?outcomeSummary(s.outcome):''}
    <div class="asked">${esc(localize(r.prompt,r.promptHU))}</div>
    <div class="solution"><small>${tr('Correct answer')}</small><strong>${answerText(localize(r.correct,r.correctHU))}</strong></div>
    ${answers.map(a=>{
      const label=r.own?tr('Your answer'):esc(player(a.id)?.name)
      const given=localize(a.given,a.givenHU)
      const detail=a.right?tr('Correct'):a.error!=null?tr('Off by')+' '+answerText(a.error):tr('Incorrect')
      return `<div class="submission ${a.right?'right':'miss'}"><small>${label}${given!=null?' · '+detail:''}</small><strong>${given==null?tr('No answer'):answerText(given)}</strong></div>`
    }).join('')}
  </section>`
}
function outcomeSummary(o){
  const victor=player(o.winner),defeated=player(o.loser)
  return `<div class="verdict" style="--champ:${victor?colors[victor.team]:'#ffce64'}">
    ${victor?person(victor,46):icon('swords',32)}
    <div><b>${victor?esc(victor.name)+' '+tr('wins!'):localize('No winner','Nincs győztes')}</b>
      <span>${esc(eventText(o))}</span>
      <small>${defeated?esc(defeated.name)+localize(' returns to base.',' visszakerül a rajthoz.'):localize('Both stay put.','Mindketten a helyükön maradnak.')}</small></div>
  </div>`
}
function recentDuel(){
  const o=s.outcome,r=s.result
  if(!o)return resultCard()
  if(r?.id===o.id)return resultCard()
  const notice=dismissedDuel===o.id?'':`<section class="review lastDuel" role="status">
    <div class="spread"><small>${localize('Last duel','Legutóbbi párbaj')} · ${contestName(o.category||o.type)}</small>${ib('dismissDuel','close',tr('Dismiss result'),'quiet')}</div>
    ${outcomeSummary(o)}</section>`
  const prior=r?.own&&r.id!==dismissed?`<details class="past"><summary>${localize('My previous answer','Az előző válaszom')}</summary>${resultCard()}</details>`:''
  return notice+prior
}
function fallbackMessage(d){
  if(!d.fallback)return localize('When time expires, both players stay put.','Ha lejár az idő, mindketten a helyükön maradnak.')
  return localize('After the countdown','Az idő lejártakor')+' · '+contestName(d.fallback)
}
function projectedDuel(live=s.duel,shown=s.outcome){
  const d=live||shown,reveal=!live&&d.span?d:null
  const side=(id,attacking)=>{
    const p=player(id),locked=live?.locked.includes(id),done=live?.shootout&&live.shootout.phase!=='aim'
    let state=locked?tr('Locked in'):tr(attacking?'Attacker':'Defender')
    if(live&&d.shootout){
      const kicks=d.shootout.kicker===(attacking?0:1)
      if(d.shootout.phase!=='aim'||!locked)state=kicks?localize('Kicks','Rúg'):localize('Keeps goal','Véd')
    }
    if(!live&&!d.next)state=d.winner==null?localize('No move','Helyben marad'):d.winner===id?localize('Winner','Győztes'):localize('Back to base','Vissza a rajthoz')
    const hand=d.hands?tr(['Rock','Paper','Scissors'][d.hands[attacking?0:1]]):''
    return `<section class="fighter ${!live&&d.winner===id?'champion':''}" style="--team:${colors[p.team]}">
      <div class="fighterFace">${person(p,196)}</div>
      <h2>${esc(p.name)}</h2>${s.cfg.teams?teamText(p.team):''}
      <strong class="status ${locked&&!done?'locked':''}">${locked&&!done?icon('tick',22):''}${state}</strong>${hand?`<b class="hand">${hand}</b>`:''}
    </section>`
  }
  let center=''
  if(live){
    const choosing=d.type==='choose',rps=d.type==='rps'
    const question=choosing?player(d.b).name+' '+tr('is choosing the game'):rps?tr(d.prompt):localize(d.prompt,d.promptHU)
    const choices=localize(d.options,d.optionsHU)
    const previous=d.followup&&s.outcome
    const answer=previous&&s.result?.id===previous.id?localize(s.result.correct,s.result.correctHU):null
    center=`${previous?`<div class="showSolution"><b>${esc(player(previous.winner).name)} ${tr('wins!')}</b> ${esc(eventText(previous))}
      ${answer!=null?`<small>${tr('Correct answer')} · ${esc(answer)}</small>`:''}</div>`:''}
      ${tieNotice(d)}<div class="showQuestion ${question.length>96?'long':''}">${esc(question)}</div>
      ${choices?`<div class="showOptions ${choices.some(t=>t.length>36)?'long':''}">${choices.map((t,i)=>`<span><b>${'ABCD'[i]}</b>${esc(t)}</span>`).join('')}</div>`:''}
      <div class="showHint">${choosing?fallbackMessage(d):d.type==='physical'?localize('The host will judge.','A játékvezető dönt.'):d.type==='charades'?localize('Both teams race to guess. The host has the word.','Mindkét csapat versenyez. A szót a játékvezető látja.'):rps?localize('Matching hands tie — play again','Azonos jelek: döntetlen, új kör'):d.type==='estimate'?localize('Closest guess wins • Ties: rock, paper, scissors','A közelebbi tipp nyer • Döntetlennél: kő, papír, olló'):localize('Ties: rock, paper, scissors','Döntetlennél: kő, papír, olló')}</div>`
    if(d.tippedTeams&&s.cfg.crowd)center+=`<div class="crowdBar">${d.lastCall?`<b>${localize('Last chance for the other teams!','Utolsó esély a többi csapatnak!')}</b>`:localize('Every team can answer!','Minden csapat válaszolhat!')} ${d.tippedTeams.map(t=>`<span>${icon('tick',18)}${teamText(t)}</span>`).join('')}</div>`
    if(d.type==='verdict')center=`${solutionText(d)}<div class="showQuestion">${verdictTitle(d)}</div><div class="showHint">${localize('Votes','Szavazatok')} · ${d.voted} / ${d.judges}</div>`
    if(d.type==='ttt')center=ticBoard(d)
    if(d.shootout)center=kickBoard(d)
  }else if(reveal){
    const question=String(localize(d.prompt,d.promptHU))
    center=`<div class="showQuestion long">${esc(question)}</div>
      <div class="showSolution"><small>${tr('Correct answer')}</small><strong>${answerText(localize(d.correct,d.correctHU))}</strong></div>
      <div class="showReason"><b>${revealTitle(d)}</b> ${d.next?revealNext(d):esc(eventText(d))}</div>
      ${d.next?'':`<div class="showHint">${d.loser?esc(player(d.loser).name)+localize(' returns to base.',' visszakerül a rajthoz.'):localize('Both stay put.','Mindketten a helyükön maradnak.')}</div>`}`
  }else{
    const r=s.result?.id===d.id?s.result:null
    center=`<div class="showQuestion">${d.winner?esc(player(d.winner).name)+' '+tr('wins!'):localize('No winner','Nincs győztes')}</div>
      <div class="showReason">${esc(eventText(d))}</div>${d.type==='ttt'?ticBoard(d):''}${d.shootout?kickScore(d):''}
      ${r?`<div class="showSolution"><small>${tr('Correct answer')}</small><strong>${esc(localize(r.correct,r.correctHU))}</strong></div>`:''}
      <div class="showHint">${d.loser?esc(player(d.loser).name)+localize(' returns to base.',' visszakerül a rajthoz.'):localize('Both stay put.','Mindketten a helyükön maradnak.')}</div>`
  }
  return `<main class="showdown" style="--left:${colors[player(d.a).team]};--right:${colors[player(d.b).team]}">
    <div class="showHeading">${icon('swords',38)}${contestName(d.category||d.type)}${d.category?' · '+tr(types[d.type]):''}${live?(s.paused?`<b>${tr('Paused')}</b>`:`<span class="${live.shootout&&live.shootout.phase!=='aim'?'noClock':''}">${clock(live.ms,live.id)}</span>`):''}</div>
    <div class="showStage ${live?.shootout?'pitchStage':''}">${side(d.a,true)}<section class="showContent" role="status">${center}</section>${side(d.b,false)}</div>
    ${live?'':reveal?revealBar(d):`<div class="returnProgress" aria-hidden="true"></div>`}
  </main>`
}

function ticBoard(d,p=null){
  const canPlay=p&&!p.auto&&p.id===d.next&&!s.paused
  const status=d.next?esc(player(d.next).name)+localize(' to move',' következik'):''
  return `<section class="ticBoard"><p role="status">${d.retry==='draw'?localize('Draw — new round. ','Döntetlen — új kör. '):''}${status}${d.next?' · '+tr('Round')+' '+d.round:''}</p>
    <small>${esc(player(d.x).name)}: X · ${esc(player(d.x===d.a?d.b:d.a).name)}: O</small>
    <div class="ticGrid" aria-label="${tr('Tic-tac-toe')}">${d.grid.map((v,i)=>btn('tic:'+i,v===null?'':v===d.x?'X':'O','ticCell',`${canPlay&&v===null?'':'disabled'} aria-label="${localize('Row','Sor')} ${Math.floor(i/3)+1}, ${localize('column','oszlop')} ${i%3+1}: ${v===null?localize('empty','üres'):v===d.x?'X':'O'}"`)).join('')}</div></section>`
}

// ---------- Penalty shootout ----------
// The server decides; the scene in penalty/public draws. Pages are rebuilt with every packet, so each duel
// keeps one canvas that moves into the new page.
const pitches=new Map()
let swipe=null,kickLoop=false
function kickScore(d){
  const g=d.shootout
  return `<div class="kickScore">${[d.a,d.b].map((id,i)=>{
    const p=player(id),marks=g.marks[i],n=marks.filter(Boolean).length
    return `<div class="${g.phase&&g.kicker===i?'kicks':''}" style="--team:${colors[p.team]}" aria-label="${esc(p.name)}: ${n}"><b>${esc(p.name)}</b><span>${Array.from({length:g.kicks},(_,k)=>`<i class="${marks[k]===undefined?'':marks[k]?'in':'out'}"></i>`).join('')}</span><strong>${n}</strong></div>`
  }).join('')}</div>`
}
// p: the player who acts on this screen, if any.
function kickTip(d,p){
  const g=d.shootout,both=[d.a,d.b].map(player),kicker=both[g.kicker],keeper=both[1-g.kicker]
  const name=x=>esc(x.name),duty=()=>localize(`${name(kicker)} kicks, ${name(keeper)} keeps goal`,`${name(kicker)} rúg, ${name(keeper)} véd`)
  if(s.paused||!['set','aim'].includes(g.phase))return ''
  if(g.phase==='set')return p&&phone?p===kicker?localize('You kick','Te rúgsz'):localize('You keep goal','Te védesz'):duty()
  const left=both.filter(x=>!d.locked.includes(x.id)),time=projectorOnly?'':clock(d.ms,d.id) // The projector has it in the heading.
  if(!p||p.auto||d.locked.includes(p.id))return left.length>1?duty()+' '+time:localize('Waiting for ','Várunk rá: ')+left.map(name).join('')+' '+time
  const how=p===kicker?localize('Swipe up to shoot','Húzd felfelé, és lőj!'):localize('Swipe to dive','Húzd arra, amerre vetődsz!')
  if(phone)return `<b>${how}</b> ${time}`
  const other=p===kicker?keeper:kicker
  return `<b>${name(p)} · ${how}</b> ${time}${other.kind==='local'&&!other.auto?`<small>${localize(name(other)+', look away!',name(other)+', ne less ide!')}</small>`:''}`
}
function kickBoard(d,p=null){
  const g=d.shootout,words={goal:localize('GOAL!','GÓL!'),save:localize('Saved!','Kivédve!'),post:localize('Off the post!','Kapufa!'),wide:localize('Wide!','Mellé!'),late:localize('Too slow!','Lejárt az idő!')}
  return `<section class="kickBoard" aria-label="${tr('Penalty shootout')}"><div class="pitch ${p?'mine':''}" data-pitch="${d.id}"></div>${kickScore(d)}
    <div class="kickWord ${g.result||''}" role="status">${g.phase==='result'?words[g.result]:''}</div><p class="kickTip">${kickTip(d,p)}</p></section>`
}
// Puts the canvases into the page that was just built.
function mountPitches(){
  const slots=[...document.querySelectorAll('[data-pitch]')],open=new Set(slots.map(n=>+n.dataset.pitch))
  for(const id of pitches.keys())if(!open.has(id))pitches.delete(id)
  for(const slot of slots){
    const id=+slot.dataset.pitch,d=s.duels.find(x=>x.id===id),g=d.shootout,beat=g.phase+g.marks.map(m=>m.length)
    let it=pitches.get(id)
    if(!it||it.big!==projectorOnly){
      const canvas=document.createElement('canvas')
      it={canvas,scene:Scene(canvas,{big:projectorOnly}),big:projectorOnly,beat};pitches.set(id,it)
      canvas.addEventListener('pointerdown',e=>swipeStart(e,id,it))
      canvas.addEventListener('pointermove',swipeMove)
      for(const type of ['pointerup','pointercancel'])canvas.addEventListener(type,swipeEnd)
    }
    slot.append(it.canvas)
    if(!['aim','run'].includes(g.phase))it.scene.mark(null)
    it.scene.show(g,[d.a,d.b].map(i=>colors[player(i).team]))
    if(s.paused)it.scene.draw(performance.now())
    if(it.beat!==beat){it.beat=beat;kickSound(g)}
  }
  if(pitches.size&&!kickLoop){kickLoop=true;requestAnimationFrame(drawPitches)}
}
function drawPitches(now){
  if(!pitches.size){kickLoop=false;return}
  if(!s.paused)for(const it of pitches.values())it.scene.draw(now)
  requestAnimationFrame(drawPitches)
}
function kickSound(g){
  if(!audioCtx||muted)return
  Sound.on(audioCtx)
  if(g.phase==='aim')Sound.whistle()
  if(g.phase==='fly')Sound.kick()
  if(g.phase==='result')Sound[g.result]()
}
// Who may swipe on this screen now: the phone's own player, or whoever at the Mac has not chosen yet.
function swiper(d){
  if(d?.shootout?.phase!=='aim'||s.paused||projectorOnly)return null
  const p=phone?player(s.me):duelActor(d)
  return p&&!p.auto&&[d.a,d.b].includes(p.id)&&!d.locked.includes(p.id)?p:null
}
const swipePoint=(e,box)=>({x:e.clientX-box.left,y:e.clientY-box.top,t:e.timeStamp})
function swipeStart(e,id,it){
  if(swipe||!swiper(s.duels.find(d=>d.id===id)))return
  e.preventDefault();try{it.canvas.setPointerCapture(e.pointerId)}catch{}
  const box=it.canvas.getBoundingClientRect()
  swipe={id,it,box,pointer:e.pointerId,path:[swipePoint(e,box)]};it.scene.finger(swipe.path)
}
function swipeMove(e){
  if(swipe?.pointer!==e.pointerId)return
  const all=e.getCoalescedEvents?.()||[]
  swipe.path.push(...(all.length?all:[e]).map(x=>swipePoint(x,swipe.box)))
}
async function swipeEnd(e){
  if(swipe?.pointer!==e.pointerId)return
  const {id,it,path}=swipe,d=s.duels.find(x=>x.id===id),p=swiper(d);swipe=null
  setTimeout(()=>{if(swipe?.it!==it)it.scene.finger(null)},250)
  if(e.type==='pointercancel'||!p)return
  const slot=p.id===d.a?0:1,shoots=slot===d.shootout.kicker,choice=Swipe[shoots?'shot':'dive'](path,it.scene.view())
  if(!choice)return
  // Two people at one Mac share this picture, so nothing gives the first choice away.
  const shared=!phone&&[d.a,d.b].map(player).every(x=>x.kind==='local'&&!x.auto)
  if(!shared)it.scene.mark(choice)
  selectedDuel=id
  const sent=await act({op:'answer',value:{op:shoots?'shoot':'dive',...choice}})
  selectedDuel=null
  if(!sent)it.scene.mark(null)
}
function tieNotice(d){
  if(d.tiebreak&&d.tie===undefined)return `<div class="showSolution" role="status"><b>${d.tiebreak==='bothWrong'?localize('Both answers were wrong','Mindkét válasz hibás'):d.tiebreak==='split'?localize('The judging team could not agree','A döntő csapat nem jutott egyességre'):tr('Tie')}</b><small>${localize('Rock, paper, scissors decides the winner.','Kő, papír, olló dönti el a győztest.')}</small></div>`
  if(d.type!=='rps'||d.tie===undefined)return ''
  const hand=tr(['Rock','Paper','Scissors'][d.tie])
  return `<div class="showSolution" role="status"><b>${tr('Tie')} · ${esc(hand)} / ${esc(hand)}</b><small>${localize('Round '+d.round+' — choose again.','Új kör: '+d.round+' — válassz újra!')}</small></div>`
}

function duelBox(p,d=s.duel){
  const a=player(d.a),b=player(d.b),mine=p&&!p.auto&&[d.a,d.b].includes(p.id)
  const head=`<div class="spread"><h3>${icon('swords')} ${contestName(d.category||d.type)}${d.category?' · '+tr(types[d.type]):''}</h3>${clock(d.ms,d.id)}</div>
    <div class="versus">${[a,b].map(x=>`<div>${person(x,56)}<b>${esc(x.name)}</b>${s.cfg.teams?teamText(x.team):''}<small>${d.locked.includes(x.id)?tr('Locked in'):x===b?tr('Defender'):tr('Attacker')}</small></div>`).join(`<em>VS</em>`)}</div>`
  if(d.shootout){
    // On a phone the whole screen is the pitch, so there is room to swipe.
    if(phone&&mine)return `<div class="duel kickBox full" data-duel="${d.id}">${kickBoard(d,p)}</div>`
    return `<div class="duel kickBox" data-duel="${d.id}"><h3>${icon('swords')} ${contestName(d.type)}</h3>${kickBoard(d,mine?p:null)}</div>`
  }
  if(d.type==='ttt')return `<div class="duel" data-duel="${d.id}">${head}${ticBoard(d,p)}</div>`
  if(d.type==='choose'){
    const canPick=mine&&p.id===b.id&&d.categories
    return `<div class="duel" data-duel="${d.id}">${head}<h3>${canPick?tr('Your defense · pick a game'):esc(b.name)+' '+tr('is choosing the game')}</h3>
      ${canPick?`<div class="categories">${d.categories.map(t=>btn('choose:'+t,contestName(t),'soft')).join('')}</div>`:''}
      <small>${fallbackMessage(d)}</small></div>`
  }
  if(d.type==='charades'){
    const acting=[d.a,d.b].includes(p?.id)
    const actor=p?.team===a.team?a:p?.team===b.team?b:null
    const canGuess=p?.kind==='phone'&&!p.auto&&(actor?p.id!==actor.id:d.role==='crowd')
    if(admin&&!phone&&!projectorOnly)return `<div class="duel" data-duel="${d.id}">${head}<h3>${esc(localize(d.prompt,d.promptHU))}</h3>
      <section class="activitySecret"><div><small>English</small><b>${esc(d.activityWord)}</b></div><div><small>Magyar</small><b>${esc(d.activityWordHU)}</b></div></section>
      <small>${localize('Keep this screen private. Contestants act silently; either team may type a guess.','Ezt a képernyőt csak a játékvezető láthatja. A játékosok némán mutogatnak, bármelyik csapat tippelhet.')}</small></div>`
    if(acting)return `<div class="duel" data-duel="${d.id}">${head}<h3>${localize('Act silently. Do not speak or type the word.','Néma mutogatással add elő! Ne mondd ki és ne írd be a szót!')}</h3></div>`
    if(canGuess)return `<div class="duel" data-duel="${d.id}">${head}<h3>${actor?localize('Type your guess for your teammate.','Írd be a tippedet a csapattársad mutogatására!'):localize('Guess first and your team decides who wins!','Találd ki elsőként, és a csapatod dönti el, ki nyer!')}</h3>
      ${d.activityGuess!==undefined?`<small role="status">${localize('Not correct yet. Keep guessing!','Még nem találtad el. Próbálkozz tovább!')}</small>`:''}
      <form id="charadesGuess"><label>${localize('Your guess','A tipped')}<input required autocomplete="off" type="text" maxlength="120" name="value"></label><button class="primary wide">${tr('Submit')}</button></form></div>`
    return `<div class="duel" data-duel="${d.id}">${head}<h3>${localize('Watch your teammate act.','Figyeld a csapattársad előadását!')}</h3></div>`
  }
  if(d.type==='verdict')return verdictBox(p,d,head)
  if(d.role==='mate')return `<div class="duel mate" data-duel="${d.id}"><div class="spread"><b>${esc(a.name)} – ${esc(b.name)}</b>${clock(d.ms,d.id)}</div>${helperBox(p,d)}</div>`
  if(d.role==='crowd')return `<div class="duel crowd" data-duel="${d.id}">${head}${helperBox(p,d)}</div>`
  const physical=d.type==='physical',rps=d.type==='rps',word=d.type==='text'
  return `<div class="duel" data-duel="${d.id}">${head}${tieNotice(d)}
    <h3>${esc(rps?tr(d.prompt):localize(d.prompt,d.promptHU))}</h3>
    ${physical?`${admin&&!projectorOnly?`<p>${tr('Choose the winner')}</p>${[a,b].map(x=>btn('judge:'+x.id,esc(x.name),'wide soft')).join('')}${btn('judge:tie',tr('Tie')+' · '+tr(types.rps),'wide soft')}`:''}${mine?btn('switch',d.fallback?localize('Switch to ','Váltás · ')+contestName(d.fallback):localize('Skip this contest','Próba kihagyása'),'wide'):''}`:
      mine&&!d.locked.includes(p.id)?`<small>${tr('Answering as')} ${esc(p.name)}</small>${phone&&!rps&&s.p.some(x=>x.id!==p.id&&x.team===p.team)?`<small class="helperIntro">${localize('Talk it over with your team, then lock your answer.','Beszéld meg a csapatoddal, aztán zárd le a választ!')}</small>`:''}${rps?`<div class="rps">${[tr('Rock'),tr('Paper'),tr('Scissors')].map((t,i)=>btn('hand:'+i,t)).join('')}</div>`:
        d.type==='quiz'?localize(d.options,d.optionsHU).map((v,i)=>btn('hand:'+i,'<b>'+('ABCD'[i])+'</b>'+esc(v),'wide soft answer')).join(''):
        `<form id="guess"><label>${word?tr('Type a short answer'):d.type==='estimate'?tr('Closest number wins'):localize('Enter the exact answer','Add meg a pontos választ')}${['math','estimate'].includes(d.type)?' · '+localize('if both are right, the faster wins','ha mindkettő helyes, a gyorsabb nyer'):''}<input required autocomplete="off" ${word?'type="text" maxlength="120"':'type="number" step="any" min="-1000000000000" max="1000000000000"'} name="value" value="${esc(answerDraft)}" placeholder="${tr('Your guess')}"></label><button class="primary wide">${tr('Lock answer')}</button></form>`}`:
        `<small>${mine?tr('Your answer is locked.'):tr('Waiting for both players…')}</small>`}
    </div>`
}
const tipCount=(d,i)=>{const n=(d.tips||[]).filter(t=>t.value===i).length;return n?`<span class="tipCount">${icon('users',14)} ${n}</span>`:''}
const tipText=(d,v)=>d.type==='quiz'?'ABCD'[v]:String(v)
const teamTips=d=>d.tips?.length?`<div class="tips">${d.tips.map(t=>`<span class="tipChip">${esc(player(t.id)?.name)}: <b>${esc(tipText(d,t.value))}</b></span>`).join('')}</div>`:''
function helperBox(p,d){
  const own=d.tips?.find(t=>t.id===p.id)
  // Teams sit together, so teammates read along and talk. Only the player in the duel answers.
  if(d.role==='mate'){
    const name=esc([d.a,d.b].map(player).find(x=>x.team===p.team)?.name)
    return `<small class="helperIntro">${localize('Talk it over! '+name+' locks the answer for your team.','Beszéljétek meg! A választ '+name+' adja meg a csapat nevében.')}</small><h3>${esc(localize(d.prompt,d.promptHU))}</h3>
      ${d.type==='quiz'?`<div class="readOptions">${localize(d.options,d.optionsHU).map((v,i)=>`<div><b>${'ABCD'[i]}</b> ${esc(v)}</div>`).join('')}</div>`:''}`
  }
  const intro=localize('Your team can steal this! Beat both players and you decide who wins.','A csapatod elviheti! Ha mindkettőjüknél jobbak vagytok, ti döntitek el, ki nyer.')
  return `<small class="helperIntro">${intro}</small><h3>${esc(localize(d.prompt,d.promptHU))}</h3>
    ${d.lastCall?`<small class="warn">${localize('Last chance to answer!','Utolsó esély válaszolni!')}</small>`:''}
    ${d.type==='quiz'?localize(d.options,d.optionsHU).map((v,i)=>btn('tip:'+i,'<b>'+'ABCD'[i]+'</b>'+esc(v)+tipCount(d,i),'wide answer '+(own?.value===i?'picked':'soft'),`aria-pressed="${own?.value===i}"`)).join(''):
      `<form class="tipForm" id="tip"><input required autocomplete="off" ${d.type==='text'?'type="text" maxlength="120"':'type="number" step="any" min="-1000000000000" max="1000000000000"'} name="value" aria-label="${localize('Your idea','Az ötleted')}" placeholder="${localize('Your idea','Az ötleted')}" value="${esc(own?.value??'')}"><button class="primary">${own?localize('Change','Módosítás'):localize('Send','Küldés')}</button></form>`}
    ${teamTips(d)}${d.teamTip!==undefined?`<small>${localize('Team answer','Csapatválasz')}: <b>${esc(tipText(d,d.teamTip))}</b> · ${d.type==='estimate'?localize('the middle guess','a középső tipp'):localize('the most common idea','a leggyakoribb ötlet')}</small>`:''}`
}
const solutionText=d=>d.solution===undefined?'':`<div class="showSolution"><small>${tr('Correct answer')}</small><strong>${esc(localize(d.solution,d.solutionHU))}</strong></div>`
const verdictTitle=d=>teamText(d.team)+' '+localize('got it! They choose the winner.','eltalálta! Ők választják ki a győztest.')
function verdictBox(p,d,head){
  const judge=d.role==='judge',mine=d.picks?.[p?.id]
  return `<div class="duel" data-duel="${d.id}">${head}${solutionText(d)}<h3>${judge?localize('Your team got it! Agree on who wins the duel.','A csapatotok eltalálta! Döntsétek el együtt, ki nyerjen!'):verdictTitle(d)}</h3>
    ${judge?[d.a,d.b].map(player).map(x=>{const n=Object.values(d.picks||{}).filter(v=>v===x.id).length;return btn('pick:'+x.id,person(x,34)+' '+esc(x.name)+(n?`<span class="tipCount">${icon('users',14)} ${n}</span>`:''),'wide '+(mine===x.id?'picked':'soft'),`aria-pressed="${mine===x.id}"`)}).join(''):''}
    <small>${localize('Most votes wins. An even split goes to rock, paper, scissors.','A több szavazat dönt. Egyenlőségnél kő, papír, olló következik.')}</small></div>`
}
function landingIcon(to){
  const pair=s.map.portals.findIndex(ends=>ends.includes(to))
  if(to===s.chest)return art('chest',22)
  if(pair>=0)return frame(Art.portal(pair+1),22)
  const gem=s.map.sites.indexOf(to)
  if(gem>=0)return art(gem,22)
  const item=s.drops[to]?'bow':s.chariotDrops[to]?'chariot':s.map.items[to]
  return item?art(item,22):''
}
function directionButton(p,moves,n,d){
  const opts=moves.filter(m=>m.d===d), m=opts[0],to=Hex.next(p.at,d)
  const barrier=s.map.walls.includes(Hex.edge(p.at,to)),edge=Hex.dist(to)>s.cfg.radius
  const reason=barrier?tr('Wall'):edge?tr('Edge'):mode==='shoot'?tr('No shot'):tr('Blocked')
  const label=!m?reason:mode==='shoot'?tr('Fire'):m.target?tr('Duel'):opts.length>1?localize('Up to ','Max. ')+opts.length:m.exit?tr('Portal'):tr('Move')
  const mark=!m?(barrier?Art.cue('wall',22):icon('close',22)):m.target?Art.cue('duel',26):`<b style="transform:rotate(${d*60}deg)">${Art.cue('walk',27)}</b>`
  const extra=m&&(!m.target||m.exit)&&mode==='move'?landingIcon(m.to):''
  const hint=m?.exit?gateHint(s.map.portals.findIndex(pair=>pair.includes(m.to))):''
  return btn('dir:'+d,`<span class="stepCue">${mark}${extra}</span><span>${n} · ${label}</span>`,!m?barrier?'barrier':'edgeKey':m.target?'target':'clear',
    `style="--x:${50+Math.cos(d*Math.PI/3)*36}%;--y:${50+Math.sin(d*Math.PI/3)*38}%" aria-label="${n} ${label}${hint}" ${m?'':'disabled'}`)
}


function stepMap(p,moves){
  const route=moves.filter(m=>m.d===laneDir),direction=localize(Hex.names,Hex.namesHU)[laneDir]
  const max=route.at(-1)?.i
  const prompt=localize('Tap a numbered tile to move','Koppints a kívánt számozott mezőre!')
  const map=phone?`<div class="laneMap">${Art.board(s,{possible:route,viewer:p.id,focus:p.team,lane:true,closeUp:true})}</div>`:''
  return `<section class="laneChoice"><div class="spread"><b>${direction} · 1–${max} ${localize('steps','lépés')}</b>${btn('cancel',localize('Change direction','Másik irány'),'text')}</div>
    <small>${prompt}</small>${map}</section>`
}
function controller(p){
  const legal=s.actions[p.id]||[],canFire=legal.some(a=>a.op==='shoot')
  const duelRunning=(s.duels||[]).length>0
  if(!canFire&&mode==='shoot'){mode='move';selected=null}
  const moves=legal.filter(a=>a.op===mode)
  const local=s.p.filter(x=>x.kind==='local'&&x.team===s.active&&!x.done)
  const act=moves.find(a=>a.to===selected)
  const active=p.team===s.active&&!p.done&&!p.auto
  const needed=s.map.sites.flatMap((_,i)=>s.bags[p.team].includes(i)?[]:[tr(names[i])])
  const row=s.cfg.goal==='hunt'?`<small>${tr('Relics')} ${s.bags[p.team].length}/${s.cfg.count}</small>`:''
  return `<div class="controller">
    <div class="me">${person(p,54)}<div><b>${esc(p.name)}</b>${s.cfg.teams?`<small>${teamText(p.team)}</small>`:''}</div><div class="inventory">${row}${bag(p.team)}</div></div>
    ${phone&&needed.length?`<small>${tr('Still needed')} · ${needed.join(' · ')}</small>`:''}
    ${p.bow||fast(p)?`<div class="gear">${[p.bow&&art('bow',26)+' '+tr('Bow'),p.chariot&&art('chariot',26)+' '+tr('Chariot of fire')+' · '+localize('+1 step','+1 lépés'),p.boost&&(p.boost==='dash'?tr('Dash to a wall'):p.boost+' '+tr('movement'))].filter(Boolean).join(' · ')}</div>`:''}
    ${!active?`<p>${p.auto?tr('The host enabled auto-play.'):p.done?tr('Move complete.'):activeLabel()+' '+tr('to move')+'.'}</p>`:
    `<div class="spread">${local.length>1&&admin?`<div class="seg">${local.map(x=>btn('seat:'+x.id,esc(x.name),p===x?'on':'')).join('')}</div>`:`<b>${mode==='move'?tr('Your move'):tr('Fire an arrow')}</b>`}${duelRunning?'':clock()}</div>
    ${canFire?`<div class="seg">${btn('walk',tr('Walk'),mode==='move'?'on':'')}${btn('aim',art('bow',25)+' '+tr('Shoot'),mode==='shoot'?'on':'')}</div>`:''}
    ${act&&act.target?`<div class="choice"><h3>${person(player(act.target),38)}${mode==='shoot'?tr('Shoot'):tr('Challenge')} ${esc(player(act.target).name)}</h3>
       ${mode!=='shoot'?`<small>${act.exit?landingIcon(act.to)+' '+tr('Portal')+' '+(player(act.target).at===act.to?tr('entrance'):tr('exit'))+localize(' guarded. ',' őrzés alatt. '):''}${tr('The defender picks the game.')}</small>${btn('attack',icon('swords')+' '+tr('Start duel'),'primary wide')}`:btn('fire',tr('Fire arrow'),'primary wide')}
       ${btn('cancel',tr('Cancel'),'text')}</div>`:
    laneDir!=null?stepMap(p,moves):
    `<div class="pad">${localize(Hex.names,Hex.namesHU).map((n,d)=>directionButton(p,moves,n,d)).join('')}<div>${person(p,58)}</div></div>
    ${btn('pass',icon('skip',16)+' '+tr('Pass turn'),'text')}`}`}
    </div>`
}

// Latecomers waiting for the host. The team they asked for is highlighted.
function joinRequests(){
  if(!admin||projectorOnly||!s.requests?.length)return ''
  return `<section class="joinRequests"><h3>${localize('Wants to join','Szeretne beszállni')}</h3>${s.requests.map(r=>`<div class="joinRequest">
    <div class="spread"><span class="applicant">${avatar(r.avatar,r.team??0,40,r.photo)} <b>${esc(r.name)}</b></span>${btn('decline:'+r.id,localize('Decline','Elutasítás'),'text')}</div>
    <small>${r.team==null?localize('Let them into a team:','Melyik csapatba kerüljön?'):localize('Asked for ','Ezt kérte: ')+teamText(r.team)}</small>
    <div class="admitTeams">${s.map.bases.map((_,i)=>btn('admit:'+r.id+'.'+i,teamText(i)+' <small>('+s.p.filter(p=>p.team===i).length+')</small>',r.team===i?'on':'soft')).join('')}</div>
  </div>`).join('')}</section>`
}
function gamePanel(p){
  const host=admin&&!projectorOnly
  if(s.phase==='won')return `<div class="victory">${art('chest',108)}<small>${tr('Victory')} · ${tr('Round')} ${s.round}</small><h2>${teamText(s.winner)} ${tr('wins!')}</h2><p>${esc(eventText(s.log[1]))}</p>${host?btn('return',tr('Back to lobby'),'primary wide'):''}</div>${recentDuel()}${scoreboard()}`
  if(s.tactics)return `<div class="spread"><h2>${s.paused?tr('Paused'):localize('Tactic time','Taktikai idő')}</h2>${clock()}</div>
    <p>${localize('Plan your first moves. The game starts when every team is ready or time runs out.','Tervezzétek meg az első lépéseket! A játék akkor indul, ha minden csapat kész, vagy lejár az idő.')}</p>
    ${readyTeams()}<p>${localize('Starting team','Kezdő csapat')} · ${activeLabel()}</p><div class="list">${scoreboard()}</div>${lateJoinCard()}
    ${host?`<div class="hostbar">${btn('pause',icon(s.paused?'play':'pause')+(s.paused?' '+tr('Resume'):' '+tr('Pause')))}${btn('skip',icon('play')+' '+localize('Start now','Indítás most'),'',s.paused?'disabled':'')}${ib('manage','gear',tr('Manage match'))}</div>`:''}`
  const duels=s.duels||[]
  return `<div class="spread"><div><small>${tr('Round')} ${s.round} · ${goal()}</small><h2>${s.paused?tr('Paused'):activeLabel()+' '+tr('to move')}</h2></div>${!duels.length&&(!p||p.team!==s.active||p.done)?clock():''}</div>
    ${!s.paused&&(duels.length?duels.map(d=>duelBox(duelActor(d)||p,d)).join('')+(host&&p&&p.team===s.active&&!p.done&&!duels.some(d=>[d.a,d.b].includes(p.id))?controller(p):''):p?controller(p):'')||''}
    ${s.log[0]&&s.log[0].kind!=='duel'?`<div class="event">${esc(eventText(s.log[0]))}</div>`:''}
    ${duels.length?revealing().filter(r=>r.next!=='verdict').map(revealCard).join(''):recentDuel()}<div class="list">${scoreboard()}</div>${lateJoinCard()}
    ${host?`<div class="hostbar">${btn('pause',icon(s.paused?'play':'pause')+(s.paused?' '+tr('Resume'):' '+tr('Pause')))}${btn('skip',icon('skip')+(duels.length?' '+tr('Void'):' '+tr('Skip')),'',s.paused?'disabled':'')}${ib('manage','gear',tr('Manage match'))}</div>`:''}`
}

function legend(){
  return `<div class="legend">
    ${s.map.walls.length?`<span>${Art.cue('wall',24)} ${tr('Wall')}</span>`:`<span>${tr('Open board')}</span>`}
    <span>${Art.cue('walk',20)} ${tr('Move')}</span><span>${Art.cue('duel',22)} ${tr('Duel')}</span>
    <span style="color:#ffb963">${art('base')} ${tr('Base')}</span>
    <span>${s.cfg.goal==='hunt'?art(0)+' '+tr('Relic'):art('chest')+' '+tr('Treasure')}</span>
    ${s.cfg.bows?`<span>`+art('bow')+' '+tr('Bow')+'</span>':''}${s.cfg.chariots?`<span>`+art('chariot')+' '+tr('Chariot of fire')+'</span>':''}${s.cfg.boosts?`<span>`+art('dash')+' '+tr('Boost')+'</span>':''}
    ${s.map.portals.length?`<span>`+frame(Art.portal(1),28)+' '+tr('Portal')+'</span>':''}</div>`
}


function photoTools(){
  return `<div class="portraits"><div class="seg">
    ${btn('camera',portraitDraft?tr('Take another photo'):tr('Take photo'),'soft')}${btn('upload',tr('Upload photo'),'soft')}
    <input id="cameraFile" type="file" accept="image/*" capture="user" hidden>
    <input id="photoFile" type="file" accept="image/*" hidden></div>
    <div id="preview">${photoPreview()}</div>
    <small>${s.cfg.requirePhotos?localize('Photo required by the host. Everyone in the room can see it. Only a small cropped image goes to the host.','A játékvezető fényképet kér. A képet mindenki láthatja a szobában. Csak egy kis méretű, körbevágott kép kerül a gépre.'):tr('Optional. Everyone in the room can see your photo. Only a small cropped image goes to the host.')}</small></div>`
}
function photoPreview(){
  return portraitDraft?`<img alt="${tr('Your portrait')}" src="${portraitDraft}">${s.cfg.requirePhotos?'':btn('resetPhoto',tr('Use animal instead'),'text')}`:''
}
async function resizePortrait(file){
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml'||file.size>25*1024*1024)throw Error('Choose a photo under 25 MB.')
  const img=new Image(),url=URL.createObjectURL(file)
  try{
    img.src=url
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=96
    const ctx=canvas.getContext('2d'),side=Math.min(img.naturalWidth,img.naturalHeight)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,96,96)
    return canvas.toDataURL('image/jpeg',.78)
  }finally{URL.revokeObjectURL(url)}
}
function chooseAsset(photo){
  portraitDraft=photo
  const camera=$('[data-do="camera"]')
  if(camera)camera.textContent=photo?tr('Take another photo'):tr('Take photo')
  if($('#preview'))$('#preview').innerHTML=photoPreview()
  if($('.picker'))$('.picker').outerHTML=avatarPicker()
  if($('#character'))$('#character').textContent=photo?tr('Photo'):tr(species[formAvatar])
}

const avatarTaken=i=>s.p.some(p=>p.id!==profileId&&!p.photo&&p.avatar===i)
const firstAvailable=()=>species.findIndex((_,i)=>!avatarTaken(i))
function avatarPicker(){
  if(s.cfg.requirePhotos)return ''
  return `<div class="picker">${species.map((a,i)=>btn('avatar:'+i,avatar(i,i,47),!portraitDraft&&i===formAvatar?'picked':'',`title="${tr(a)}" aria-label="${tr(a)}" aria-pressed="${!portraitDraft&&i===formAvatar}" ${avatarTaken(i)?'disabled':''}`)).join('')}</div>`
}
function appearanceForm(){
  return `<div id="appearanceFields"><div class="spread"><b>${s.cfg.requirePhotos?tr('Photo required'):tr('Pick a character')}</b><small id="character">${portraitDraft?tr('Photo'):s.cfg.requirePhotos?'':tr(species[formAvatar])}</small></div>${avatarPicker()}${photoTools()}</div>`
}
function editProfile(id){
  const p=player(id)
  if(!p||(phone?s.me!==id:p.kind!=='local'))return
  if((s.duels||[]).some(d=>[d.a,d.b].includes(id)))return toast('Finish your duel first.')
  sheet='profile';profileId=id;portraitDraft=p.photo
  formAvatar=avatarTaken(p.avatar)?firstAvailable():p.avatar
  modal(tr('Edit profile'),`<form id="profile">
    <div class="spread"><b>${esc(p.name)}</b>${s.cfg.teams?teamText(p.team):''}</div>
    ${appearanceForm()}
    ${s.phase==='play'&&!s.paused?`<small>${tr('The turn timer keeps running.')}</small>`:''}
    <div class="seg">${btn('close',tr('Cancel'),'soft')}<button class="primary">${tr('Save profile')}</button></div></form>`)
}
async function saveProfile(){
  if(!profileId)return
  const m={op:'profile',avatar:formAvatar,photo:portraitDraft}
  if(!phone)m.as=profileId
  if(await send(m)){closePanel();toast('Profile updated')}
}
function teamField(){
  const auto=s.phase==='play'?localize('Smallest team','Legkisebb csapat'):tr('Auto assign')
  return s.cfg.teams?`<label>${tr('Team')} ${picklist('team',[[-1,auto],...s.map.bases.map((_,i)=>[i,team(i)+(s.phase==='play'?' ('+s.p.filter(p=>p.team===i).length+')':'')])],-1)}</label>`:''
}
// Seats nobody is using, for players whose phone lost its place.
function returningSeats(){
  const free=s.phase==='won'?[]:s.p.filter(p=>p.kind==='phone'&&!p.online)
  return free.length?`<section class="returning"><b>${localize('Were you already playing? Tap your name.','Már játszottál? Koppints a nevedre!')}</b><div class="categories">${free.map(p=>btn('rejoin:'+p.id,person(p,30)+' '+esc(p.name),'soft')).join('')}</div></section>`:''
}
function joinForm(local=false){
  return `<form id="${local?'local':'join'}"><label>${tr('Your name')}<input name="name" maxlength="16" placeholder="${tr('Enter a nickname')}" required autocomplete="off"></label>
    ${appearanceForm()}
    <div id="${local?'localTeam':'joinTeam'}">${teamField()}</div>
    <button class="primary wide">${local?tr('Add local player'):s.phase==='play'&&s.cfg.lateJoin==='ask'?localize('Ask to join','Kérem a belépést'):tr('Join game')} ${icon('arrow')}</button></form>`
}
function teammates(p){
  if(!s.cfg.teams||!p)return ''
  const mates=s.p.filter(x=>x.team===p.team&&x.id!==p.id)
  if(!mates.length&&s.phase!=='lobby')return ''
  return `<section class="teammates" aria-labelledby="teamHeading" style="--team:${colors[p.team]}">
    <div class="spread"><h3 id="teamHeading">${icon('users')} ${tr('Your teammates')} <span>${mates.length}</span></h3>${teamText(p.team)}</div>
    ${!mates.length?`<small>${tr('You’re first on this team. Teammates will appear here as they join.')}</small>`:
      `<ul>${mates.map(m=>{
        const status=m.auto?tr('Auto-play'):!m.online?tr('Offline'):m.kind==='bot'?tr('Bot'):m.kind==='local'?tr('On this Mac'):''
        return `<li>${person(m,64)}<b>${esc(m.name)}</b>${status?`<small>${status}</small>`:''}</li>`
      }).join('')}</ul>`}
  </section>`
}
function phoneLobby(p){
  return `<div class="joined">${person(p,78)}
    <div><span class="live"><i></i> ${tr(s.cfg.requirePhotos&&!p.photo?'Photo required':'Ready to play')}</span><h2>${esc(p.name)}</h2></div>
    ${btn('profile:'+p.id,icon('edit',16)+' '+tr('Edit profile'),'text')}
  </div>
  ${teammates(p)}
  <p>${tr('Watch the big screen. Your controls will appear here when the game starts.')}</p>
  ${settingsLine().replace(/<button.*?<\/button>/,'')}`
}
const fighting=p=>(s.duels||[]).some(d=>[d.a,d.b].includes(p.id))
// Teammates of a player in a duel keep the map open, so they can move in the meantime.
const teamDuel=p=>!fighting(p)&&(s.duels||[]).some(d=>[d.a,d.b].some(id=>player(id)?.team===p.team))
function phoneBoard(p){
  return Art.board(s,{viewer:p.id,aim:mode!=='move',focus:p.team,lane:fast(p)&&mode==='move',possible:s.actions[p.id]?.filter(a=>a.op===mode)||[]})
}
// A fighter sees only their own duel. Everyone else sees each one they can help with.
function phonePlay(p){
  const fighter=fighting(p),live=fighter?[]:(s.duels||[]).filter(d=>d.role)
  const duels=s.duel?(live.length?live:[s.duel]).map(d=>duelBox(p,d)).join(''):''
  const map=!fighter&&laneDir==null&&(phoneMap||teamDuel(p))?`<div class="phoneBoard">${phoneBoard(p)}</div>`:''
  const canStep=p.team===s.active&&!p.done&&!p.auto
  return duels+(s.duel?.type==='choose'?recentDuel():'')+map+(!s.duel||!fighter&&(canStep||teamDuel(p))?controller(p):'')
}
const readyTeams=()=>`<div class="readyTeams">${s.tactics.teams.map(t=>`<span class="${s.tactics.ready.includes(t)?'isReady':''}">${s.tactics.ready.includes(t)?icon('tick',18):icon('clock',18)} ${teamText(t)}</span>`).join('')}</div>`
function phoneTactics(p){
  const ready=s.tactics.ready.includes(p.team)
  return `<div class="spread"><h2>${localize('Tactic time','Taktikai idő')}</h2>${clock()}</div>
    <p>${localize('Study the board and plan together. One of you presses Ready for the whole team.','Nézzétek meg a táblát, és tervezzetek együtt! Elég, ha egyikőtök megnyomja a Kész gombot.')}</p>
    <div class="phoneBoard">${phoneBoard(p)}</div>
    ${ready?`<p class="good">${icon('tick',18)} ${localize('Your team is ready. Waiting for the others.','A csapatod kész. Várunk a többiekre.')}</p>`:btn('ready',icon('tick')+' '+localize('Our team is ready','A csapatunk kész'),'primary wide')}
    ${readyTeams()}`
}
function phoneView(p){
  const locked=s.phase!=='lobby',shown=p&&locked&&!s.paused?revealing():[]
  // The answer takes over the phone, except for players who are busy with another duel.
  const cover=shown.length>0&&!(s.duels||[]).some(d=>d.role&&!waiting(d)),answers=shown.map(revealCard).join('')
  return `<main class="phone"><div class="spread">${brand()}${languageMenu()}${ib('help','help',tr('How to play'),'quiet')}</div><small id="network">${esc(tr(connection))}</small><div class="panel">
  ${p&&!s.duel&&!cover?recentDuel():''}
  ${!p&&s.pending?`<h2>${localize('Waiting for the host','Várakozás a játékvezetőre')}</h2><p><b>${esc(s.pending.name)}</b> · ${localize('Your request was sent. Keep this page open; your controls appear as soon as the host lets you in.','Elküldtük a kérésedet. Hagyd nyitva ezt az oldalt, és amint a játékvezető beenged, megjelenik az irányítás!')}</p>${btn('withdraw',localize('Cancel request','Kérés visszavonása'),'soft wide')}`:
    !p?!joinable(s)?`<h2>${tr('Game in progress')}</h2><p>${tr('The lobby will open again after the match.')}</p>${returningSeats()}`:
    `<div class="spread"><h2>${tr('Join the maze')}</h2><small id="joinedCount">${joinedText()}</small></div>
    ${locked?`<p>${s.cfg.lateJoin==='ask'?localize('The game is on. Ask the host to let you in!','Már tart a játék. Kérd meg a játékvezetőt, hogy engedjen be!'):localize('The game is on. You can still jump in!','Már tart a játék, de még beszállhatsz!')}</p>`:''}<div id="returning">${returningSeats()}</div>${joinForm()}`:
    !locked?phoneLobby(p):
    cover?answers:
    s.phase==='won'?`<div class="victory">${art('chest',90)}<h2>${teamText(s.winner)} ${tr('wins!')}</h2><p>${tr('Round')} ${s.round}</p></div>`:
    s.paused?`<h2>${tr('Game paused')}</h2>`:
    s.tactics?phoneTactics(p):
    `<div class="spread"><small>${tr('Round')} ${s.round} · ${goal()}</small>${laneDir!=null||fighting(p)||teamDuel(p)?'':btn('phoneMap',icon('maze',16)+(phoneMap?' '+tr('Hide'):' '+tr('Map')),'text')}</div>
    ${p.idle&&!p.auto?`<div class="idleNotice"><b>${localize('You missed two turns, so your team plays on without you.','Két kör kimaradt, ezért a csapatod nélküled játszik tovább.')}</b>${btn('imBack',localize('I’m back','Itt vagyok!'),'primary wide')}</div>`:''}
    ${phonePlay(p)}${answers}
    ${s.log[0]?.kind!=='duel'?`<div class="event">${esc(eventText(s.log[0]))}</div>`:''}` }
    ${locked?teammates(p):''}
    ${locked&&p&&(!s.duel||![s.duel.a,s.duel.b].includes(p.id))?btn('profile:'+p.id,icon('edit',16)+' '+tr('Edit profile'),'text'):''}</div></main>`
}
// Keep imported prompts and choices on screen, even on a short projector.
function fitProjector(){
  for(const scene of document.querySelectorAll('.showdown')){
    scene.classList.remove('tight')
    if(scene.clientWidth>740&&scene.scrollHeight>scene.clientHeight+1)scene.classList.add('tight')
  }
}
window.addEventListener?.('resize',fitProjector)
function render(){
  if(document.documentElement)document.documentElement.lang=language
  document.title=localize('Relic Run · Maze arena','Relic Run · Labirintus')
  const p=who(),oldScroll=$('.list')?.scrollTop||0
  const editing=document.activeElement?.name==='value'
  // Teammates' ideas redraw the phone while someone is typing. Carry every unsent answer over.
  const inputKey=n=>n.closest('[data-duel]')?.dataset.duel+n.form?.id
  const inputs=()=>phone?[...stage.querySelectorAll?.('[data-duel] input[name=value]')||[]]:[]
  const drafts=new Map(inputs().map(n=>[inputKey(n),{value:n.value,focus:n===document.activeElement,caret:n.type==='text'?n.selectionStart:null}]))
  const oldLane=$('.laneMap'),offset=oldLane&&[oldLane.scrollLeft,oldLane.scrollTop]
  if(phone)stage.innerHTML=phoneView(p)
  else if(projectorOnly&&((s.duels||[]).length||revealing().length||s.outcome&&spotlightUntil>Date.now())){
    // Two scenes fit. An answer comes before a duel that can wait for it.
    const scenes=[...revealing().map(r=>projectedDuel(null,r)),...(s.duels||[]).filter(d=>!waiting(d)).map(d=>projectedDuel(d))].slice(0,2),views=scenes.join('')
    stage.innerHTML=`<div class="shell project theatre">${header()}<div class="showdowns ${scenes.length>1?'dual':''}">${views||projectedDuel(null)}</div></div>`
    fitProjector()
  }else if(s.phase==='lobby'){
    stage.innerHTML=`<div class="shell">${header()}<main class="main lobbyMain"><aside class="panel">${lobbyPanel()}</aside></main></div>`
  }else{
    const options=inspect?[]:(s.actions[p?.id]||[]).filter(a=>a.op===mode&&(laneDir==null||a.d===laneDir))
    stage.innerHTML=`<div class="shell ${projectorOnly?'project':''}">${header()}<main class="main">
      <section class="arena">
      <div class="boardFrame">${Art.board(s,{possible:options,previous,lane:fast(p)&&mode==='move'&&!inspect,focus:inspect?s.active:p?.team??s.active,selected,viewer:inspect?null:p?.id,inspect,aim:mode!=='move'&&!inspect})}</div>
      ${legend()}</section>
      <aside class="panel">${joinRequests()}${gamePanel(p)}</aside></main></div>`
  }
  if($('.list'))$('.list').scrollTop=oldScroll
  const map=$('.laneMap')
  if(map){
    map.scrollLeft=offset?offset[0]:[2,3,4].includes(laneDir)?map.scrollWidth:0
    map.scrollTop=offset?offset[1]:[4,5].includes(laneDir)?map.scrollHeight:0
  }
  let refocused=false
  for(const n of inputs()){
    const old=drafts.get(inputKey(n))
    if(!old)continue
    // Setting a changed value puts the cursor at the end. Otherwise the next digit would land in front.
    n.value='';n.value=old.value
    if(old.focus){n.focus();if(old.caret!=null)n.setSelectionRange(old.caret,old.caret);refocused=true}
  }
  if(editing&&!refocused&&!phone)$('#guess input')?.focus()
  mountPitches()
  updateClock()
}
function modal(title,content,cls=''){
  overlay.innerHTML=`<div class="shade"><section class="panel dialog ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="spread"><h2>${esc(title)}</h2>${ib('close','close',tr('Close'),'quiet')}</div>${content}</section></div>`
}
function closePanel(){
  if(sheet==='local'||sheet==='profile')portraitDraft=null
  profileId=null
  draft=null;clearTimeout(draftTimer)
  importDraft=null;pendingImport=null;sheet='';overlay.innerHTML=''
}
function settingsValues(data){
  const cfg={goal:data.goal,turnOrder:data.turnOrder,open:data.open==='1',portals:data.portals===''?null:Number(data.portals)}
  for(const k of ['radius','count','seconds','teams'])cfg[k]=+data[k]
  for(const k of ['bowRange','duelSeconds','tacticSeconds'])if(data[k]!==undefined)cfg[k]=+data[k]
  for(const {on,field} of counted)if(data[field]!==undefined){cfg[field]=data[field]===''?null:+data[field];cfg[on]=cfg[field]!==0}
  if(data.lateJoin)cfg.lateJoin=data.lateJoin
  if(data.density)cfg.density=+data.density
  for(const k of ['assist','requirePhotos','crowd','autoPass'])cfg[k]=!!data[k]
  return cfg
}
// The setup dialog works on a draft. Every change asks the engine for the board it
// would give, so the picture is always the one that Save locks in.
let draft=null,draftTimer,draftAsk=0
// Everything the host can set a number for: 0 turns it off, empty follows the teams.
const counted=[
  {on:'bows',field:'bowCount',max:Hex.maxBows,types:['bow'],unit:['bows','íj'],label:['Bows (0 = none, empty = automatic)','Íjak száma (0 = nincs, üres = automatikus)']},
  {on:'chariots',field:'chariotCount',max:Hex.maxChariots,types:['chariot'],unit:['chariots of fire','tüzes szekér'],label:['Chariots of fire · one extra step until defeated (0 = none, empty = automatic)','Tüzes szekerek · plusz egy lépés, amíg le nem győznek (0 = nincs, üres = automatikus)']},
  {on:'boosts',field:'boostCount',max:Hex.maxBoosts,types:Hex.speeds,unit:['speed tiles','gyorsító'],label:['Speed tiles · ×2, ×3, dash (0 = none, empty = automatic)','Gyorsítók · ×2, ×3, roham (0 = nincs, üres = automatikus)']}]
const onBoard=(map,kind)=>Object.values(map.items).filter(t=>kind.types.includes(t)).length
const countField=(kind,c)=>`<label>${localize(...kind.label)}<input name="${kind.field}" type="number" min="0" max="${kind.max}" step="1" placeholder="${autoCount(c[kind.on]&&c[kind.field]===null?onBoard(draft.map,kind):0)}" value="${c[kind.on]?c[kind.field]??'':0}"></label>`
const autoGates=radius=>localize('Automatic','Automatikus')+' · '+Hex.autoPortals(radius)
const autoCount=n=>localize('Automatic','Automatikus')+(n?' · '+n:'')
const rosterKey=x=>x.cfg.teams+':'+x.p.map(p=>p.id+'.'+p.team).join()
async function askPreview(m){
  if(offline)return JSON.parse(JSON.stringify(practice.preview(m)))
  const response=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,m:{op:'preview',...m}})})
  const reply=await response.json()
  if(!response.ok)throw Error(reply.error)
  return reply.preview
}
function draftCfg(){
  const form=$('#config')
  return form?{...draft.cfg,...settingsValues(Object.fromEntries(new FormData(form)))}:draft.cfg
}
const wallsArg=()=>draft.walls===undefined?{}:{walls:draft.walls}
async function refreshDraft(){
  clearTimeout(draftTimer)
  if(!draft||s.phase!=='lobby')return false
  const form=$('#config')
  if(form?.checkValidity&&!form.checkValidity()){draft.error='Check the game settings.';draftStatus();return false}
  const cfg=draftCfg()
  // A new size or wall amount needs a new maze, so drawn walls cannot carry over.
  if(cfg.radius!==draft.cfg.radius||cfg.density!==draft.cfg.density||cfg.open!==draft.cfg.open){draft.walls=null;historyStack=[]}
  draft.cfg=cfg
  const ask=++draftAsk
  try{
    const result=await askPreview({cfg,...wallsArg()})
    if(!draft||ask!==draftAsk)return false
    Object.assign(draft,result,{error:null,dirty:true})
    // Small boards hold fewer portals. Show the number that is really there.
    if(cfg.portals>result.map.portals.length){
      draft.cfg.portals=result.map.portals.length
      const field=form?.elements?.portals;if(field)field.value=draft.cfg.portals
      draft.note=localize('This board size fits '+draft.cfg.portals+' portal pairs.','Erre a táblára '+draft.cfg.portals+' kapupár fér.')
    }else draft.note=''
    if(form?.elements?.portals)form.elements.portals.placeholder=autoGates(cfg.radius)
    for(const kind of counted){
      const {on,field,unit}=kind,n=onBoard(result.map,kind),input=form?.elements?.[field]
      if(cfg[field]>n){
        draft.cfg[field]=n
        if(input)input.value=n
        draft.note+=(draft.note?' ':'')+localize('This board fits '+n+' '+unit[0]+'.','Erre a táblára '+n+' '+unit[1]+' fér.')
      }
      if(input&&cfg[on]&&cfg[field]===null)input.placeholder=autoCount(n)
    }
    walls=new Set(draft.map.walls)
  }catch(e){
    if(!draft||ask!==draftAsk)return false
    draft.error=e.message
  }
  drawEditor()
  return !draft.error
}
function queueDraft(){
  if(!draft)return
  draft.dirty=true;clearTimeout(draftTimer);draftTimer=setTimeout(refreshDraft,250)
}
function editWalls(next){
  walls=next;draft.walls=[...walls]
  return refreshDraft()
}
function rosterChanged(before){
  const field=$('#config')?.elements?.teams
  // Follow automatic team sizing unless the host picked another number here.
  if(field&&+field.value===before.cfg.teams)field.value=s.cfg.teams
  if($('#playerPlan'))$('#playerPlan').textContent=playerPlanSummary()
  const fit=$('[data-do="fit"]');if(fit)fit.disabled=s.p.length<2
  const wasDirty=draft?.dirty
  refreshDraft().then(()=>{if(draft&&!wasDirty){draft.dirty=false;draftStatus()}})
}
function draftStatus(){
  const note=$('#pending'),save=$('#saveSetup'),locked=s.phase!=='lobby'
  if(note){
    note.textContent=locked?tr('Map editing is available in the lobby.'):draft.error?tr(draft.error):
      (draft.note?draft.note+' ':'')+(draft.dirty?localize('This board is not saved yet.','Ez a tábla még nincs mentve.'):tr('All changes saved'))
    note.className=draft.error?'warn':''
  }
  if(save)save.disabled=locked||!!draft.error
}
async function saveSetup(){
  if(!draft||!await refreshDraft())return
  if(await send({op:'config',cfg:draft.cfg,...wallsArg(),lock:true})){closePanel();toast(localize('Board saved','Tábla mentve'))}
}
function playerPlanSummary(){
  if(s.p.length<2)return localize('Join at least two players first.','Előbb csatlakozzon legalább két játékos!')
  const plan=Hex.playerPlan(s.p.length)
  return localize(s.p.length+' players → teams of '+plan.sizes.join('–')+', '+Hex.cells(plan.radius).length+' tiles, '+plan.count+' gems per team.',s.p.length+' játékos → '+plan.sizes.join('–')+' fős csapatok, '+Hex.cells(plan.radius).length+' mező, csapatonként '+plan.count+' drágakő.')
}
function timingFields(c){
  return `<label>${localize('Turn timer, seconds (0 = untimed)','Köridő másodpercben (0 = nincs)')}<input name="seconds" type="number" min="0" max="300" step="1" required value="${c.seconds}"></label>
    <label>${localize('Time to discuss a question, seconds','Kérdések megbeszélési ideje másodpercben')}<input name="duelSeconds" type="number" min="10" max="300" step="1" required value="${c.duelSeconds}"></label>`
}
function settings(from=null){
  draft=from||{cfg:{...s.cfg},map:s.map,walls:undefined,dirty:false,error:null}
  const c=draft.cfg
  sheet='setup'
  walls=new Set(draft.map.walls)
  historyStack=[]
  const plan=s.p.length>=2?Hex.playerPlan(s.p.length):null
  modal(tr('Setup'),`<div class="setupLayout"><div class="setupMap">
    <div id="canvas"></div><div class="editorTools"><p>${tr('Tap or drag across an edge to draw a wall. Start on a wall to erase it.')}</p>
    <div class="seg">${btn('undo',icon('undo',16)+tr('Undo'))}${btn('clear',tr('Clear'))}${btn('shuffle',icon('dice',16)+tr('New maze'))}</div>
    <div class="seg">${btn('exportMap',tr('Export'))}${btn('importMap',tr('Import'))}<input hidden type="file" id="readMap" accept=".json"></div>
    <div id="metrics">${balanceText(draft.map)}</div></div></div>
    <form id="config" class="setupConfig"><section class="panel"><h3>${localize('Generate from joined players','Generálás a csatlakozott játékosokból')}</h3>
    <p id="playerPlan">${playerPlanSummary()}</p>
    <small>${localize('Fills in teams, board size and gems for the players who joined, with a new maze. You can adjust everything before saving.','Kitölti a csapatokat, a tábla méretét és a drágaköveket a csatlakozott létszámhoz, új labirintussal. Mentés előtt bármit módosíthatsz.')}</small>
    ${btn('fit',localize('Fit to players','Igazítás a létszámhoz'),'soft wide',plan?'':'disabled')}</section>
    <label>${tr('Objective')} ${picklist('goal',[['hunt',tr('Relic Hunt · collect the set')],['vault',tr('Treasure Run · return the chest')]],c.goal)}</label>
    <div class="two"><label>${tr('Board')} ${picklist('open',[[0,tr('Maze')],[1,tr('Open · no walls')]],+c.open)}</label>
    <label id="density" ${c.open?'hidden':''}><span>${localize('Amount of walls','Falak mennyisége')} · <output>${c.density}%</output></span><input name="density" type="range" min="10" max="55" step="1" value="${c.density}"><small class="spread"><span>${localize('Fewer','Kevesebb')}</span><span>${localize('More','Több')}</span></small></label>
    <label>${localize('Portal pairs (0 = none, empty = by map size)','Kapupárok (0 = nincs, üres = a tábla méretéhez)')}<input name="portals" type="number" min="0" max="${Hex.gates.length}" step="1" placeholder="${autoGates(c.radius)}" value="${c.portals??''}"></label>
    <label>${tr('Teams')} ${picklist('teams',[[0,tr('Free-for-all')],...[2,3,4,5,6].map(n=>[n,n+localize(' teams',' csapat')])],c.teams)}</label>
    <label>${tr('Relics in Hunt')} ${picklist('count',[1,2,3,4,5,6,7].map(i=>[i,i]),c.count)}</label>
    <label>${tr('Maze size')} ${picklist('radius',[3,4,5,6,7].map(r=>[r,Hex.cells(r).length+localize(' tiles',' mező')]),c.radius)}</label>
    ${timingFields(c)}
    <label>${localize('Tactic discussion at the start, seconds (0 = off)','Taktikai megbeszélés a játék elején, másodpercben (0 = nincs)')}<input name="tacticSeconds" type="number" min="0" max="900" step="1" required value="${c.tacticSeconds}"></label>
    ${counted.map(kind=>countField(kind,c)).join('')}
    <label>${localize('Arrow range (tiles)','Nyíl hatótávja (mező)')}<input name="bowRange" type="number" min="1" max="15" step="1" required value="${c.bowRange}"></label>
    <label>${localize('Turn order','Körsorrend')} ${picklist('turnOrder',[['fixed',localize('Same circle every round','Minden körben ugyanaz')],['rotate',localize('Same circle, next team starts each round','Ugyanaz a kör, mindig a következő csapat kezd')],['shuffle',localize('Random shuffle every round','Minden körben újrakeverve')]],c.turnOrder)}</label>
    <label>${localize('Joining after the game has started (team games)','Belépés a játék kezdete után (csapatjátékban)')} ${picklist('lateJoin',[['ask',localize('Ask the host first','A játékvezető engedélyével')],['open',localize('Anyone can join','Bárki beléphet')],['no',localize('Not allowed','Nem lehet')]],c.lateJoin)}</label></div>
    ${[['requirePhotos',localize('Require photos for human players (bots exempt)','Kötelező fénykép a játékosoknak (a botok kivételek)')],['assist',tr('Treasure Run · shorter routes for smaller teams')],['crowd',localize('Other teams answer duels too, and choose the winner if they beat both players','A többi csapat is válaszol a párbajokban, és ha jobbak, ők döntenek')],['autoPass',localize('Skip players who are offline or missed two turns','Az offline vagy két kört kihagyó játékosok automatikus passza')]].map(([k,t])=>`<label class="check"><input name="${k}" type="checkbox" ${c[k]?'checked':''}> ${t}</label>`).join('')}
    <small>${localize('Changing the number of teams reassigns seats. Use Challenges to choose duel games.','A csapatszám módosítása újraosztja a helyeket. A párbajjátékokat a Kihívások menüben választhatod ki.')}</small>
    </form></div><div class="setupSave"><small id="pending" role="status"></small><button id="saveSetup" class="primary" form="config">${icon('tick')} ${localize('Save this board','Tábla mentése')}</button></div>`,'editor setupDialog')
  drawEditor()
}
function seats(){
  sheet='seats'
  modal(tr('Players'),`<div class="list seats">${s.p.map(p=>rosterRow(p,true)).join('')||`<p>${tr('Add your first player.')}</p>`}</div>
    <div class="seg">${btn('local',icon('plus')+' '+tr('Local player'))}${btn('bot',icon('bot')+' '+tr('Bot'))}${s.cfg.teams?btn('balance',tr('Auto-balance')):''}</div>
    <small>${tr('Local players share the Mac. Use phones for private answers.')}</small>`)
}
function manage(){
  sheet='manage'
  modal(tr('Manage match'),`<p>${tr('Enable automatic moves for a disconnected phone. Switch back when the player returns.')}</p>
    <form id="timing">${timingFields(s.cfg)}<button class="primary">${localize('Save timers','Idők mentése')}</button></form>
    ${s.p.filter(p=>p.kind==='phone').map(p=>`<div class="spread"><b>${esc(p.name)}</b>${btn('auto:'+p.id,p.auto?tr('Give back control'):tr('Auto-play'))}</div>`).join('')}
    ${s.p.filter(p=>p.kind==='local').map(p=>`<div class="spread"><b>${esc(p.name)}</b>${btn('profile:'+p.id,tr('Edit profile'))}</div>`).join('')}
    <h3>${tr('Recent events')}</h3>${s.log.map(e=>`<small>${esc(eventText(e))}</small>`).join('')}
    ${btn('end',tr('End game and return to lobby'),'wide danger')}`)
}

function importQuestions(raw,csv){
  const parsed=csv?QuizCSV.parse(raw):{bank:JSON.parse(raw)}
  if(parsed.bank)return previewImport(parsed.bank)
  importDraft=parsed;sheet='key'
  modal(tr('Google Forms answer key'),`<p>${tr('Use a response you know is correct. Row 1 means the first response below the header. Check only question columns. Leave out personal information.')}</p>
    <form id="keyForm"><label>${tr('Correct response number')} · ${parsed.count} ${tr('available')}<input required name="row" type="number" min="1" max="${parsed.count}" step="1"></label>
    <div class="questions list">${parsed.columns.map(c=>`<div class="formColumn"><label class="check"><input type="checkbox" name="col" value="${c.i}">${esc(c.name)}</label>${picklist('type'+c.i,[['auto',tr('Auto')],...['text','math','estimate','history'].map(t=>[t,tr(types[t])])],'auto')}</div>`).join('')}</div>
    <small>${localize('Set the type for each selected column. Auto treats numbers as estimates and words as short answers. For four options use the CSV template.','Válaszd ki minden kijelölt oszlop típusát. Automatikus módban a számokból tippverseny, a szövegekből rövid válasz lesz. Négy lehetőséghez használd a CSV-sablont.')}</small>
    <button class="primary">${tr('Review questions')}</button></form>${btn('bankBack',tr('Cancel'),'text')}`)
}
function questionPreview([type,prompt,value,hu]){
  if(type==='charades')return `<div><small>${esc(tr(types[type]))}</small>${esc(localize(prompt,hu?.prompt))}</div>`
  const v=localize(value,hu?.answer)
  return `<div><small>${esc(tr(types[type]))}</small>${esc(localize(prompt,hu?.prompt))} <b>${esc(Array.isArray(v)?v.join(' · '):v)}</b></div>`
}
const promptKey=q=>q[1].split('||')[0].trim().toLowerCase()
function previewImport(bank){
  if(!Array.isArray(bank)||!bank.length||bank.length>500||bank.some(q=>!Array.isArray(q)||!Hex.contests.includes(q[0])||Hex.builtIn.includes(q[0])||typeof q[1]!=='string'||!q[1].trim()))throw Error('Select 1–500 valid questions.')
  const rows=bank.map(QuizCSV.split)
  reviewImport([{name:importName||'',lang:rows.some(q=>q[3])?'both':language,bank:rows}])
}
const languageNames={en:'English',hu:'Magyar'}
function reviewImport(items){
  if(items.some(item=>!item.bank.length||item.bank.length>500))throw Error('Select 1–500 valid questions.')
  for(const item of items)item.name=(item.name||localize('New bank','Új kérdéstár')).slice(0,120)
  pendingImport={items,own:true,target:'new',replace:false}
  showReview()
}
function modeSwitch(action,own){
  return `<div class="seg modeSwitch" role="group" aria-label="${localize('How to use these questions','A kérdések felhasználása')}">
    ${btn(action+':own',localize('Own challenge type','Saját kihívástípus'),own?'on':'soft',`aria-pressed="${own}"`)}${btn(action+':mix',localize('Add to existing categories','Meglévő kategóriákhoz'),own?'soft':'on',`aria-pressed="${!own}"`)}</div>`
}
const modeNote=own=>own?localize('Players can pick it by name in a duel. It draws only from these questions.','A játékosok név szerint választhatják párbajban. Csak ezekből a kérdésekből húz.'):
  localize('Each question joins the game type in its Type column, such as Knowledge quiz or History.','Minden kérdés a Type oszlopa szerinti játékhoz kerül, például Műveltségi kvíz vagy Történelem.')
function orderPicker(b){
  const random=b.order==='random',asked=Math.min(s.askedCounts?.[b.id]||0,b.bank.length)
  return `<label>${localize('Question order','Kérdések sorrendje')} ${picklist('bankOrder',[['cycle',localize('Go through all questions','Végig az összes kérdésen')],['random',localize('True random','Teljesen véletlen')]],random?'random':'cycle')}</label>
    <small>${random?localize('Every question has an equal chance each time, so repeats can happen.','Minden kérdésnek mindig egyenlő az esélye, ezért lehet ismétlődés.'):
      localize('Random order, but no repeats until all have been asked, even across games and restarts. Asked so far: ','Véletlen sorrend, de nincs ismétlés, amíg minden kérdés sorra nem került, új játékban és újraindítás után sem. Eddig feltéve: ')+asked+' / '+b.bank.length}</small>`
}
const languageInput='<input hidden type="file" id="readLanguage" accept=".xlsx,.csv,.tsv,text/csv">'
function showReview(){
  sheet='review'
  const {items,own,target,replace}=pendingImport
  const existing=!own&&target!=='new'
  const count=items.reduce((n,item)=>n+item.bank.length,0)
  modal(tr('Review')+' '+count+' '+tr('challenges'),`${modeSwitch('importMode',own)}
    <small>${existing?localize('The questions go into the bank selected below.','A kérdések a lent kiválasztott kérdéstárba kerülnek.'):modeNote(own)}</small>
    ${own?'':`<label>${localize('Add to','Hova kerüljön')} ${picklist('importTarget',[['new',localize('Standard game types · as a new bank','Alap játéktípusok · új kérdéstárként')],...libraryDraft.map((b,i)=>[String(i),(b.category?localize('Challenge type','Kihívástípus'):localize('Bank','Kérdéstár'))+' · '+tr(b.name)])],target)}</label>`}
    ${existing?`<label class="check"><input type="checkbox" name="importReplace" ${replace?'checked':''}>${localize('Replace the questions already in it','A benne lévő kérdések cseréje')}</label>`:''}
    <div class="list questions">${items.map((item,i)=>{
      const other=item.lang==='en'?'hu':'en'
      return `<section class="importItem">
        ${existing?`<b>${esc(item.name)}</b>`:`<label>${own?localize('Challenge type name','Kihívástípus neve'):localize('Bank name','Kérdéstár neve')}<input name="importName" data-item="${i}" maxlength="120" value="${esc(item.name)}"></label>`}
        ${item.lang==='both'?`<small class="good">English ✓ · Magyar ✓ · ${item.bank.length}</small>`:
          `<div class="seg"><label>${localize('Language of this file','A fájl nyelve')} <select name="importLang" data-item="${i}">${['en','hu'].map(l=>opt(l,languageNames[l],item.lang)).join('')}</select></label>${btn('language:'+other+'.'+i,icon('plus',16)+' '+localize('Add '+(other==='hu'?'Hungarian':'English')+' version',(other==='hu'?'Magyar':'Angol')+' változat hozzáadása'),'soft')}</div>`}
        ${item.bank.map(row=>row[3]?.prompt?'<div class="bilingual">'+questionPreview(row.slice(0,3))+questionPreview([row[0],row[3].prompt,row[3].answer??row[2]])+'</div>':questionPreview(row)).join('')}</section>`
    }).join('')}</div>
    <small>${tr('Check answers before saving. For quizzes the correct option appears first here. Players see a shuffled order.')}</small>
    <div class="seg">${btn('bankBack',tr('Cancel'))}${btn('addImport',localize('Add questions','Kérdések hozzáadása'),'primary')}</div>${languageInput}`)
}
// Questions in a switched-off game type could never appear in a duel.
function enableTypes(rows){for(const q of rows)enabledDraft.add(q[0])}
function addImport(){
  const {items,own,target,replace}=pendingImport
  const unique=(rows,before=[])=>{
    const seen=new Set(before.map(promptKey))
    return rows.filter(q=>{const key=promptKey(q);if(seen.has(key))return false;seen.add(key);return true})
  }
  let added=0,next
  libraryDraft[bankIndex].bank=bankDraft
  if(!own&&target!=='new'){
    const b=libraryDraft[+target],kept=replace?[]:b.bank
    const fresh=unique(items.flatMap(item=>item.bank),kept)
    if(kept.length+fresh.length>500)throw Error('Use up to 500 questions. Try Replace.')
    b.bank=[...kept,...fresh];b.enabled=true;added=fresh.length;next=+target
    if(!b.category)enableTypes(fresh)
  }else{
    if(libraryDraft.length+items.length>50)throw Error('Use 1–50 quiz banks.')
    next=libraryDraft.length
    for(const item of items){
      const bank=unique(item.bank),id='import-'+Date.now()+'-'+Math.random().toString(36).slice(2,8)
      libraryDraft.push({id,name:item.name,enabled:true,...(own?{category:true}:{}),bank})
      added+=bank.length
      if(!own)enableTypes(bank)
    }
  }
  bankIndex=next;bankDraft=libraryDraft[next].bank;pendingImport=null;importDraft=null;showBank()
  toast(localize(added+' questions added. Press Save challenges to apply.',added+' kérdés hozzáadva. A véglegesítéshez mentsd a kihívásokat!'))
}
async function loadFiles(files){
  return Promise.all(files.map(async f=>({name:f.name,path:f.webkitRelativePath||'',
    ...(/\.xlsx$/i.test(f.name)?{data:await f.arrayBuffer()}:{text:await f.text()})})))
}
async function readQuestionFiles(all){
  if(all.length===1&&/\.json$/i.test(all[0].name))return importQuestions(await all[0].text(),false)
  // Skip Excel lock files and anything else that sits in the folder.
  const files=all.filter(f=>/\.(xlsx|csv|tsv)$/i.test(f.name)&&!/^[~.]/.test(f.name))
  if(!files.length)throw Error('No XLSX or CSV question files found.')
  if(files.reduce((sum,f)=>sum+f.size,0)>2*1024*1024)throw Error('Use a file below 2 MB.')
  const loaded=await loadFiles(files)
  if(loaded.length===1&&loaded[0].text!==undefined&&!QuizCSV.parse(loaded[0].text).bank)return importQuestions(loaded[0].text,true)
  reviewImport(QuizCSV.read(loaded,XLSX))
}
function addLanguage(files){
  const [lang,i]=languageTarget.split('.'),found=QuizCSV.read(files,XLSX)
  if(i!==undefined){
    pendingImport.items[+i]=QuizCSV.translate(pendingImport.items[+i],found[0],lang);showReview()
  }else{
    bankDraft=QuizCSV.translate({bank:bankDraft},found[0],lang).bank;showBank()
    toast(localize('Language added. Press Save challenges to apply.','Nyelv hozzáadva. A véglegesítéshez mentsd a kihívásokat!'))
  }
}

const sumNames=()=>({add:localize('Addition','Összeadás'),sub:localize('Subtraction','Kivonás'),mul:localize('Multiplication','Szorzás'),div:localize('Division','Osztás'),mixed:localize('Multiply, then add','Szorzás és összeadás'),brackets:localize('Brackets','Zárójelek'),square:localize('Squares','Négyzetszámok'),power:localize('Higher powers','Magasabb hatványok'),root:localize('Square roots','Négyzetgyök'),percent:localize('Percentages','Százalék')})
const sumExamples={add:'48 + 75',sub:'91 − 36',mul:'14 × 6',div:'84 ÷ 7',mixed:'12 × 4 + 9',brackets:'(8 + 5) × 3',square:'12²',power:'2⁵',root:'√81',percent:'25%'}
function sumOptions(){
  const names=sumNames()
  return `<fieldset class="sumOptions"><legend>${localize('Kinds of sums','Feladattípusok')}</legend>
    ${Hex.sumKinds.map(k=>`<label class="check"><input type="checkbox" data-sum="${k}" ${sumsDraft.kinds.includes(k)?'checked':''}><span>${names[k]}<small>${sumExamples[k]}</small></span></label>`).join('')}
    <label>${localize('Difficulty','Nehézség')}${picklist('sumLevel',[['easy',localize('Easy','Könnyű')],['medium',localize('Medium','Közepes')],['hard',localize('Hard','Nehéz')]],sumsDraft.level)}</label>
  </fieldset>`
}
function gameSwitches(){
  const active=libraryDraft?libraryDraft.filter(b=>b.enabled&&!b.category).flatMap((b)=>b===libraryDraft[bankIndex]?bankDraft:b.bank):bankDraft
  const count=t=>active.filter(q=>q[0]===t).length
  const offered=Hex.contests.filter(t=>enabledDraft.has(t)&&(Hex.builtIn.includes(t)||t==='math'||count(t)))
  const categories=(libraryDraft||[]).filter(b=>b.category)
  const customCount=categories.filter(b=>b.enabled&&b.bank.length).length
  return `<div class="spread"><h3>${localize('Duel games','Párbajjátékok')}</h3><span class="gameCount">${offered.length+customCount} / ${Hex.contests.length+categories.length}</span></div>
    <div class="seg presets">${btn('preset:all',localize('All','Mind'))}${btn('preset:knowledge',localize('Knowledge only','Csak tudás'))}${btn('preset:none',localize('Off','Ki'))}</div>
    ${Hex.contests.map(t=>{
      const n=count(t),note=Hex.builtIn.includes(t)?localize('Built in','Beépített'):t==='math'&&!n?localize('Generated','Generált'):
        !n?localize('Add a prompt to use','Nincs feladat'):t==='physical'?n+localize(' · Host judges',' · A játékvezető dönt'):t==='charades'?n+localize(' · Teammates guess',' · Csapattársak tippelnek'):n+localize(' questions',' kérdés')
      return `<label class="check gameSwitch"><span>${tr(types[t])}<small>${note}</small></span><input type="checkbox" role="switch" aria-label="${tr(types[t])}" data-contest="${t}" ${enabledDraft.has(t)?'checked':''}></label>${t==='math'&&!n&&enabledDraft.has(t)?sumOptions():''}`
    }).join('')}
    ${categories.map(b=>`<label class="check gameSwitch"><span>${esc(b.name)}<small>${b.bank.length}${localize(' questions · this bank only',' kérdés · csak ebből a kérdéstárból')}</small></span><input type="checkbox" role="switch" aria-label="${esc(b.name)}" data-bank="${libraryDraft.indexOf(b)}" ${b.enabled?'checked':''}></label>`).join('')}
    <small class="${offered.length+customCount?'':'warn'}">${!offered.length&&!customCount?localize('No duels. Players can share a tile. Bows have their own setting.','Nincs párbaj. A játékosok egy mezőn állhatnak. Az íjak külön állíthatók.'):
      localize('The defender chooses from enabled games. In-room contests need two human players.','A védő a bekapcsolt játékok közül választ. A helyszíni próbához két ember kell.')}</small>`
}
function refreshSwitches(){
  if($('#gameSwitches'))$('#gameSwitches').innerHTML=gameSwitches()
}
function showBank(){
  sheet='bank'
  if(!libraryDraft){libraryDraft=[{id:'custom',name:'Custom challenges',enabled:true,bank:bankDraft}];bankIndex=0}
  libraryDraft[bankIndex].bank=bankDraft
  enabledDraft??=new Set(Hex.contests.filter(t=>s.cfg[t]))
  sumsDraft??={kinds:[...s.cfg.sums.kinds],level:s.cfg.sums.level}
  modal(tr('Challenges'),`<div class="bankLayout">
    <section id="gameSwitches">${gameSwitches()}</section>
    <section class="bankEditor">
      <h3>${localize('Quiz banks','Kérdéstárak')}</h3>
      ${libraryDraft.map((b,i)=>`<div class="spread"><label class="check"><input type="checkbox" role="switch" data-bank="${i}" ${b.enabled?'checked':''}>${esc(tr(b.name))} · ${b.bank.length}</label>${btn('selectBank:'+i,localize('Edit','Szerkesztés'),i===bankIndex?'on':'')}</div>`).join('')}
      <small>${localize('Switch banks independently. Save challenges to apply.','A kérdéstárak külön kapcsolhatók. A véglegesítéshez mentsd a kihívásokat!')}</small>
      <label>${localize('Bank name','Kérdéstár neve')}<input name="bankName" maxlength="120" value="${esc(libraryDraft[bankIndex].name)}"></label>
      ${modeSwitch('bankMode',!!libraryDraft[bankIndex].category)}<small>${modeNote(!!libraryDraft[bankIndex].category)}</small>
      ${orderPicker(libraryDraft[bankIndex])}
      <div class="seg">${btn('language:en',localize('Import English version','Angol változat importálása'))}${btn('language:hu',localize('Import Hungarian version','Magyar változat importálása'))}${languageInput}</div>
      <div class="spread"><h3>${tr('Challenge bank')} · ${bankDraft.length}</h3>${btn('xlsxTemplate',localize('XLSX template','XLSX sablon'),'text')}${btn('template',tr('Get CSV template'),'text')}</div>
      <div class="seg">${btn('importBank',icon('plus',16)+' '+localize('Import XLSX / CSV / JSON','XLSX / CSV / JSON importálása'),'soft')}${btn('importFolder',icon('plus',16)+' '+localize('Import folder','Mappa importálása'),'soft')}${btn('exportBank',tr('Export'))}<input hidden type="file" id="readBank" multiple accept=".xlsx,.json,.csv,.tsv,text/csv"><input hidden type="file" id="readFolder" webkitdirectory multiple></div>
      <small>${localize('Both languages can be in one workbook (en and hu worksheets) or in separate files such as geo-en.xlsx and geo-hu.xlsx. One language is enough to start.','A két nyelv lehet egy munkafüzetben (en és hu munkalap) vagy külön fájlban, például geo-en.xlsx és geo-hu.xlsx. Kezdésnek egy nyelv is elég.')}</small>
      <small>${localize('Select the files together or import their folder. Keep the same row order and answer columns in both languages.','Jelöld ki együtt a fájlokat, vagy importáld a mappájukat! A sorok sorrendje és a megoldások oszlopa egyezzen meg a két nyelvben.')}</small>
      <small>${localize('Import any subject, including math. Your math questions replace generated sums while present. Rock, paper, scissors and tic-tac-toe need no question bank.','Bármilyen témát importálhatsz. Saját matekfeladatok esetén ezeket használjuk a generált példák helyett. A kő, papír, olló és az amőba nem igényel feladatokat.')}</small>
      <details class="compose"><summary>${tr('Add challenge')}</summary>
      <form id="question">${picklist('kind',Hex.contests.filter(t=>!Hex.builtIn.includes(t)).map(t=>[t,tr(types[t])]),'estimate')}
        <small>${localize('Bilingual fields use English || Magyar. Enter a number only once.','Kétnyelvű mezőkben az English || Magyar mintát kövesd. Számot elég egyszer megadni.')}</small>
        <input required name="prompt" maxlength="364" placeholder="${tr('Write a question or task')}">
        <div id="options" hidden>${[tr('Correct answer'),tr('Alternative 1'),tr('Alternative 2'),tr('Alternative 3')].map((txt,i)=>`<input name="option${i}" maxlength="244" placeholder="${txt}">`).join('')}</div>
        <div class="seg"><input name="number" type="number" step="any" placeholder="${tr('Numerical answer')}" required><button>${tr('Add challenge')}</button></div>
      </form></details>
      <div class="list questions">${bankDraft.map((row,i)=>`<div class="spread">${questionPreview(row)}${ib('delete:'+i,'close',tr('Remove question'),'quiet')}</div>`).join('')}</div>
    </section>
  </div><div class="seg bankSave">${btn('close',tr('Cancel'))}${btn('saveBank',localize('Save challenges','Kihívások mentése'),'primary')}</div>`,'bankDialog')
}
function balanceText(map=s.map){
  const cost=map.costs,diff=Math.max(...cost)-Math.min(...cost)
  return `<h3>${tr('Route balance')}</h3><small>${tr('Estimated turns including portals, excluding boosts and rivals. Empty teams count as one runner.')}</small>
    <div class="costs">${cost.map((c,t)=>`<div>${teamText(t)} <b>${c}</b></div>`).join('')}</div>
    <small>${map.assisted?tr('Smaller teams get first choice of the shortest round trips. The gap is intentional.'):''}</small>
    <strong class="${diff>1&&!map.assisted?'warn':'good'}">${localize('Gap of '+diff+' turn'+(diff===1?'':'s'),'Különbség · '+diff+' kör')}</strong>`
}
function drawEditor(){
  const canvas=$('#canvas')
  if(!canvas||!draft)return
  const seat=p=>draft.seats?.[p.id]||{}
  canvas.innerHTML=Art.board({...s,cfg:draft.cfg,map:draft.map,bags:draft.map.bases.map(()=>[]),
    chest:draft.cfg.goal==='vault'?draft.map.vault:null,p:s.p.map(p=>({...p,...seat(p)}))},{edit:[...walls]})
  const locked=s.phase!=='lobby',open=draft.cfg.open
  for(const name of ['undo','clear','shuffle','importMap','fit']){
    const button=$(`[data-do="${name}"]`)
    if(button)button.disabled=locked||name==='undo'&&!historyStack.length||name==='clear'&&open||name==='fit'&&s.p.length<2
  }
  if($('#metrics'))$('#metrics').innerHTML=balanceText(draft.map)
  if($('#density'))$('#density').hidden=open
  canvas.classList?.toggle('editingDisabled',locked||open)
  draftStatus()
}
function help(){
  sheet='help'
  modal(tr('How to play'),`<div class="help"><h3>${art(0)} ${tr('Relic Hunt')}</h3><p>${tr('Visit every different crystal. Each team can claim each one once. Your team keeps the set even if you lose a duel.')}</p>
    <h3>${art('chest')} ${tr('Treasure Run')}</h3><p>${tr('Bring the chest back to your starting flag. The host can give smaller teams a shorter route. A defeat drops it on the spot.')}</p>
    <h3>${icon('users')} ${tr('Turns')}</h3><p>${tr('Every teammate moves once, in any order. Go one hex, pass or fire. Striped yellow bars block travel. Green arrows mark open steps. Red swords mean a duel. Avatar rings and flags match your team color. Allies may share a tile. A stacked defense loses one player per duel, starting with the carrier. All starting flags are safe and can be shared.')}</p>
    <h3>${icon('swords')} ${tr('Duels')}</h3><p>${tr('The defender has 15 seconds to pick an enabled game. The correct answer or closer guess wins. In mental math and closest guess, the faster player wins if both are exactly right. Every other tied result, including two wrong answers, switches to rock-paper-scissors. Matching rock-paper-scissors hands start another RPS round. The loser returns to base. With no available game, players may share the tile.')}</p><small>${tr('You can have two duels at once.')}</small>
    <h3>${frame(Art.portal(1),32)} ${tr('Portals')}</h3><p>${tr('Land on a colored tile to jump immediately to the matching tile: same color, solid or dashed edge. Passing over a portal skips the jump. Rivals can defend either end.')}</p>
    <h3>${art('bow')} ${tr('Bow')}</h3><p>${localize('Shoot once in a straight line, up to '+(s?.cfg.bowRange??5)+' clear tiles. The first player blocks the shot. Recover the bow where it lands.','Lőj egyenes vonalban legfeljebb '+(s?.cfg.bowRange??5)+' mezőre! Az első játékos megállítja a nyilat. Az íj a találat helyén marad.')}</p>
    <h3>${art('dash')} ${tr('Speed tiles')}</h3><p>${tr('Choose a direction, then tap a numbered hex on the map. The number tells you how many steps you will take. Only the landing tile pays out.')}</p>
    <h3>${art('chariot')} ${tr('Chariot of fire')}</h3><p>${localize('Like Elijah’s in the Bible (2 Kings 2:11). Yours until you are defeated. Every move can go one step further, and it adds to speed tiles: ×2 becomes 3 steps. It drops where you fall, so whoever beats you can take it.','Mint Illés próféta szekere a Bibliában (2Kir 2,11). A tiéd, amíg le nem győznek. Minden lépésnél eggyel messzebb juthatsz, és a gyorsítókhoz is hozzáadódik: a ×2-ből 3 lépés lesz. Ott marad, ahol legyőztek, így az ellenfeled elviheti.')}</p></div>`)
}


function saveData(name,value,csv=false){
  const link=document.createElement('a')
  link.download=name+(csv?'.csv':'.json')
  link.href=URL.createObjectURL(new Blob([csv?value:JSON.stringify(value,null,2)],{type:csv?'text/csv;charset=utf-8':'application/json'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)
}
function act(m){
  if(!who())return
  const actor=selectedDuel?duelActor((s.duels||[]).find(d=>d.id===selectedDuel))||who():who()
  const body={turn:s.turn,duel:selectedDuel??s.duel?.id,...m}
  if(admin)body.as=actor.id
  selected=null;laneDir=null;mode='move'
  return send(body)
}
function destination(to){
  const a=s.actions[who()?.id]?.find(a=>a.to===to&&a.op===mode&&(laneDir==null||a.d===laneDir))
  if(!a)return
  inspect=null
  if(a.target){laneDir=null;selected=to;render();$('.choice')?.scrollIntoView?.({block:'nearest'})}
  else act(a)
}
function rerenderModal(){
  if(sheet==='seats')seats()
  if(sheet==='manage')manage()
}
async function hostUpdate(m){
  if(!await send(m))return false
  rerenderModal()
  return true
}
async function handleButton(name,v){
  switch(name){
    case 'dismissDuel':dismissedDuel=s.outcome?.id;render();break
    case 'dismiss':dismissed=s.result?.id;render();break
    case 'room':case 'close':return closePanel()
    case 'audio':
      audioCtx??=new (window.AudioContext||window.webkitAudioContext)()
      await audioCtx.resume();muted=!muted;sound('pickup');render();break
    case 'project':
      if(offline){projectorOnly=true;render();toast('Practice display. Use the back arrow to return to controls.')}
      else window.open('/board?i='+urlIndex,'_blank','noopener')
      break
    case 'fullscreen':
      if(document.fullscreenElement)document.exitFullscreen()
      else document.documentElement.requestFullscreen?.()
      break
    case 'back':projectorOnly=false;render();break
    case 'help':help();break
    case 'qr':sheet='qr';modal(tr('Join on your phone'),qr(true));break
    case 'wifi':wifiSettings();break
    case 'joinCard':storage.set('joinCard',storage.get('joinCard')==='closed'?'open':'closed');render();break
    case 'copy':
      try{await navigator.clipboard.writeText(s.urls[urlIndex]);toast('Join address copied')}
      catch{toast(s.urls[urlIndex])}break
    case 'address':urlIndex=(urlIndex+1)%s.urls.length;render();if(sheet==='qr')modal(tr('Join on your phone'),qr(true));break
    case 'seats':seats();break
    case 'settings':case 'setup':settings();break
    case 'manage':manage();break
    case 'local':portraitDraft=null;sheet='local';formAvatar=firstAvailable();modal(tr('Local player'),joinForm(true));break
    case 'profile':editProfile(+v);break
    case 'admit':{const [id,to]=v.split('.');await send({op:'admit',id:+id,team:+to});break}
    case 'decline':await send({op:'decline',id:+v});break
    case 'withdraw':await send({op:'withdraw'});break
    case 'rejoin':await send({op:'rejoin',id:+v});break
    case 'imBack':await act({op:'back'});break
    case 'tip':act({op:'tip',value:+v});break
    case 'pick':act({op:'pick',value:+v});break
    case 'auto':await hostUpdate({op:'takeover',id:+v});break
    case 'avatar':formAvatar=+v;chooseAsset(null);break
    case 'camera':$('#cameraFile').click();break
    case 'upload':$('#photoFile').click();break
    case 'resetPhoto':if(avatarTaken(formAvatar))formAvatar=firstAvailable();chooseAsset(null);break
    case 'pin':laneDir=null;inspect=inspect===+v?null:+v;selected=null;mode='move';render();break
    case 'unpin':inspect=null;render();break
    case 'remove':await hostUpdate({op:'remove',id:+v});break
    case 'bot':await hostUpdate({op:'add',bot:true});break
    case 'balance':await hostUpdate({op:'balance'});break
    case 'generate':if(await send({op:'generate'}))toast('Map set up for the joined players.');break
    case 'fit':{
      const plan=Hex.playerPlan(s.p.length),form=$('#config')
      for(const k of ['teams','radius','count']){draft.cfg[k]=plan[k];if(form?.elements?.[k])form.elements[k].value=plan[k]}
      draft.cfg.seed=Math.floor(Math.random()*999999);draft.walls=null;historyStack=[]
      await refreshDraft();break
    }
    case 'ready':act({op:'ready'});break
    case 'demo':case 'start':case 'pause':case 'skip':await send({op:name});break
    case 'return':await send({op:'lobby'});break
    case 'end':modal(tr('End this game?'),`<p>${tr('Scores and positions will reset. Players stay in the room.')}</p>${btn('return',tr('End game'),'wide danger')}`);break
    case 'editor':settings();break
    case 'undo':if(historyStack.length)await editWalls(historyStack.pop());break
    case 'clear':historyStack.push(walls);await editWalls(new Set());break
    case 'shuffle':{
      const open=$('#config')?.elements?.open;if(open)open.value='0'
      draft.cfg.seed=Math.floor(Math.random()*999999);draft.cfg.open=false;draft.walls=null;historyStack=[]
      await refreshDraft();break
    }
    case 'exportMap':saveData('RelicRun-maze',{cfg:draftCfg(),walls:[...walls]});break
    case 'importMap':$('#readMap').click();break
    case 'bank':libraryDraft=JSON.parse(JSON.stringify(s.banks||[{id:'custom',name:'Custom challenges',enabled:true,bank:s.bank}]));bankIndex=0;bankDraft=libraryDraft[0].bank;enabledDraft=null;sumsDraft=null;showBank();break
    case 'selectBank':libraryDraft[bankIndex].bank=bankDraft;bankIndex=+v;bankDraft=libraryDraft[bankIndex].bank;showBank();break
    case 'preset':
      enabledDraft=new Set(Hex.contests.filter(t=>v==='all'||v==='knowledge'&&![...Hex.builtIn,'physical','charades'].includes(t)))
      for(const b of libraryDraft.filter(b=>b.category))b.enabled=v==='all'||v==='knowledge'&&b.bank.every(q=>q[0]!=='physical')
      showBank();break
    case 'delete':bankDraft.splice(+v,1);showBank();break
    case 'saveBank':
      if(await send({op:'bank',banks:libraryDraft.map((b,i)=>({...b,bank:i===bankIndex?bankDraft:b.bank})),enabled:[...enabledDraft],sums:sumsDraft})){
        storage.set('banks',JSON.stringify(s.banks))
        storage.set('enabled',JSON.stringify([...enabledDraft]))
        storage.set('sums',JSON.stringify(sumsDraft))
        closePanel();toast(localize('Challenges saved','Kihívások mentve'))
      }
      break
    case 'bankBack':importDraft=null;pendingImport=null;showBank();break
    case 'xlsxTemplate':XLSX.writeFile(QuizCSV.toWorkbook(QuizCSV.paired([{name:'template-en.csv',text:'Type,Question,Correct answer,Option A,Option B,Option C,Option D\nquiz,Capital of Hungary?,B,London,Budapest,Paris,Rome'}, {name:'template-hu.csv',text:'Type,Question,Correct answer,Option A,Option B,Option C,Option D\nquiz,Magyarország fővárosa?,B,London,Budapest,Párizs,Róma'}]),XLSX),'quiz-template.xlsx');break
    case 'template':saveData('quiz-template',QuizCSV.template,true);break
    case 'importBank':$('#readBank').click();break
    case 'importFolder':$('#readFolder').click();break
    case 'language':languageTarget=v;$('#readLanguage').click();break
    case 'importMode':pendingImport.own=v==='own';showReview();break
    case 'addImport':addImport();break
    case 'bankMode':
      libraryDraft[bankIndex].category=v==='own'
      if(v!=='own')enableTypes(bankDraft)
      showBank();break
    case 'exportBank':XLSX.writeFile(QuizCSV.toWorkbook(bankDraft,XLSX),'RelicRun-challenges.xlsx');break
    case 'phoneMap':phoneMap=!phoneMap;render();break
    case 'seat':laneDir=null;inspect=null;localSeat=+v;selected=null;mode='move';render();break
    case 'pass':case 'switch':act({op:name});break
    case 'aim':case 'walk':case 'cancel':laneDir=null;selected=null;mode=name==='aim'?'shoot':'move';render();break
    case 'dir':{
      const opts=s.actions[who().id].filter(a=>a.d===+v&&a.op===mode)
      if(opts.length===1)destination(opts[0].to)
      else if(opts.length){laneDir=+v;selected=null;inspect=null;render();$('.laneChoice')?.scrollIntoView?.({block:'nearest'})}
      break
    }
    case 'choose':act({op:'choose',type:v});break
    case 'fire':case 'attack':{
      const a=s.actions[who().id].find(m=>m.to===selected&&m.op===mode)
      if(a)act(a);break
    }
    case 'judge':await send({op:'judge',duel:selectedDuel??s.duel.id,id:v==='tie'?null:+v});break
    case 'tic':act({op:'answer',value:+v});break
    case 'hand':act({op:'answer',value:+v});break
  }
}
document.addEventListener('click',e=>{
  if(e.target.classList.contains('shade')){
    if(draft?.dirty)return toast(localize('Save this board, or close it with ×.','Mentsd el a táblát, vagy zárd be az × gombbal.'))
    return closePanel()
  }
  const b=e.target.closest('[data-do]'),tile=e.target.closest('[data-tile]')
  if(b&&!b.disabled){
    selectedDuel=Number(b.closest('[data-duel]')?.dataset.duel)||null
    handleButton(...b.dataset.do.split(':')).catch(err=>toast(err.message)).finally(()=>selectedDuel=null)
  }
  else if(tile)destination(tile.dataset.tile)
})
function release(){
  clearTimeout(pressTimer)
  pressTimer=setTimeout(()=>{
    if(swipe)return // Lifting the finger comes back here.
    pressing=false
    const waiting=renderPending;renderPending=null
    if(waiting)redraw(waiting.before)
  },60)
}
document.addEventListener('pointerdown',()=>{pressing=true;clearTimeout(pressTimer);pressTimer=setTimeout(release,1500)})
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,release)
function edgeStroke(node){
  const id=node?.dataset.wall
  if(!id||paint.ids.has(id))return
  paint.ids.add(id)
  if(paint.draw)walls.add(id);else walls.delete(id)
  node.style.stroke=paint.draw?'#7affd8':'#0a3846';node.style.strokeWidth=9
}
document.addEventListener('pointerdown',e=>{
  const id=e.target.dataset.wall
  if(sheet!=='setup'||!id)return
  if(s.phase!=='lobby'||draft.cfg.open||Number($('#config [name=radius]')?.value)!==draft.cfg.radius)return
  e.preventDefault();historyStack.push(new Set(walls))
  paint={ids:new Set(),draw:!walls.has(id)};edgeStroke(e.target)
})
document.addEventListener('pointermove',e=>{if(paint)edgeStroke(document.elementFromPoint(e.clientX,e.clientY))})
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{if(paint){paint=null;if(sheet==='setup')editWalls(walls)}})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(sheet)closePanel()
    else if(laneDir!=null){laneDir=null;render()}
  }
  if(e.target.dataset?.tile&&['Enter',' '].includes(e.key)){e.preventDefault();destination(e.target.dataset.tile)}
})
document.addEventListener('change',async e=>{
  const n=e.target
  if(n.name==='language')return changeLanguage(n.value)
  if(n.form?.id==='config'){await refreshDraft();return}
  if(n.name==='importLang'){pendingImport.items[+n.dataset.item].lang=n.value;showReview();return}
  if(n.name==='importTarget'){pendingImport.target=n.value;showReview();return}
  if(n.name==='importReplace'){pendingImport.replace=n.checked;return}
  if(n.name==='bankName'){libraryDraft[bankIndex].name=n.value.trim()||libraryDraft[bankIndex].name;n.value=libraryDraft[bankIndex].name;refreshSwitches();return}
  if(n.name==='bankOrder'){libraryDraft[bankIndex].order=n.value;showBank();return}
  if(n.dataset.bank!==undefined){libraryDraft[+n.dataset.bank].enabled=n.checked;showBank();return}
  if(n.name==='sumLevel'){sumsDraft.level=n.value;return}
  if(n.dataset.sum){
    const kinds=Hex.sumKinds.filter(k=>k===n.dataset.sum?n.checked:sumsDraft.kinds.includes(k))
    if(kinds.length)sumsDraft.kinds=kinds
    else{n.checked=true;toast(tr('Pick at least one kind of sum.'))}
    return
  }
  if(n.dataset.contest){
    if(n.checked)enabledDraft.add(n.dataset.contest)
    else enabledDraft.delete(n.dataset.contest)
    refreshSwitches()
    $('#gameSwitches [data-contest="'+n.dataset.contest+'"]')?.focus()
    return
  }
  if(n.dataset.team)return hostUpdate({op:'team',id:+n.dataset.team,team:+n.value})
  if(n.name==='kind'){
    const a=$('[name=number]');a.hidden=['physical','quiz','charades'].includes(n.value);a.required=!a.hidden
    a.type=n.value==='text'?'text':'number';a.value='';a.placeholder=n.value==='text'?tr('Correct text'):tr('Numerical answer')
    $('[name=prompt]').placeholder=n.value==='charades'?tr('Write a word or phrase to act out'):tr('Write a question or task')
    $('#options').hidden=n.value!=='quiz'
    document.querySelectorAll('#options input').forEach(x=>x.required=n.value==='quiz')
  }
  if(n.type!=='file'||!n.files[0])return
  try{
    const files=Array.from(n.files),file=files[0];n.value=''
    if(['cameraFile','photoFile'].includes(n.id)){
      const submit=n.form.querySelector('button:not([type])')
      submit.disabled=true
      try{
        const pic=await resizePortrait(file)
        if(n.isConnected)chooseAsset(pic)
      }finally{submit.disabled=false}
      return
    }
    if(n.id!=='readFolder'&&files.reduce((sum,f)=>sum+f.size,0)>2*1024*1024)throw Error('Use a file below 2 MB.')
    if(n.id==='readLanguage')return addLanguage(await loadFiles([file]))
    if(['readBank','readFolder'].includes(n.id)){
      importName=file.name.replace(/(?:[-_. ](?:en|hu))?\.[^.]+$/i,'')
      return await readQuestionFiles(files)
    }
    const raw=await file.text()
    if(n.id==='readMap'){
      const data=JSON.parse(raw)
      if(!data.cfg||!Array.isArray(data.walls))throw Error('Pick a maze export.')
      const cfg={...draft.cfg,open:false,assist:true,portals:0,bowCount:null,boostCount:null,chariotCount:null,...data.cfg}
      const result=await askPreview({cfg,walls:data.walls})
      historyStack=[];settings({...result,walls:data.walls,dirty:true,error:null})
    }
  }catch(err){toast(err.message)}
})
document.addEventListener('input',e=>{if(e.target.form?.id==='config')queueDraft();if(e.target.name==='density')$('#density output').textContent=e.target.value+'%';if(e.target.name==='value')answerDraft=e.target.value;if(e.target.name==='importName')pendingImport.items[+e.target.dataset.item].name=e.target.value.trim()||localize('New bank','Új kérdéstár')})
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const f=e.target,data=Object.fromEntries(new FormData(f))
  if(f.id==='profile')return saveProfile()
  if(f.id==='wifiForm'){
    if(await send({op:'wifi',name:data.name,password:data.password,show:!!data.show})){
      closePanel();toast(data.name.trim()?localize('Wi-Fi saved','Wi-Fi mentve'):localize('Wi-Fi removed','Wi-Fi törölve'))
    }
    return
  }
  if(['join','local'].includes(f.id)){
    const local=f.id==='local'
    if(await send({op:local?'add':'join',name:data.name,avatar:formAvatar,team:+data.team,photo:portraitDraft})){
      portraitDraft=null
      if(local)seats()
    }
  }
  if(f.id==='keyForm'){
    try{previewImport(importDraft.read(Number(data.row)-1,new FormData(f).getAll('col').map(Number),Object.fromEntries(importDraft.columns.map(c=>[c.i,data['type'+c.i]]))))}
    catch(err){toast(err.message)}
  }
  if(f.id==='config')return saveSetup()
  if(f.id==='question'){
    if(!data.prompt.trim())return
    const row=[data.kind,data.prompt]
    if(data.kind==='quiz')row.push([0,1,2,3].map(i=>data['option'+i]))
    else if(data.kind==='text')row.push(data.number)
    else if(!['physical','charades'].includes(data.kind))row.push(+data.number)
    bankDraft.unshift(row);showBank()
  }
  if(f.id==='timing'&&await send({op:'timing',seconds:+data.seconds,duelSeconds:+data.duelSeconds}))toast(localize('Timers saved','Idők mentve'))
  if(f.id==='tip'){
    selectedDuel=Number(f.closest('[data-duel]')?.dataset.duel)||null
    const d=(s.duels||[]).find(d=>d.id===selectedDuel)
    f.querySelector?.('input')?.blur?.()
    if(d)await act({op:'tip',value:d.type==='text'?data.value:Number(data.value)})
    selectedDuel=null
  }
  if(f.id==='guess'){
    selectedDuel=Number(f.closest('[data-duel]')?.dataset.duel)||null
    await act({op:'answer',value:s.duel.type==='text'?data.value:Number(data.value)})
    selectedDuel=null
  }
  if(f.id==='charadesGuess'){
    selectedDuel=Number(f.closest('[data-duel]')?.dataset.duel)||null
    const box=f.querySelector?.('input')
    if(box)box.value=''
    await act({op:'answer',value:data.value})
    selectedDuel=null
  }
})
async function init(){
  if(projectorOnly)urlIndex=Math.max(0,parseInt(new URLSearchParams(location.search).get('i'),10)||0)
  $('#sky').innerHTML=Art.forest()
  setInterval(updateClock,250)
  if(offline){
    practice=new Game()
    practice.admin({op:'config',cfg:{teams:0}})
    practice.add(localize('You','Te'),0,'local')
    for(let i=1;i<6;i++)practice.add(null,null,'bot')
    try{if(storage.get('banks'))practice.admin({op:'bank',banks:JSON.parse(storage.get('banks')),enabled:storage.get('enabled')?JSON.parse(storage.get('enabled')):undefined});else if(storage.get('questions'))practice.admin({op:'bank',bank:JSON.parse(storage.get('questions')),enabled:storage.get('enabled')?JSON.parse(storage.get('enabled')):undefined})}catch{}
    try{if(storage.get('sums'))practice.admin({op:'config',cfg:{sums:JSON.parse(storage.get('sums'))}})}catch{}
    try{practice.restoreAsked(JSON.parse(storage.get('asked')))}catch{}
    connection='';receive(JSON.parse(JSON.stringify(practice.view(null,true))))
    setInterval(()=>{if(practice.tick())receive(JSON.parse(JSON.stringify(practice.view(null,true))))},100)
  }else{
    if(admin){
      const res=await fetch('/host-key')
      if(!res.ok)throw Error(localize('Open the host page on the Mac. ','A Macen nyisd meg a játékvezető oldalát! ')+'http://127.0.0.1:'+location.port+'/host')
      key=(await res.json()).key
    }
    connect()
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)connect()})
    window.addEventListener?.('online',connect)
    // Browsers stop retrying after some errors. Start again, also on the projector.
    setInterval(()=>{if(source?.readyState===2)connect()},3000)
    // Tells the server this phone is still here, even if the Wi-Fi drops without a goodbye.
    if(phone)setInterval(ping,10000)
  }
}
init().catch(err=>{stage.innerHTML=`<main class="phone"><div class="panel">${esc(err.message)}</div></main>`})

