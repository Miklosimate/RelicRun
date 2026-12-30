// The only authority for turns, positions, pickups, duels and bot decisions.
const Game = ((H,M,S,K)=>{
  const defaultBanks=typeof require==='function'?require('./quiz-banks')():SampleBanks
  const defaultBank=defaultBanks.find(b=>b.id==='builtin/builtin').bank
  const bots=['Rusty','Sage','Mochi','Pip','Blaze','Ivy','Pebble','Luna','Sky','Olive','Rory','Dash','Ash','Finn','Nova']
  const choices=['Rock','Paper','Scissors']
  const check=(test,msg)=>{if(!test)throw Error(msg)}
  const pick=a=>a[Math.floor(Math.random()*a.length)]
  const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
  function cleanBank(bank){
    check(Array.isArray(bank)&&bank.length<=500,'Use up to 500 challenges.')
    return bank.map(raw=>{
      check(Array.isArray(raw),'Check the challenge category and prompt.')
      // English || Hungarian works in both CSV and the manual editor.
      const pair=v=>typeof v==='string'?v.split('||').map(x=>x.trim()):[v]
      const [type,prompt,value,translation]=raw
      const [en,hu]=pair(prompt)
      const choices=Array.isArray(value)?value.map(pair):null
      const base=cleanQuestion([type,en,choices?choices.map(c=>c[0]):pair(value)[0]])
      const saved=defaultBank.find(row=>row[0]===type&&row[1]===en&&JSON.stringify(row[2]??null)===JSON.stringify(base[2]??null))
      const second=translation??(hu||choices?.some(c=>c.length>1)||pair(value).length>1?
        {prompt:hu||en,answer:choices?choices.map(c=>c[1]??c[0]):pair(value)[1]}:saved?.[3])
      if(second){
        const [_,promptHU,answerHU]=cleanQuestion([type,second.prompt,['quiz','text'].includes(type)?second.answer??base[2]:base[2]])
        base[3]={prompt:promptHU}
        if(['quiz','text'].includes(type))base[3].answer=answerHU
      }
      return base
    })
  }
  function cleanQuestion(q){
      check(Array.isArray(q)&&H.contests.includes(q[0])&&!H.builtIn.includes(q[0])&&typeof q[1]==='string'&&q[1].trim().length>0&&q[1].length<=1000,'Check the challenge category and prompt.')
      if(q[0]==='quiz'){
        const answers=q[2]
        check(Array.isArray(answers)&&answers.length===4&&answers.every(v=>typeof v==='string'&&v.trim()&&v.length<=120)&&
          new Set(answers.map(v=>v.trim().toLowerCase())).size===4,'A quiz needs four different options.')
        return [q[0],q[1].trim(),answers.map(v=>v.trim())]
      }
      if(q[0]==='text'){
        check(typeof q[2]==='string'&&q[2].trim()&&q[2].length<=120,'Supply a short text answer.')
        return ['text',q[1].trim(),q[2].trim()]
      }
      if(q[0]==='physical')return [q[0],q[1].trim()]
      if(q[0]==='charades')return [q[0],q[1].trim(),undefined]
      check(Number.isFinite(q[2])&&Math.abs(q[2])<=1e12,'Give each quiz a numerical answer.')
      return [q[0],q[1].trim(),q[2]]
  }
  function cleanBanks(banks){
    check(Array.isArray(banks)&&banks.length>0&&banks.length<=50,'Use 1–50 quiz banks.')
    const ids=new Set()
    const result=banks.map(b=>{
      check(b&&typeof b.id==='string'&&b.id.length<=160&&!ids.has(b.id)&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=120&&typeof b.enabled==='boolean','Check quiz bank names and switches.')
      check(b.category===undefined||typeof b.category==='boolean','Check quiz bank names and switches.')
      check(b.order===undefined||['cycle','random'].includes(b.order),'Check the question order.')
      ids.add(b.id)
      // Without an order, a bank asks every question once before repeating any.
      return {id:b.id,name:b.name.trim(),enabled:b.enabled,...(b.category?{category:true}:{}),...(b.order==='random'?{order:'random'}:{}),bank:cleanBank(b.bank)}
    })
    check(result.reduce((n,b)=>n+b.bank.length,0)<=5000,'Use up to 5000 questions across banks.')
    return result
  }
  const normalize=x=>String(x).normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()
  const exact=(d,v)=>v!==undefined&&(['text','charades'].includes(d.type)?[d.answer,d.answerHU].some(a=>a!=null&&normalize(a)===normalize(v)):v===d.answer)
  // When both players are exactly right in these games, the first locked answer wins.
  const speed=['math','estimate']
  // Duels that whole teams can answer together from their phones.
  const questions=['quiz','text','math','history','estimate']
  const GRACE=10000
  // How long every screen shows the correct answer. At least five seconds, plus a little for slow Wi-Fi.
  const REVEAL=6000
  // Identifies a question in the asked list, across games and restarts.
  const questionKey=q=>q[0]+'|'+q[1]
  class Room {
    get duel(){return this.duels?.[0]||null}
    set duel(value){this.duels=value?[value]:[]}
    duelFor(id){return this.duels.find(d=>d.id===id)}
    replaceDuel(duel,oldId=duel.id){
      const i=this.duels.findIndex(d=>d.id===oldId)
      if(i<0)this.duels.push(duel)
      else this.duels[i]=duel
      this.refreshDeadline()
    }
    removeDuel(id){
      this.duels=this.duels.filter(d=>d.id!==id)
      if(!this.duels.length&&this.turnLeft){
        this.turnDeadline=Date.now()+this.hold()+this.turnLeft
        this.turnLeft=0
      }
      this.refreshDeadline()
    }
    refreshDeadline(){
      this.deadline=this.duels.length?Math.min(...this.duels.map(d=>d.deadline)):this.turnDeadline||0
    }
    dueling(id){return this.duels.some(d=>d.a===id||d.b===id)}
    constructor(){
      this.cfg={radius:5,seed:934,goal:'hunt',count:4,teams:3,seconds:30,turnOrder:'rotate',bows:true,bowCount:null,boosts:true,boostCount:null,chariots:true,chariotCount:null,open:false,density:33,assist:true,portals:null,requirePhotos:false,bowRange:5,duelSeconds:40,crowd:true,autoPass:true,tacticSeconds:0,lateJoin:'ask',sums:{kinds:['mixed'],level:'medium'},
        ...Object.fromEntries(H.contests.map(t=>[t,t!=='physical']))}
      this.p=[];this.banks=cleanBanks(defaultBanks);this.bank=this.banks.filter(b=>b.enabled&&!b.category).flatMap(b=>b.bank);this.seq=0;this.ticket=0;this.serial=0;this.asked=new Set();this.recentSums=[];this.requests=[]
      this.revealMs=REVEAL // Simulations set this to 0.
      this.lobby()
    }
    lobby(){
      this.phase='lobby';this.paused=false;this.duel=null;this.contested=null;this.winner=null;this.active=null
      this.round=0;this.tactics=null;this.log=[];this.freeze=0;this.deadline=0;this.turnDeadline=0;this.turnLeft=0;this.order=[];this.turn=0
      this.mapReady=false;this.requests=[]
      this.autoTeams=true
      this.lastResult=null;this.reviews=new Map();this.outcome=null;this.outcomes=[];this.reveals=[]
      this.layout()
    }
    layout(cfg=this.cfg,custom=this.custom){
      if(!cfg.teams&&this.p.length>cfg.radius*6){cfg={...cfg,radius:Math.ceil(this.p.length/6)};custom=null}
      this.map=this.blueprint(cfg,custom,this.p.map(p=>p.team))
      this.cfg=cfg;this.custom=custom
      this.graph=M.graph(cfg.radius,this.map.walls,this.map.portals)
      this.bags=this.map.bases.map(()=>[])
      this.chest=cfg.goal==='vault'?this.map.vault:null;this.carrier=null;this.drops={};this.chariotDrops={}
      const starts=Room.starts(this.map,this.p.map(p=>p.team))
      for(const [i,p] of this.p.entries())Object.assign(p,{at:starts[i],start:starts[i],warp:null,bow:false,chariot:false,boost:'',done:false,found:[],auto:false,idle:false,misses:0})
    }
    blueprint(cfg,custom,teams){
      const size=cfg.teams||Math.max(2,teams.length)
      return M.build(cfg,Array.from({length:size},(_,i)=>Math.max(1,teams.filter(t=>t===i).length)),custom)
    }
    // Teammates fill their starting row in seat order. Extra players share tiles.
    static starts(map,teams){
      const seen={}
      return teams.map(t=>map.camps[t][(seen[t]=(seen[t]??-1)+1)%map.camps[t].length])
    }
    isHome(tile){return this.map.camps.some(c=>c.includes(tile))}
    balance(){
      const oldCfg=this.cfg,oldTeams=this.p.map(p=>p.team),oldAutoTeams=this.autoTeams
      if(this.cfg.teams&&this.p.length>=2){
        const {teams}=H.playerPlan(this.p.length)
        this.cfg={...this.cfg,teams}
      }
      this.p.forEach((p,i)=>p.team=this.cfg.teams?i%this.cfg.teams:i)
      try{this.layout()}
      catch(error){
        this.cfg=oldCfg;this.p.forEach((p,i)=>p.team=oldTeams[i]);this.autoTeams=oldAutoTeams
        throw error
      }
      this.autoTeams=true;this.mapReady=false
    }
    appearance(avatar,photo=null,seat=null){
      if(photo!==null){
        check(typeof photo==='string'&&photo.length<=18000&&photo.length>=100&&
          /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo),'Use a small JPEG portrait.')
        // Validate the JPEG dimensions before sharing it with other browsers.
        let img
        try{img=atob(photo.slice(23))}catch{throw Error('Invalid image.')}
        let ok=false
        for(let i=2;i+8<img.length&&img.charCodeAt(i)===255;){
          const marker=img.charCodeAt(i+1),len=img.charCodeAt(i+2)*256+img.charCodeAt(i+3)
          if(len<2||i+len+2>img.length)break
          if([192,193,194].includes(marker)){
            ok=img.charCodeAt(i+5)===0&&img.charCodeAt(i+6)===96&&img.charCodeAt(i+7)===0&&img.charCodeAt(i+8)===96
            break
          }
          i+=len+2
        }
        check(ok&&img.endsWith('\xff\xd9'),'Use a 96 × 96 JPEG portrait.')
      }
      if(photo===null){
        check(valid(avatar,0,H.species.length-1),'Pick a character.')
        check(!this.p.some(p=>p!==seat&&!p.photo&&p.avatar===avatar),'Someone just picked this character. Pick another.')
      }else if(!valid(avatar,0,H.species.length-1))avatar=0
      return {avatar,photo}
    }
    // Whether a phone joining now needs the host's approval.
    asksHost(){return this.phase==='play'&&this.cfg.teams>0&&this.cfg.lateJoin==='ask'}
    checkName(name){
      check(typeof name==='string'&&name.trim()&&name.length<=16&&!/[\x00-\x1f]/.test(name),'Enter a name of 1–16 characters.')
      name=name.trim()
      check(![...this.p,...this.requests].some(p=>p.name.toLowerCase()===name.toLowerCase()),'That name is taken.')
      return name
    }
    // A latecomer waits here until the host picks a team or declines.
    apply(name,avatar,team,photo=null){
      check(this.asksHost(),'A game is in progress. Join the next round.')
      check(this.p.length+this.requests.length<H.maxPlayers,'All 30 seats are taken.')
      name=this.checkName(name)
      check(!this.cfg.requirePhotos||typeof photo==='string','A player photo is required. Upload or take a photo.')
      const request={id:++this.seq,name,team:valid(team,0,this.cfg.teams-1)?team:null,...this.appearance(avatar,photo)}
      this.requests.push(request)
      return request.id
    }
    // Returns the new player's id.
    admit(id,team){
      const request=this.requests.find(r=>r.id===id)
      check(request&&this.phase==='play','This request is no longer open.')
      check(valid(team,0,this.cfg.teams-1),'Unknown team.')
      // Someone else may have taken the same animal in the meantime.
      const taken=i=>this.p.some(p=>!p.photo&&p.avatar===i)
      const avatar=!request.photo&&taken(request.avatar)?H.species.findIndex((_,i)=>!taken(i)):request.avatar
      this.requests=this.requests.filter(r=>r!==request)
      try{return this.add(request.name,avatar,'phone',team,request.photo,true)}
      catch(error){this.requests.push(request);throw error}
    }
    withdraw(id){
      check(this.requests.some(r=>r.id===id),'This request is no longer open.')
      this.requests=this.requests.filter(r=>r.id!==id)
    }
    add(name,avatar,kind='phone',team,photo=null,admitted=false){
      const late=this.phase==='play'&&kind==='phone'&&this.cfg.teams>0&&(admitted||this.cfg.lateJoin==='open')
      check(this.phase==='lobby'||late,'A game is in progress. Join the next round.')
      check(this.p.length<H.maxPlayers,'All 30 seats are taken.')
      if(kind==='bot'){
        name=bots.find(b=>!this.p.some(p=>p.name.toLowerCase()===b.toLowerCase()))||'Bot '+this.seq
        avatar=H.species.findIndex((_,i)=>!this.p.some(p=>!p.photo&&p.avatar===i))
      }
      name=this.checkName(name)
      check(!this.cfg.requirePhotos||kind==='bot'||typeof photo==='string','A player photo is required. Upload or take a photo.')
      const look=this.appearance(avatar,photo)
      const manualTeam=this.cfg.teams&&valid(team,0,this.cfg.teams-1)
      if(late){
        // The board and scores stay as they are. A newcomer starts from the team's base.
        if(!manualTeam){
          const counts=this.map.bases.map((_,i)=>this.p.filter(p=>p.team===i&&!this.absent(p)).length)
          team=counts.indexOf(Math.min(...counts))
        }
        const crowd=tile=>this.p.filter(p=>p.start===tile).length
        const start=this.map.camps[team].slice().sort((a,b)=>crowd(a)-crowd(b))[0]
        const p={id:++this.seq,name,team,kind,...look,photoRev:0,at:start,start,warp:null,bow:false,chariot:false,boost:'',done:false,found:[],auto:false,idle:false,misses:0}
        this.p.push(p)
        this.record(name+' joined '+this.label(team)+'.','move',name+' csatlakozott · '+this.label(team,true))
        return p.id
      }
      const oldCfg=this.cfg,oldTeams=this.p.map(p=>p.team),oldAutoTeams=this.autoTeams
      if(!this.cfg.teams)team=this.p.length
      else if(this.autoTeams&&!manualTeam&&this.p.length){
        const plan=H.playerPlan(this.p.length+1)
        this.cfg={...this.cfg,teams:plan.teams}
        this.p.forEach((p,i)=>p.team=i%plan.teams)
        team=this.p.length%plan.teams
      }else if(!manualTeam){
        const counts=this.map.bases.map((_,i)=>this.p.filter(p=>p.team===i).length)
        team=counts.indexOf(Math.min(...counts))
      }else this.autoTeams=false
      const p={id:++this.seq,name,team,kind,...look,photoRev:0}
      this.p.push(p)
      try{this.layout();this.mapReady=false}catch(err){
        this.p.pop();this.cfg=oldCfg;this.p.forEach((player,i)=>player.team=oldTeams[i]);this.autoTeams=oldAutoTeams
        throw err
      }
      return p.id
    }
    who(id){return this.p.find(p=>p.id===id)}
    label(team,hu=false){return this.cfg.teams?(hu?H.teamsHU:H.teams)[team]:this.p.find(p=>p.team===team)?.name||'Seat '+(team+1)}
    record(text,kind='move',hu=text){this.log.unshift({text,hu,kind,n:++this.serial});this.log.length=Math.min(8,this.log.length)}
    start(){
      check(this.p.length>=2,'Add at least two players or try the demo.')
      check(!this.cfg.requirePhotos||this.p.every(p=>p.kind==='bot'||p.photo),'Every human player needs a photo before starting.')
      this.order=H.shuffle([...new Set(this.p.map(p=>p.team))])
      check(this.order.length>=2,'Assign players to at least two teams.')
      check(this.order.length===this.map.bases.length,'Each team needs a player. Add bots or change the team count.')
      this.phase='play';this.initialOrder=this.order.slice()
      if(this.cfg.tacticSeconds&&this.tacticTeams().length){
        // Everyone sees the board and plans. Nobody can move yet.
        this.active=this.order[0];this.turn=++this.ticket
        this.tactics={ready:[],deadline:Date.now()+1000*this.cfg.tacticSeconds}
        this.record('Tactic time! Plan your first moves.','start','Taktikai idő! Tervezzétek meg az első lépéseket!')
        return
      }
      this.launch()
    }
    // Teams with somebody on a phone. The others have nobody who could press Ready.
    tacticTeams(){return this.order.filter(t=>this.p.some(p=>p.team===t&&p.kind==='phone'&&!p.auto&&!this.absent(p)))}
    launch(){
      this.tactics=null;this.begin(0)
      this.record(this.label(this.active)+' opens the game.','start',this.label(this.active,true)+' kezd.')
    }
    begin(index){
      if(!index)this.round++
      this.active=this.order[index];this.turn=++this.ticket
      this.turnDeadline=this.duels.length?0:this.cfg.seconds?Date.now()+this.hold()+1000*this.cfg.seconds:0
      if(this.duels.length)this.turnLeft=this.cfg.seconds?1000*this.cfg.seconds:0
      this.refreshDeadline()
      this.p.forEach(p=>p.done=false)
    }
    advance(){
      const i=(this.order.indexOf(this.active)+1)%this.order.length
      // Two sides always alternate, so neither gets consecutive turns.
      if(i===0&&this.order.length>2){
        if(this.cfg.turnOrder==='rotate')this.order.push(this.order.shift())
        else if(this.cfg.turnOrder==='shuffle'){
          const last=this.active
          do this.order=H.shuffle(this.order);while(this.order[0]===last)
        }
      }
      this.begin(i)
    }
    ended(){return this.phase==='won'}
    win(t){
      this.phase='won';this.winner=t;this.deadline=0;this.requests=[]
      this.turnDeadline=0;this.turnLeft=0;this.duel=null;this.contested=null
      this.record(this.label(t)+' wins the game!','win',this.label(t,true)+' győzött!')
    }
    done(p){
      p.done=true
      if(!this.ended()&&this.p.every(x=>x.team!==this.active||x.done))this.advance()
    }
    // Auto-pass covers phones that dropped off (away, set by the server) or stopped playing (idle).
    absent(p){return !!(this.cfg.autoPass&&p?.kind==='phone'&&!p.auto&&(p.away||p.idle))}
    skipAbsent(){
      // With nobody left to play, wait for the turn timer instead of racing through rounds.
      if(!this.p.some(p=>p.kind!=='bot'&&!p.auto&&!this.absent(p)))return false
      const turn=this.turn
      let any=false
      for(const p of this.p.filter(p=>this.absent(p)&&this.allowed(p))){
        if(this.turn!==turn||!this.allowed(p))break
        any=true
        // Leave the chest within reach of teammates.
        if(this.carrier===p.id){this.chest=p.at;this.carrier=null}
        this.record(p.name+' is away and was skipped.','move',p.name+' nincs itt, kimarad a körből.')
        this.done(p)
      }
      return any
    }
    allowed(p){return this.phase==='play'&&!this.tactics&&!this.paused&&p&&!this.dueling(p.id)&&!p.done&&p.team===this.active}
    defender(p,tile,available=this.available()){
      if(this.isHome(tile))return
      const rivals=this.p.filter(x=>x.at===tile&&x.team!==p.team&&!this.dueling(x.id)&&H.canFight(available,p,x,this.categoryTypes()))
      return rivals.find(x=>x.id===this.carrier)||rivals[0]
    }
    actions(p){
      if(!this.allowed(p))return []
      const out=[],available=this.available()
      for(let d=0;d<6;d++){
        let a=p.at, canShoot=p.bow
        // A chariot adds a step to every move, also to a boosted one.
        const reach=(({x2:2,x3:3,dash:30})[p.boost]||1)+(p.chariot?1:0)
        for(let i=1;i<=Math.max(reach,p.bow?this.cfg.bowRange:1);i++){
          const to=H.next(a,d)
          if(!this.graph.adj.get(a).includes(to))break
          const rival=this.defender(p,to,available)
          const occupiedEnemy=this.p.some(x=>x.at===to&&x.team!==p.team&&
            (this.dueling(x.id)||!this.isHome(to)&&H.canFight(available,p,x,this.categoryTypes())))
          const reserved=this.duels.some(d=>[to,this.graph.land(to)].some(tile=>tile===d.entry||tile===this.who(d.b)?.at))
          if(i<=reach){
            const exit=this.graph.land(to)
            const guard=rival||(exit!==to?this.defender(p,exit,available):undefined)
            if(!reserved&&(!occupiedEnemy||rival)&&(!guard||this.duels.length<2))out.push({d,to,i,op:'move',target:guard?.id,exit:exit===to?undefined:exit})
          }
          const target=canShoot&&i<=this.cfg.bowRange&&this.defender(p,to,['bow'])
          if(target)out.push({d,to,i,op:'shoot',target:target.id})
          if(rival||occupiedEnemy)break
          // Allies can travel together. Any occupied hex stops an arrow.
          if(this.p.some(x=>x.at===to))canShoot=false
          a=to
        }
      }
      return out
    }
    arrive(p,a){
      p.at=a
      const t=p.team, i=this.map.sites.indexOf(a), type=this.map.items[a]
      const found=[]
      if(i!==-1&&!this.bags[t].includes(i)){
        this.bags[t].push(i);p.found.push(i)
        found.push('relic '+(i+1))
      }
      if(!p.bow&&(type==='bow'||this.drops[a])){
        p.bow=true
        if(this.drops[a])this.drops[a]--
        else delete this.map.items[a]
        found.push('a bow')
      }
      if(!p.chariot&&(type==='chariot'||this.chariotDrops[a])){
        p.chariot=true
        if(this.chariotDrops[a])this.chariotDrops[a]--
        else delete this.map.items[a]
        found.push('a chariot of fire')
      }
      if(H.speeds.includes(type)){p.boost=type;found.push(type==='dash'?'a dash':type+' speed')}
      if(this.chest===a){this.carrier=p.id;this.chest=null;found.push('the treasure')}
      if(found.length){
        const itemHU={'a bow':'íj','a chariot of fire':'tüzes szekér','the treasure':'kincs','a dash':'roham','x2 speed':'dupla lépés','x3 speed':'tripla lépés'}
        const loot=found.map(x=>itemHU[x]||['gyémánt','csillag','szív','háromszög','hold','kereszt'][i])
        this.record(p.name+' picked up '+found.join(' and ')+'.','pickup',p.name+' szerzeménye · '+loot.join(', '))
      }
      if((this.cfg.goal==='hunt'&&this.bags[t].length===this.cfg.count)||
         (this.carrier===p.id&&this.map.camps[t].includes(a)))this.win(t)
    }
    resetPlayer(p){
      if(p.bow)this.drops[p.at]=(this.drops[p.at]||0)+1
      if(p.chariot)this.chariotDrops[p.at]=(this.chariotDrops[p.at]||0)+1
      if(this.carrier===p.id){this.chest=p.at;this.carrier=null}
      p.at=p.start;p.warp=null;p.boost='';p.bow=false;p.chariot=false
    }
    categoryKey(bank){return 'bank/'+encodeURIComponent(bank.id)}
    categoryBank(key){return this.banks.find(b=>b.category&&b.enabled&&this.categoryKey(b)===key)}
    categoryTypes(){return Object.fromEntries(this.banks.filter(b=>b.category&&b.enabled).map(b=>[this.categoryKey(b),[...new Set(b.bank.map(q=>q[0]))]]))}
    questionPool(a,b,category,nonPhysical=false){
      const bank=this.categoryBank(category)
      return (bank?bank.bank:this.bank.filter(q=>q[0]===category)).filter(q=>
        q[0]!=='physical'||!nonPhysical&&H.canFight(['physical'],a,b)
      ).filter(q=>q[0]!=='charades'||this.charadesReady(a,b))
    }
    available(){
      return [...H.contests.filter(t=>this.cfg[t]&&(H.builtIn.includes(t)||t==='math'||this.bank.some(q=>q[0]===t))),
        ...this.banks.filter(b=>b.category&&b.enabled&&b.bank.length).map(b=>this.categoryKey(b))]
    }
    actsFor(a,b){
      const types=this.categoryTypes()
      const open=this.available().filter(t=>H.canFight([t],a,b,types)&&
        (types[t]||[t]).some(kind=>kind!=='charades'||this.charadesReady(a,b)))
      // Hands only settle ties, unless nothing else fits this pair.
      return open.some(t=>t!=='rps')?open.filter(t=>t!=='rps'):open
    }
    charadesReady(a,b){
      if(!H.canFight(['physical'],a,b)||a.team===b.team)return false
      const teams=[a.team,b.team]
      if(teams.some(team=>!this.p.some(p=>p.team===team&&p.id!==a.id&&p.id!==b.id&&p.kind==='phone'&&!p.auto)))return false
      return !this.duels.some(d=>d.type==='charades'&&[d.a,d.b].some(id=>teams.includes(this.who(id)?.team)))
    }
    fallback(d){
      const a=this.who(d.a),b=this.who(d.b)
      if(d.category)return this.questionPool(a,b,d.category,true).length?d.category:undefined
      const options=this.actsFor(a,b),types=this.categoryTypes()
      // Prefer a question the teams can discuss.
      return options.find(t=>(types[t]||[t]).some(k=>questions.includes(k)))||options.find(t=>(types[t]||[t]).some(k=>k!=='physical'))||(d.type==='choose'?options[0]:undefined)
    }
    switchGame(d){
      const type=this.fallback(d)
      if(type)this.challenge(this.who(d.a),this.who(d.b),type,null,d.type==='physical',d.id,d.entry)
      else this.finish(null,'skipped',d.id)
    }
    perform(p,m){
      check(this.allowed(p)&&m.turn===this.turn,'This turn is no longer available.')
      if(m.op==='pass'){this.record(p.name+' passed.','move',p.name+' passzolt.');this.done(p);return}
      const act=this.actions(p).find(a=>a.op===m.op&&a.to===m.to&&a.target===m.target)
      check(act,'The path has changed. Choose again.')
      const b=this.who(act.target)
      if(act.op==='shoot'){
        p.bow=false;this.drops[b.at]=(this.drops[b.at]||0)+1
        this.resetPlayer(b);this.record(p.name+' shot an arrow. '+b.name+' returned home.','shot',p.name+' nyila célba talált. '+b.name+' visszakerült a rajthoz.')
      }else{
        if(b)check(m.type===undefined,'The defender chooses the contest.')
        p.boost=''
        if(b)return this.contest(p,b,act.to)
        if(!act.exit){
          const steps=act.i>1?' ×'+act.i:''
          this.record(p.name+' moved '+H.names[act.d]+steps+'.','move',p.name+' lépett · '+H.namesHU[act.d]+steps)
        }
        this.step(p,act.to)
      }
      this.done(p)
    }
    // Keep the intended entrance through both fights on a guarded portal.
    contest(p,b,entry,followup=false){
      this.contested=entry
      this.outcomes=this.outcomes.filter(o=>![p.id,b.id].includes(o.a)&&![p.id,b.id].includes(o.b))
      if(!this.duels.length){
        this.turnLeft=this.turnDeadline?Math.max(3000,this.turnDeadline-Date.now()):0
        this.turnDeadline=0
      }
      const duel={id:++this.ticket,a:p.id,b:b.id,type:'choose',followup,entry,votes:{},prompt:b.name+' chooses the contest.',...this.opening(15000)}
      this.replaceDuel(duel)
      this.record(p.name+' challenged '+b.name+'.','duel','Párbaj · '+p.name+' és '+b.name)
    }
    step(p,entry){
      const from=p.at,exit=this.graph.land(entry)
      p.warp=null
      this.arrive(p,entry)
      if(exit===entry)return
      // Only a move into a gate triggers travel. Landing at its partner never does.
      const pair=this.map.portals.findIndex(ends=>ends.includes(entry))
      p.warp={from,entry,exit}
      this.record(p.name+' took the '+H.gates[pair]+' portal.','portal',p.name+' átjutott a kapun · '+H.gatesHU[pair])
      this.arrive(p,exit)
    }
    choose(p,m){
      const d=this.duelFor(m.duel)
      check(!this.paused&&d?.type==='choose'&&d.id===m.duel&&p.id===d.b,'Only the current defender can choose.')
      const a=this.who(d.a)
      check(this.actsFor(a,p).includes(m.type),'That category is unavailable.')
      this.challenge(a,p,m.type,null,false,d.id,d.entry)
    }
    // Each call replaces the asked set, so its identity tells the server or browser when to store it.
    restoreAsked(keys){
      const known=new Set(this.banks.flatMap(b=>b.bank.map(questionKey)))
      this.asked=new Set((Array.isArray(keys)?keys:[]).filter(k=>known.has(k)))
    }
    draw(pool){
      const random=new Set(this.banks.filter(b=>b.order==='random').flatMap(b=>b.bank))
      // Pick from the whole pool first, so a mix of banks keeps its proportions as one runs low.
      const row=pick(pool)
      if(random.has(row))return row
      const cycle=pool.filter(q=>!random.has(q)),asked=new Set(this.asked)
      let fresh=cycle.filter(q=>!asked.has(questionKey(q)))
      if(!fresh.length){
        // Everything was asked: start the next round, but not with the question that ended this one.
        const last=[...asked].filter(k=>cycle.some(q=>questionKey(q)===k)).pop()
        for(const q of cycle)asked.delete(questionKey(q))
        fresh=cycle.filter(q=>questionKey(q)!==last)
        if(!fresh.length)fresh=cycle
      }
      const next=pick(fresh)
      asked.add(questionKey(next));this.asked=asked
      return next
    }
    challenge(a,b,type,excludePrompt=null,nonPhysical=false,duelId=null,entry=null){
      check(this.actsFor(a,b).includes(type),'That category is unavailable.')
      const source=this.categoryBank(type),category=source?type:undefined
      const pool=this.questionPool(a,b,type,nonPhysical).filter(q=>q[1]!==excludePrompt)
      let prompt='Choose a hand in secret.',answer,options,promptHU,optionsHU,answerHU
      if(type==='ttt'){prompt='Get three in a row.';promptHU='Legyen három jeled egy sorban!'}
      else if(type==='penalty'){prompt='Three penalties each. Choose in secret where to shoot and where to dive.';promptHU='Három tizenegyes fejenként. Titokban döntsétek el, hová lőttök és merre vetődtök!'}
      else if(!source&&type==='math'&&!this.bank.some(q=>q[0]==='math')){
        // Narrow settings have few sums, so only the last four are held back.
        do ({prompt,answer,promptHU}=S.generate(this.cfg.sums))
        while(prompt===excludePrompt||this.recentSums.includes(prompt))
        this.recentSums=[prompt,...this.recentSums].slice(0,4)
      }else if(type!=='rps'){
        check(pool.length,'That category is unavailable.')
        const row=this.draw(pool);type=row[0];prompt=row[1];answer=row[2]
        promptHU=row[3]?.prompt
        if(type==='quiz'){
          const indices=H.shuffle([0,1,2,3])
          options=indices.map(i=>answer[i])
          if(row[3])optionsHU=indices.map(i=>row[3].answer[i])
          answer=indices.indexOf(0)
        }else if(type==='text')answerHU=row[3]?.answer
        else if(type==='charades'){
          answer=prompt;answerHU=promptHU||prompt
          prompt='Act out the word silently. Teammates type their guesses.'
          promptHU='Néma mutogatással add elő a szót! A csapattársaid beírják a tippjeiket.'
        }
      }
      const span=type==='physical'||type==='charades'?60000:questions.includes(type)?1000*this.cfg.duelSeconds:25000
      const duel={id:++this.ticket,a:a.id,b:b.id,type,category,prompt,promptHU,answer,answerHU,options,optionsHU,votes:{},guesses:{},tips:{},started:Date.now(),...this.opening(span),entry}
      if(speed.includes(type))duel.botAt=duel.started+6000+Math.random()*8000
      if(type==='ttt')Object.assign(duel,{grid:Array(9).fill(null),x:pick([a.id,b.id]),round:1})
      if(type==='ttt')duel.next=duel.x
      // Three kicks each and no more. A draw goes to rock, paper, scissors like any other tie.
      if(type==='penalty'){Object.assign(duel,{opens:0,penalty:new K.Penalty({kicks:3,extra:0}),bots:[new K.Bot(),new K.Bot()]});this.kickClock(duel)}
      const oldId=duelId??this.duels.find(d=>[d.a,d.b].includes(a.id)||[d.a,d.b].includes(b.id))?.id??duel.id
      this.replaceDuel(duel,oldId)
      this.record(a.name+' vs '+b.name+' • Contest started.','duel',a.name+' és '+b.name+' párbaja elkezdődött.')
    }
    // Every screen shows the correct answer for a few seconds. Bots and clocks wait for it.
    reveal(d,winner){
      if(!this.revealMs||![...questions,'charades'].includes(d.type))return
      const now=Date.now(),quiz=d.type==='quiz'
      this.reveals=this.reveals.filter(r=>r.until>now&&r.id!==d.id)
      this.reveals.push({id:d.id,a:d.a,b:d.b,type:d.type,category:d.category,prompt:d.prompt,promptHU:d.promptHU,
        correct:quiz?d.options[d.answer]:d.answer,correctHU:quiz?d.optionsHU?.[d.answer]:d.answerHU,winner,until:now+this.revealMs,span:this.revealMs})
    }
    hold(){return Math.max(0,...this.reveals.map(r=>r.until-Date.now()))}
    // A duel that starts while an answer is on screen gets its full time afterwards.
    opening(ms){const at=Date.now()+this.hold();return {opens:this.hold()?at:0,deadline:at+ms}}
    // Reveal a solution only after both responses are final or the deadline passes.
    // Each seat receives only its own submission, even after reconnecting.
    review(d,winner,expired=false){
      this.reveal(d,winner)
      if(!['quiz','history','math','estimate','text'].includes(d.type))return
      const value=v=>d.type==='quiz'?d.options[v]:v
      const hu=v=>d.type==='quiz'?d.optionsHU?.[v]:v
      const result={id:d.id,type:d.type,category:d.category,prompt:d.prompt,promptHU:d.promptHU,
        correct:value(d.answer),correctHU:d.answerHU??hu(d.answer),winner,expired}
      this.lastResult=result
      for(const id of [d.a,d.b]){
        const v=d.votes[id]
        const own={id,given:value(v),givenHU:hu(v),right:exact(d,v)}
        if(v!==undefined&&['math','history','estimate'].includes(d.type))own.error=Number(Math.abs(v-d.answer).toPrecision(12))
        this.reviews.set(id,{...result,own})
      }
    }
    resultView(id,host){
      const d=this.duels.find(x=>id&&[x.a,x.b].includes(id))||this.duel
      if(d&&!['rps','choose','verdict'].includes(d.type))return null
      const result=id?this.reviews.get(id):this.lastResult
      if(!result)return null
      if(!host)return result
      const local=this.p.filter(p=>p.kind==='local').map(p=>this.reviews.get(p.id)).filter(r=>r?.id===result.id)
      return {...result,local:local.map(r=>r.own)}
    }
    tieBreak(d,reason='equal'){
      if(d.type!=='verdict'){
        this.lastResult=null
        this.reviews.delete(d.a);this.reviews.delete(d.b)
      }
      this.review(d,null)
      Object.assign(this.reveals.find(r=>r.id===d.id)||{},{next:'rps',tiebreak:reason})
      // RPS is the universal tiebreaker even when its normal category is off.
      // Keep the contested tile and remaining movement clock until it is settled.
      this.replaceDuel({id:++this.ticket,a:d.a,b:d.b,type:'rps',prompt:'Choose a hand in secret.',votes:{},round:1,tiebreak:reason,...this.opening(25000),entry:d.entry},d.id)
      this.outcome=null
      this.record('Tied duel. Rock, paper, scissors decides the winner.','duel','Döntetlen párbaj. Kő, papír, olló dönti el a győztest.')
    }
    validAnswer(d,v){
      return d.type==='quiz'?valid(v,0,3):d.type==='text'?typeof v==='string'&&!!v.trim()&&v.length<=120:Number.isFinite(v)&&Math.abs(v)<=1e12
    }
    // What a seat may do in someone else's duel: read along with a teammate, answer for another team, or judge.
    role(d,p){
      if(!d||!p)return
      if([d.a,d.b].includes(p.id))return 'fighter'
      if(p.kind!=='phone'||p.auto||this.dueling(p.id))return
      if(d.type==='verdict')return p.team===d.team?'judge':undefined
      if(!questions.includes(d.type)&&d.type!=='charades')return
      if(this.allied(d,p.team))return 'mate'
      return this.cfg.crowd?'crowd':undefined
    }
    allied(d,team){return [d.a,d.b].some(id=>this.who(id).team===team)}
    helpers(d,role){return this.p.filter(p=>this.role(d,p)===role&&!this.absent(p))}
    // Most common suggestion, earliest first on a tie. Estimates use the middle one.
    teamAnswer(d,team){
      const tips=Object.entries(d.tips||{}).filter(([id])=>this.who(+id)?.team===team).map(([,t])=>t).sort((a,b)=>a.at-b.at)
      if(!tips.length)return null
      if(d.type==='estimate')return tips.slice().sort((a,b)=>a.value-b.value)[(tips.length-1)>>1]
      const groups=new Map()
      for(const t of tips){
        const k=d.type==='text'?normalize(t.value):t.value
        if(!groups.has(k))groups.set(k,{...t,n:0})
        groups.get(k).n++
      }
      return [...groups.values()].sort((a,b)=>b.n-a.n||a.at-b.at)[0]
    }
    miss(d,v){return v===undefined?Infinity:d.type==='estimate'?Math.abs(v-d.answer):exact(d,v)?0:1}
    // Another team wins the question only by beating both players in the duel.
    crowdWinner(d){
      if(!this.cfg.crowd)return null
      const best=Math.min(this.miss(d,d.votes[d.a]),this.miss(d,d.votes[d.b]))
      const rows=this.map.bases.map((_,team)=>({team,tip:this.allied(d,team)?null:this.teamAnswer(d,team)})).filter(x=>x.tip)
        .map(x=>({...x,miss:this.miss(d,x.tip.value)}))
        .filter(x=>d.type==='estimate'?best===Infinity||best-x.miss>4*Number.EPSILON*Math.max(best,x.miss):x.miss===0&&best>0)
      return rows.sort((x,y)=>x.miss-y.miss||x.tip.at-y.tip.at)[0]?.team??null
    }
    // Both players are locked. Give other teams a last chance only while it can matter.
    crowdPending(d){
      if(!this.cfg.crowd||Math.min(this.miss(d,d.votes[d.a]),this.miss(d,d.votes[d.b]))===0)return false
      if(d.type!=='estimate'&&this.crowdWinner(d)!=null)return false
      return this.helpers(d,'crowd').some(p=>!d.tips[p.id])
    }
    hurry(d){
      if(d.hurried)return
      d.hurried=true;d.deadline=Math.min(d.deadline,Date.now()+GRACE)
      this.refreshDeadline()
    }
    tip(p,m){
      const d=this.duelFor(m.duel),role=this.role(d,p)
      check(d&&!this.paused&&questions.includes(d.type)&&role==='crowd','This duel is closed.')
      check(this.validAnswer(d,m.value),'Enter a valid guess.')
      d.tipCount=(d.tipCount||0)+1
      d.tips[p.id]={value:m.value,at:d.tipCount}
      if(Object.keys(d.votes).length===2&&!this.crowdPending(d))this.settle(d)
    }
    verdict(d,team){
      this.lastResult=null;this.reviews.delete(d.a);this.reviews.delete(d.b)
      this.review(d,null)
      Object.assign(this.reveals.find(r=>r.id===d.id)||{},{next:'verdict',team})
      const solution=d.type==='quiz'?d.options[d.answer]:d.answer
      const solutionHU=d.type==='quiz'?d.optionsHU?.[d.answer]:d.answerHU
      this.outcome=null
      this.replaceDuel({id:++this.ticket,a:d.a,b:d.b,type:'verdict',team,picks:{},votes:{},prompt:'Choose who wins this duel.',promptHU:'Válasszátok ki, ki nyerje a párbajt!',solution,solutionHU,...this.opening(20000),entry:d.entry},d.id)
      this.record(this.label(team)+' got it! They choose who wins the duel.','duel',this.label(team,true)+' eltalálta! Ők döntik el, ki nyeri a párbajt.')
    }
    pick(p,m){
      const d=this.duelFor(m.duel)
      check(d?.type==='verdict'&&!this.paused&&this.role(d,p)==='judge','This duel is closed.')
      check([d.a,d.b].includes(m.value),'Choose one of the two players.')
      d.picks[p.id]=m.value
      const judges=this.helpers(d,'judge'),values=Object.values(d.picks)
      if(values.filter(v=>v===m.value).length>judges.length/2||judges.every(x=>x.id in d.picks))this.closeVerdict(d)
    }
    closeVerdict(d){
      const count=id=>Object.values(d.picks).filter(v=>v===id).length,a=count(d.a),b=count(d.b)
      if(a===b)this.tieBreak(d,'split')
      else this.finish(a>b?d.a:d.b,'crowd',d.id)
    }
    ticMove(p,m,d){
      check(m.op==='answer'&&p.id===d.next,'Wait for your tic-tac-toe turn.')
      check(valid(m.value,0,8)&&d.grid[m.value]===null,'Choose an empty square.')
      d.grid[m.value]=p.id
      const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
      if(lines.some(line=>line.every(i=>d.grid[i]===p.id))){this.finish(p.id,'threeInRow',d.id);return}
      if(d.grid.every(v=>v!==null)){
        this.tieBreak(d,'draw');return
      }else d.next=p.id===d.a?d.b:d.a
      const oldId=d.id
      this.replaceDuel({...d,id:++this.ticket,deadline:Date.now()+25000},oldId)
    }
    kickClock(d){d.deadline=d.penalty.at+(d.penalty.phase==='aim'?K.AIM:K.SET);this.refreshDeadline()}
    // One step of a shootout: a clock that ran out or a stand-in's choice.
    kickStep(d,auto,now){
      const g=d.penalty,moved=g.tick(now)
      const acted=!moved&&[d.a,d.b].some((id,i)=>auto(this.who(id))&&d.bots[i].think(g,i,now))
      if(!moved&&!acted)return false
      this.kickClock(d)
      if(g.phase==='done'){
        if(g.level)this.tieBreak(d,'draw')
        else{
          const winner=g.winner?d.b:d.a
          this.finish(winner,g.late[1-g.winner]>=3?'tttTimeout':'penalties',d.id)
        }
      }
      // Nobody has touched a phone for a whole round: do not wait for the rest.
      else if(g.phase==='set'&&g.marks.every(m=>m.length)&&!g.acted.some(Boolean))this.finish(null,'time',d.id)
      return true
    }
    vote(p,m){
      const d=this.duelFor(m.duel)
      check(d&&m.duel===d.id&&!this.paused,'This duel is closed.')
      check(d.type!=='choose','Waiting for the defender.')
      if(d.type==='charades'){
        const actor=[this.who(d.a),this.who(d.b)].find(x=>x.team===p.team)
        check(['mate','crowd'].includes(this.role(d,p)),'Only a phone teammate can guess.')
        check(m.op==='answer'&&typeof m.value==='string'&&m.value.trim()&&m.value.length<=120,'Enter a short guess.')
        d.guesses[p.id]=m.value
        if(exact(d,m.value)){
          if(actor)this.finish(actor.id,'guessed',d.id)
          else this.verdict(d,p.team)
        }
        return
      }
      check([d.a,d.b].includes(p.id),'This duel is closed.')
      if(d.type==='ttt'){this.ticMove(p,m,d);return}
      if(d.type==='penalty'){
        check(m.op==='answer'&&m.value&&typeof m.value==='object'&&d.penalty.act(p.id===d.a?0:1,m.value),'Too late or already chosen. Wait for the next kick.')
        this.kickClock(d);return
      }
      if(d.type==='physical'){
        check(m.op==='switch','The host decides this challenge.')
        this.switchGame(d);return
      }
      check(!(p.id in d.votes),'Answer already locked.')
      check(m.op==='answer'&&d.type!=='verdict'&&(d.type==='rps'?valid(m.value,0,2):this.validAnswer(d,m.value)),'Enter a valid guess.')
      d.votes[p.id]=m.value
      if(speed.includes(d.type))d.first??=p.id
      if(Object.keys(d.votes).length<2)return
      if(questions.includes(d.type)&&this.crowdPending(d)){this.hurry(d);return}
      this.settle(d)
    }
    // Every question and hand game ends here, by both answers or by the clock.
    settle(d){
      if(questions.includes(d.type)){
        const team=this.crowdWinner(d)
        if(team!=null){this.verdict(d,team);return}
      }
      if(Object.keys(d.votes).length<2){
        const winner=+Object.keys(d.votes)[0]||null
        this.review(d,winner,true)
        this.finish(winner,'time',d.id)
        return
      }
      const x=d.votes[d.a],y=d.votes[d.b],rps=d.type==='rps'
      const binary=['quiz','text'].includes(d.type)
      if(['quiz','text','math','history'].includes(d.type)&&!exact(d,x)&&!exact(d,y)){
        this.tieBreak(d,'bothWrong');return
      }
      const dx=Math.abs(x-d.answer),dy=Math.abs(y-d.answer)
      const delta=rps?(x-y+3)%3:binary?Number(exact(d,x))-Number(exact(d,y)):dy-dx
      // Account for rounding in symmetric decimal guesses.
      const equal=delta===0||(!rps&&!binary&&dx>0&&dy>0&&Math.abs(delta)<=4*Number.EPSILON*Math.max(dx,dy))
      if(rps&&equal){
        this.replaceDuel({...d,id:++this.ticket,votes:{},round:(d.round||1)+1,tie:x,deadline:Date.now()+25000},d.id)
        this.record('Rock, paper, scissors tied. Play another round.','duel','Döntetlen a kő, papír, ollóban. Új kör következik.')
        return
      }
      const race=speed.includes(d.type)&&exact(d,x)&&exact(d,y)
      if(equal&&!race){this.tieBreak(d);return}
      const winner=race?d.first:(rps?delta===1:delta>0)?d.a:d.b
      const why=race?'faster':rps?'hands':binary?'correct':exact(d,d.votes[winner])?'exact':'closer'
      this.review(d,winner)
      this.finish(winner,why,d.id)
    }
    finish(winner,reason,duelId=this.duel?.id){
      const d=this.duelFor(duelId),a=this.who(d.a),b=this.who(d.b)
      const entry=d.entry??this.contested??b.at
      if(this.contested===entry)this.contested=null
      if(d.type==='charades'&&!['void','skipped'].includes(reason))this.reveal(d,winner)
      this.removeDuel(d.id)
      const loser=winner?(winner===a.id?b.id:a.id):null
      const hands=d.type==='rps'&&Object.keys(d.votes).length===2?[d.votes[d.a],d.votes[d.b]]:undefined
      const why={
        threeInRow:['Three in a row.','Három jel egy sorban.'],
        tttTimeout:['The other player ran out of time.','A másik játékos ideje lejárt.'],
        correct:['Only correct answer.','Egyedül válaszolt helyesen.'],
        faster:['Both were right. The faster answer wins.','Mindketten eltalálták. A gyorsabb válasz nyert.'],
        exact:['Exact answer.','Pontosan eltalálta.'],
        guessed:['The team guessed the word.','A csapat kitalálta a szót.'],
        closer:['Closer to the correct answer.','Közelebb járt a helyes válaszhoz.'],
        crowd:[this.label(d.team)+' chose the winner.',this.label(d.team,true)+' döntött.'],
        judge:['The host chose the winner.','A játékvezető döntött.'],
        void:['The host cancelled the duel.','A játékvezető törölte a párbajt.'],
        skipped:['No alternative game available.','Nincs másik választható játék.'],
        time:winner?['Only one answer arrived in time.','Csak egy válasz érkezett időben.']:['Neither player answered in time.','Egyik játékos sem válaszolt időben.']
      }
      if(reason==='hands'){
        const win=d.votes[winner],lose=d.votes[loser]
        why.hands=[choices[win]+' beats '+choices[lose].toLowerCase()+'.',['A kő legyőzi az ollót.','A papír legyőzi a követ.','Az olló legyőzi a papírt.'][win]]
      }
      const shootout=d.penalty&&{kicks:d.penalty.kicks,marks:d.penalty.marks}
      if(reason==='penalties'){
        const score=[0,1].map(i=>d.penalty.goals(i)).sort((x,y)=>y-x).join('–')
        why.penalties=['Won the shootout '+score+'.','A tizenegyespárbaj eredménye: '+score+'.']
      }
      const [text,hu]=why[reason]
      Object.assign(this.reveals.find(r=>r.id===d.id)||{},{winner,loser,text,hu})
      this.outcome={id:d.id,type:d.type,category:d.category,a:d.a,b:d.b,winner,loser,reason,text,hu,hands,grid:d.grid,x:d.x,shootout}
      this.outcomes=this.outcomes.filter(o=>![a.id,b.id].includes(o.a)&&![a.id,b.id].includes(o.b))
      this.outcomes.push(this.outcome)
      if(winner){
        const lost=this.who(loser),dest=b.at
        this.resetPlayer(lost)
        this.record(this.who(winner).name+' wins! '+text+' '+lost.name+' goes home.','duel',this.who(winner).name+' nyert! '+hu+' '+lost.name+' visszakerült a rajthoz.')
        if(winner===a.id){
          if(this.defender(a,dest))this.record('Other defenders still hold the hex.','duel','A mezőn még vannak védők.')
          else{
            // If both ends were defended, clear the entrance before the exit.
            const next=this.defender(a,this.graph.land(entry))
            if(next)return this.contest(a,next,entry,true)
            this.step(a,entry)
          }
        }
      }else this.record(text+' Both stay put.','duel',hu+' Mindketten a helyükön maradnak.')
      this.done(a)
    }
    validTiming(c){return (c.seconds===0||valid(c.seconds,10,300))&&(c.tacticSeconds===0||valid(c.tacticSeconds,10,900))&&valid(c.duelSeconds,10,300)}
    configValues(changes={}){
      const c={...this.cfg}
      for(const k of Object.keys(c))if(Object.hasOwn(changes,k))c[k]=changes[k]
      c.sums=S.clean(c.sums)
      // An empty count follows the number of teams. Zero turns them off.
      if(c.bowCount===0){c.bows=false;c.bowCount=null}
      if(c.boostCount===0){c.boosts=false;c.boostCount=null}
      if(c.chariotCount===0){c.chariots=false;c.chariotCount=null}
      check((c.bowCount===null||valid(c.bowCount,1,H.maxBows))&&(c.boostCount===null||valid(c.boostCount,1,H.maxBoosts))&&(c.chariotCount===null||valid(c.chariotCount,1,H.maxChariots))&&valid(c.radius,3,7)&&valid(c.count,1,7)&&valid(c.seed,0,999999)&&
        [0,2,3,4,5,6].includes(c.teams)&&['hunt','vault'].includes(c.goal)&&
        this.validTiming(c)&&valid(c.bowRange,1,15)&&['rotate','shuffle','fixed'].includes(c.turnOrder)&&['ask','open','no'].includes(c.lateJoin)&&(c.portals===null||valid(c.portals,0,H.gates.length))&&valid(c.density,10,55)&&['bows','boosts','chariots','open','assist','requirePhotos','crowd','autoPass',...H.contests].every(k=>typeof c[k]==='boolean'),'Check the game settings.')
      return c
    }
    // What a setup change would give, without touching the room.
    preview(m){
      check(this.phase==='lobby','Return to the lobby to change setup.')
      const {cfg,custom}=this.draftConfig(m)
      const teams=this.p.map((p,i)=>cfg.teams===this.cfg.teams?p.team:cfg.teams?i%cfg.teams:i)
      const map=this.blueprint(cfg,custom,teams),starts=Room.starts(map,teams)
      return {cfg,map,seats:Object.fromEntries(this.p.map((p,i)=>[p.id,{team:teams[i],at:starts[i]}]))}
    }
    draftConfig(m){
      const c=this.configValues(m.cfg)
      let custom=m.walls===undefined?(this.cfg.radius===c.radius&&c.seed===this.cfg.seed&&c.density===this.cfg.density?this.custom:null):m.walls
      if(Array.isArray(m.walls)){
        c.open=!m.walls.length
        if(c.open)custom=null
      }
      if(this.cfg.open&&!c.open&&custom?.length===0)custom=null
      if(!c.teams&&this.p.length>c.radius*6){c.radius=Math.ceil(this.p.length/6);custom=null}
      return {cfg:c,custom}
    }
    setConfig(m){
      const {cfg:c,custom}=this.draftConfig(m)
      const old=this.p.map(p=>p.team)
      const oldAutoTeams=this.autoTeams
      if(this.cfg.teams!==c.teams){
        this.autoTeams=false
        this.p.forEach((p,i)=>p.team=c.teams?i%c.teams:i)
      }
      try{this.layout(c,custom);this.mapReady=!!m.lock}
      catch(e){this.p.forEach((p,i)=>p.team=old[i]);this.autoTeams=oldAutoTeams;throw e}
    }
    admin(m){
      if(m.op==='lobby'){this.lobby();return}
      if(m.op==='admit')return this.admit(m.id,m.team)
      if(m.op==='decline'){this.withdraw(m.id);return}
      if(m.op==='pause'){
        check(this.phase==='play','Start a game first.')
        if(!this.paused){this.paused=true;this.freeze=Date.now()}
        else{
          const elapsed=Date.now()-this.freeze
          for(const r of this.reveals)r.until+=elapsed
          for(const d of this.duels){d.deadline+=elapsed;if(d.opens)d.opens+=elapsed;if(d.botAt)d.botAt+=elapsed;d.penalty?.shift(elapsed)}
          if(this.turnDeadline)this.turnDeadline+=elapsed
          if(this.tactics)this.tactics.deadline+=elapsed
          this.refreshDeadline()
          this.paused=false
        }
        return
      }
      if(m.op==='skip'){
        check(this.phase==='play'&&!this.paused,'Resume the game first.')
        if(this.tactics)this.launch()
        else if(this.duels.length)for(const d of [...this.duels])this.finish(null,'void',d.id)
        else{this.record(this.label(this.active)+' ended the turn.','move','Vége a körnek · '+this.label(this.active,true));this.advance()}
        return
      }
      if(m.op==='judge'){
        const d=this.duelFor(m.duel)
        check(d?.type==='physical'&&!this.paused&&(m.id===null||[d.a,d.b].includes(m.id)),'No such contest.')
        if(m.id===null)this.tieBreak(d,'draw')
        else this.finish(m.id,'judge',d.id)
        return
      }
      if(m.op==='takeover'){
        const p=this.who(m.id)
        check(this.phase==='play'&&p&&p.kind==='phone','Choose a phone player.')
        p.auto=!p.auto;return
      }
      if(m.op==='timing'){
        // Safe during a match: it applies from the next turn and the next duel.
        const next={...this.cfg,seconds:m.seconds??this.cfg.seconds,duelSeconds:m.duelSeconds??this.cfg.duelSeconds}
        check(this.validTiming(next),'Check the game settings.')
        this.cfg=next;return
      }
      check(this.phase==='lobby','Return to the lobby to change setup.')
      switch(m.op){
        case 'start':this.start();break
        case 'config':this.setConfig(m);break
        case 'add':this.add(m.name,m.avatar,m.bot?'bot':'local',m.team,m.photo);break
        case 'remove':{
          check(this.who(m.id),'No such player.')
          const previous=this.p,teams=previous.map(p=>p.team)
          this.p=this.p.filter(p=>p.id!==m.id)
          try{if(this.autoTeams||!this.cfg.teams)this.balance();else{this.layout();this.mapReady=false}}
          catch(err){this.p=previous;this.p.forEach((p,i)=>p.team=teams[i]);throw err}
          break
        }
        case 'team':{
          const p=this.who(m.id)
          check(p&&valid(m.team,0,this.cfg.teams-1),'Unknown team.')
          const previousTeam=p.team,oldAutoTeams=this.autoTeams
          p.team=m.team;this.autoTeams=false
          try{this.layout();this.mapReady=false}
          catch(error){p.team=previousTeam;this.autoTeams=oldAutoTeams;throw error}
          break
        }
        case 'balance':this.balance();break
        case 'generate':{
          const {sizes,...plan}=H.playerPlan(this.p.length)
          const cfg=this.configValues({...m.cfg,...plan,seed:(this.cfg.seed+1)%1000000})
          const before=this.p.map(p=>p.team)
          this.p.forEach((p,i)=>p.team=i%plan.teams)
          try{this.layout(cfg,null)}
          catch(error){this.p.forEach((p,i)=>p.team=before[i]);throw error}
          this.autoTeams=true
          this.mapReady=true
          break
        }
        case 'bank':{
          const banks=m.banks!==undefined?cleanBanks(m.banks):[{id:'custom',name:'Custom challenges',enabled:true,bank:cleanBank(m.bank)}]
          const bank=banks.filter(b=>b.enabled&&!b.category).flatMap(b=>b.bank)
          const sums=m.sums===undefined?this.cfg.sums:S.clean(m.sums)
          if(m.enabled!==undefined){
            check(Array.isArray(m.enabled)&&m.enabled.every(t=>H.contests.includes(t)),'Check the game settings.')
            for(const type of H.contests)this.cfg[type]=m.enabled.includes(type)
          }
          this.cfg.sums=sums
          this.banks=banks;this.bank=bank;this.restoreAsked([...this.asked]);break
        }
        case 'demo':
          check(!this.p.length,'Clear seats before starting the demo.')
          this.add('You',0,'local')
          for(let i=1;i<6;i++)this.add(null,null,'bot')
          this.start();break
        default:throw Error('Unknown host action.')
      }
    }
    act(id,m){
      const p=this.who(id)
      if(m.op==='profile'){
        check(p&&p.kind!=='bot'&&(m.as===undefined||m.as===id),'Choose your own profile.')
        check(!this.cfg.requirePhotos||typeof m.photo==='string','A player photo is required. Upload or take a photo.')
        const next=this.appearance(m.avatar,m.photo,p)
        if(next.photo!==p.photo)p.photoRev++
        Object.assign(p,next)
        return
      }
      check(p&&!p.auto,'This player is unavailable.')
      p.idle=false;p.misses=0
      if(m.op==='back')return
      if(m.op==='ready'){
        check(this.tactics&&!this.paused,'The game has already started.')
        if(!this.tactics.ready.includes(p.team))this.tactics.ready.push(p.team)
        if(this.tacticTeams().every(t=>this.tactics.ready.includes(t)))this.launch()
        return
      }
      if(m.op==='choose')this.choose(p,m)
      else if(m.op==='tip')this.tip(p,m)
      else if(m.op==='pick')this.pick(p,m)
      else if(['answer','switch'].includes(m.op))this.vote(p,m)
      else this.perform(p,m)
    }
    autoMove(p){
      const options=this.actions(p)
      if(!options.length){this.perform(p,{op:'pass',turn:this.turn});return}
      let goals=this.map.sites.filter((_,i)=>!this.bags[p.team].includes(i))
      if(this.cfg.goal==='vault'){
        const holder=this.who(this.carrier)
        goals=this.chest?[this.chest]:holder.team===p.team?this.map.camps[p.team]:[holder.at]
      }
      // Spread teammates over different unclaimed relics. Break out of long stalemates.
      const party=this.p.filter(x=>x.team===p.team)
      if(this.cfg.goal==='hunt'&&goals.length>1&&party.length>1){
        const index=party.indexOf(p)
        if(index<goals.length)goals=[goals[index]]
      }
      const costs=goals.map(x=>this.graph.toGoal(x))
      const weight=a=>a.op==='shoot'?(a.target===this.carrier?-30:0.6):
        Math.min(...costs.map(c=>c[a.exit??a.to]))+(a.target?0.25:0)+Math.random()*.38
      const best=this.round>18&&Math.random()<.14?pick(options):options.map(a=>[a,weight(a)]).sort((a,b)=>a[1]-b[1])[0][0]
      this.perform(p,{...best,turn:this.turn})
    }
    tick(now=Date.now()){
      if(this.phase!=='play'||this.paused)return false
      if(this.tactics){
        const teams=this.tacticTeams()
        if(now<this.tactics.deadline&&!(teams.length&&teams.every(t=>this.tactics.ready.includes(t))))return false
        this.launch();return true
      }
      const auto=p=>p.kind==='bot'||p.auto||this.absent(p)
      // A shootout keeps its own time, so it never ends in the middle of a kick.
      for(const d of this.duels)if(d.penalty&&this.kickStep(d,auto,now))return true
      const d=this.duels.filter(d=>!d.penalty&&d.deadline&&now>=d.deadline).sort((a,b)=>a.deadline-b.deadline)[0]
      if(d){
        if(d.type==='ttt')this.finish(d.next===d.a?d.b:d.a,'tttTimeout',d.id)
        else if(d.type==='physical'||d.type==='choose')this.switchGame(d)
        else if(d.type==='charades')this.finish(null,'time',d.id)
        else if(d.type==='verdict')this.closeVerdict(d)
        else this.settle(d)
        return true
      }else if(!this.duels.length&&this.turnDeadline&&now>=this.turnDeadline){
        this.turnDeadline=0;this.refreshDeadline()
        // Two missed turns in a row mean the player has stopped playing.
        for(const p of this.p)if(this.allowed(p)&&p.kind==='phone'&&!p.auto&&++p.misses>=2)p.idle=true
        this.record(this.label(this.active)+' ran out of time.','move','Lejárt az idő · '+this.label(this.active,true));this.advance()
        return true
      }
      // Bots never wait. Each tick plays one bot action so every step reaches the screens.
      const showing=this.reveals.some(r=>r.until>now)
      if(!showing&&this.skipAbsent())return true
      for(const d of this.duels){
        if(now<d.opens)continue
        if(d.type==='choose'){
          const defender=this.who(d.b)
          if(!auto(defender))continue
          const all=this.actsFor(this.who(d.a),defender),quick=all.filter(t=>t!=='penalty')
          // Two bots do not keep everybody waiting for a shootout.
          const options=auto(this.who(d.a))&&quick.length?quick:all
          if(!options.length)this.finish(null,'skipped',d.id)
          else this.choose(defender,{duel:d.id,type:pick(options)})
          return true
        }
        if(d.type==='ttt'){
          const p=this.who(d.next)
          if(!auto(p))continue
          const empty=d.grid.flatMap((v,i)=>v===null?[i]:[])
          this.vote(p,{duel:d.id,op:'answer',value:pick(empty)})
          return true
        }
        if(['charades','verdict','penalty'].includes(d.type))continue
        const ready=this.p.filter(p=>auto(p)&&[d.a,d.b].includes(p.id)&&!(p.id in d.votes))
        const team=questions.includes(d.type)
        // Nobody guesses for an absent player. Once the other one has locked, the wait is cut short.
        const able=ready.filter(p=>!(team&&this.absent(p)))
        const p=able.length>1?pick(able):able[0]
        if(!p){
          if(team&&Object.keys(d.votes).length&&!d.hurried&&ready.length){this.hurry(d);return true}
          continue
        }
        // A person still working out an answer gets a fair race instead of an instant bot.
        const rival=this.who(p.id===d.a?d.b:d.a)
        if(now<d.botAt&&!auto(rival)&&!(rival.id in d.votes))continue
        if(d.type==='physical')this.vote(p,{duel:d.id,op:'switch'})
        else{
          const v=d.type==='text'?(Math.random()<.4?d.answer:'?'):d.type==='rps'?pick([0,1,2]):d.type==='quiz'?pick([0,1,2,3]):d.answer+(Math.random()<.25?0:pick([-1,1])*Math.ceil(Math.random()*9))
          this.vote(p,{duel:d.id,op:'answer',value:v})
        }
        return true
      }
      if(showing)return false
      const p=this.p.find(p=>(p.kind==='bot'||p.auto)&&this.allowed(p))
      if(!p)return false
      this.autoMove(p);return true
    }
    view(forId,host=false,online=null){
      const seat=forId&&this.who(forId)
      const rank={fighter:0,judge:1,mate:2,crowd:3}
      const roles=new Map(forId?this.duels.map(d=>[d,this.role(d,seat)]).filter(([,r])=>r).sort((x,y)=>rank[x[1]]-rank[y[1]]):[])
      const d=forId?[...roles.keys()][0]||null:this.duel
      const controlled=this.p.filter(p=>host?p.kind==='local':p.id===forId&&!p.auto)
      const actions=Object.fromEntries(controlled.map(p=>[p.id,this.actions(p)]))
      const mapDuel=x=>{
        const categories=x.type==='choose'&&controlled.some(p=>p.id===x.b)?this.actsFor(this.who(x.a),this.who(x.b)):undefined
        return {categories,grid:x.grid,x:x.x,next:x.next,round:x.round,tie:x.tie,retry:x.retry,tiebreak:x.tiebreak,id:x.id,a:x.a,b:x.b,type:x.type,category:x.category,prompt:x.prompt,promptHU:x.promptHU,options:x.options,optionsHU:x.optionsHU,
          ...(x.type==='charades'&&host?{activityWord:x.answer,activityWordHU:x.answerHU??x.answer}:{}),
          ...(x.type==='charades'&&forId&&x.guesses[forId]!==undefined?{activityGuess:x.guesses[forId]}:{}),
          ...(x.penalty?{shootout:x.penalty.view(this.paused?this.freeze:Date.now())}:{}),
          locked:x.penalty?[x.a,x.b].filter((_,i)=>x.penalty.chosen[i]):Object.keys(x.votes).map(Number),ms:Math.max(0,x.deadline-(this.paused?this.freeze:Date.now())),
          ...(x.tips&&questions.includes(x.type)?{tippedTeams:[...new Set(Object.keys(x.tips).map(id=>this.who(+id)?.team))].filter(t=>t!==undefined&&!this.allied(x,t)),lastCall:!!x.hurried}:{}),
          ...(roles.has(x)?{role:roles.get(x)}:{}),
          ...(roles.get(x)==='crowd'&&questions.includes(x.type)?{tips:Object.entries(x.tips).filter(([id])=>this.who(+id)?.team===seat.team).map(([id,t])=>({id:+id,value:t.value})),teamTip:this.teamAnswer(x,seat.team)?.value}:{}),
          ...(x.type==='verdict'?{team:x.team,solution:x.solution,solutionHU:x.solutionHU,voted:Object.keys(x.picks).length,judges:this.helpers(x,'judge').length,picks:roles.get(x)==='judge'?x.picks:undefined}:{}),
          held:x.opens>(this.paused?this.freeze:Date.now()),followup:x.followup,fallback:['choose','physical'].includes(x.type)?this.fallback(x):undefined}
      }
      const activeClock=d?.deadline??this.tactics?.deadline??this.turnDeadline
      const personalOutcome=forId&&this.outcomes.slice().reverse().find(o=>[o.a,o.b].includes(forId))
      const waitingInDuel=forId&&this.dueling(forId)
      const recentOutcome=personalOutcome??(waitingInDuel?null:this.outcome)
      return {phase:this.phase,cfg:this.cfg,map:this.map,custom:!!this.custom,turn:this.turn,round:this.round,autoTeams:this.autoTeams,
        p:this.p.map(p=>({...p,online:p.kind!=='phone'||!online||online.has(p.id)})),actions,
        bags:this.bags,chest:this.chest,carrier:this.carrier,drops:this.drops,chariotDrops:this.chariotDrops,paused:this.paused,
        winner:this.winner,active:this.active,tactics:this.tactics&&{ready:this.tactics.ready,teams:this.tacticTeams()},order:this.order,log:this.log,
        ms:activeClock?Math.max(0,activeClock-(this.paused?this.freeze:Date.now())):null,
        categoryNames:Object.fromEntries(this.banks.filter(b=>b.category).map(b=>[this.categoryKey(b),b.name])),categoryTypes:this.categoryTypes(),
        available:this.available(),outcome:recentOutcome,result:this.resultView(forId,host),mapReady:this.mapReady,
        reveals:this.reveals.map(({until,...r})=>({...r,ms:until-(this.paused?this.freeze:Date.now())})).filter(r=>r.ms>0),
        duels:this.duels.map(mapDuel),duel:d?mapDuel(d):null,
        askedCounts:host&&this.phase==='lobby'?Object.fromEntries(this.banks.map(b=>[b.id,b.bank.filter(q=>this.asked.has(questionKey(q))).length])):undefined,
        me:forId,host,requests:host?this.requests:undefined,banks:host&&this.phase==='lobby'?this.banks:undefined,bank:host&&this.phase==='lobby'?this.bank:undefined}
    }
  }
  return Room
})(typeof require==='function'?require('./public/hex'):Hex,typeof require==='function'?require('./map'):Maps,typeof require==='function'?require('./sums'):Sums,typeof require==='function'?require('./penalty/penalty'):Shootout)
if(typeof module!=='undefined')module.exports=Game
