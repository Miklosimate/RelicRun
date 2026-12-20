// The only authority for turns, positions, pickups, duels and bot decisions.
const Game = ((H,M)=>{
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
      check(Array.isArray(q)&&H.contests.includes(q[0])&&!['rps','ttt'].includes(q[0])&&typeof q[1]==='string'&&q[1].trim().length>0&&q[1].length<=1000,'Check the challenge category and prompt.')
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
      check(Number.isFinite(q[2])&&Math.abs(q[2])<=1e12,'Give each quiz a numerical answer.')
      return [q[0],q[1].trim(),q[2]]
  }
  function cleanBanks(banks){
    check(Array.isArray(banks)&&banks.length>0&&banks.length<=50,'Use 1–50 quiz banks.')
    const ids=new Set()
    const result=banks.map(b=>{
      check(b&&typeof b.id==='string'&&b.id.length<=160&&!ids.has(b.id)&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=120&&typeof b.enabled==='boolean','Check quiz bank names and switches.')
      check(b.category===undefined||typeof b.category==='boolean','Check quiz bank names and switches.')
      ids.add(b.id)
      return {id:b.id,name:b.name.trim(),enabled:b.enabled,...(b.category?{category:true}:{}),bank:cleanBank(b.bank)}
    })
    check(result.reduce((n,b)=>n+b.bank.length,0)<=5000,'Use up to 5000 questions across banks.')
    return result
  }
  const normalize=x=>String(x).normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase()
  const exact=(d,v)=>v!==undefined&&(d.type==='text'?[d.answer,d.answerHU].some(a=>a!=null&&normalize(a)===normalize(v)):v===d.answer)
  class Room {
    constructor(){
      this.cfg={radius:5,seed:934,goal:'hunt',count:4,teams:3,seconds:30,bows:true,boosts:true,open:false,assist:true,portals:0,requirePhotos:false,
        ...Object.fromEntries(H.contests.map(t=>[t,t!=='physical']))}
      this.p=[];this.banks=cleanBanks(defaultBanks);this.bank=this.banks.filter(b=>b.enabled&&!b.category).flatMap(b=>b.bank);this.seq=0;this.ticket=0;this.serial=0
      this.lobby()
    }
    lobby(){
      this.phase='lobby';this.paused=false;this.duel=null;this.contested=null;this.winner=null;this.active=null
      this.round=0;this.log=[];this.draws={};this.freeze=0;this.deadline=0;this.order=[];this.turn=0
      this.lastResult=null;this.reviews=new Map();this.outcome=null
      this.layout()
    }
    layout(cfg=this.cfg,custom=this.custom){
      if(!cfg.teams&&this.p.length>cfg.radius*6){cfg={...cfg,radius:Math.ceil(this.p.length/6)};custom=null}
      const size=cfg.teams||Math.max(2,this.p.length)
      const sizes=Array.from({length:size},(_,i)=>Math.max(1,this.p.filter(p=>p.team===i).length))
      this.map=M.build(cfg,sizes,custom)
      this.cfg=cfg;this.custom=custom
      this.graph=M.graph(cfg.radius,this.map.walls,this.map.portals)
      this.bags=this.map.bases.map(()=>[])
      this.chest=cfg.goal==='vault'?this.map.vault:null;this.carrier=null;this.drops={}
      for(const p of this.p)Object.assign(p,{at:this.map.bases[p.team],warp:null,bow:false,boost:'',done:false,found:[],auto:false})
    }
    balance(){
      this.p.forEach((p,i)=>p.team=this.cfg.teams?i%this.cfg.teams:i)
      this.layout()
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
    add(name,avatar,kind='phone',team,photo=null){
      check(this.phase==='lobby','A game is in progress. Join the next round.')
      check(this.p.length<H.maxPlayers,'All 30 seats are taken.')
      if(kind==='bot'){
        name=bots.find(b=>!this.p.some(p=>p.name.toLowerCase()===b.toLowerCase()))||'Bot '+this.seq
        avatar=H.species.findIndex((_,i)=>!this.p.some(p=>!p.photo&&p.avatar===i))
      }
      check(typeof name==='string'&&name.trim()&&name.length<=16&&!/[\x00-\x1f]/.test(name),'Enter a name of 1–16 characters.')
      name=name.trim()
      check(!this.p.some(p=>p.name.toLowerCase()===name.toLowerCase()),'That name is taken.')
      check(!this.cfg.requirePhotos||kind==='bot'||typeof photo==='string','A player photo is required. Upload or take a photo.')
      const look=this.appearance(avatar,photo)
      if(!this.cfg.teams)team=this.p.length
      else if(!valid(team,0,this.cfg.teams-1)){
        const counts=this.map.bases.map((_,i)=>this.p.filter(p=>p.team===i).length)
        team=counts.indexOf(Math.min(...counts))
      }
      const p={id:++this.seq,name,team,kind,...look,photoRev:0}
      this.p.push(p)
      try{this.layout()}catch(err){this.p.pop();throw err}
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
      this.phase='play';this.initialOrder=this.order.slice();this.begin(0)
      this.record(this.label(this.active)+' opens the game.','start',this.label(this.active,true)+' kezd.')
    }
    begin(index){
      if(!index)this.round++
      this.active=this.order[index];this.turn=++this.ticket
      this.deadline=this.cfg.seconds?Date.now()+1000*this.cfg.seconds:0
      this.p.forEach(p=>p.done=false)
      this.nextBot=Date.now()+950
    }
    advance(){
      const i=(this.order.indexOf(this.active)+1)%this.order.length
      if(i===0&&this.order.length>2)this.order.push(this.order.shift())
      this.begin(i)
    }
    ended(){return this.phase==='won'}
    win(t){
      this.phase='won';this.winner=t;this.deadline=0
      this.record(this.label(t)+' wins the game!','win',this.label(t,true)+' győzött!')
    }
    done(p){
      p.done=true
      if(!this.ended()&&this.p.every(x=>x.team!==this.active||x.done))this.advance()
    }
    allowed(p){return this.phase==='play'&&!this.duel&&!this.paused&&p&&!p.done&&p.team===this.active}
    defender(p,tile,available=this.available()){
      if(this.map.bases.includes(tile))return
      const rivals=this.p.filter(x=>x.at===tile&&x.team!==p.team&&H.canFight(available,p,x,this.categoryTypes()))
      return rivals.find(x=>x.id===this.carrier)||rivals[0]
    }
    actions(p){
      if(!this.allowed(p))return []
      const out=[],available=this.available()
      for(let d=0;d<6;d++){
        let a=p.at, canShoot=p.bow
        const reach=({x2:2,x3:3,dash:30})[p.boost]||1
        for(let i=1;i<=Math.max(reach,p.bow?5:1);i++){
          const to=H.next(a,d)
          if(!this.graph.adj.get(a).includes(to))break
          const rival=this.defender(p,to,available)
          if(i<=reach){
            const exit=this.graph.land(to)
            const guard=rival||(exit!==to?this.defender(p,exit,available):undefined)
            out.push({d,to,i,op:'move',target:guard?.id,exit:exit===to?undefined:exit})
          }
          const target=canShoot&&i<=5&&this.defender(p,to,['bow'])
          if(target)out.push({d,to,i,op:'shoot',target:target.id})
          if(rival)break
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
      if(type&&type!=='bow'){p.boost=type;found.push(type==='dash'?'a dash':type+' speed')}
      if(this.chest===a){this.carrier=p.id;this.chest=null;found.push('the treasure')}
      if(found.length){
        const itemHU={'a bow':'íj','the treasure':'kincs','a dash':'roham','x2 speed':'dupla lépés','x3 speed':'tripla lépés'}
        const loot=found.map(x=>itemHU[x]||['gyémánt','csillag','szív','háromszög','hold','kereszt'][i])
        this.record(p.name+' picked up '+found.join(' and ')+'.','pickup',p.name+' szerzeménye · '+loot.join(', '))
      }
      if((this.cfg.goal==='hunt'&&this.bags[t].length===this.cfg.count)||
         (this.carrier===p.id&&a===this.map.bases[t]))this.win(t)
    }
    resetPlayer(p){
      if(p.bow)this.drops[p.at]=(this.drops[p.at]||0)+1
      if(this.carrier===p.id){this.chest=p.at;this.carrier=null}
      p.at=this.map.bases[p.team];p.warp=null;p.boost='';p.bow=false
    }
    categoryKey(bank){return 'bank/'+encodeURIComponent(bank.id)}
    categoryBank(key){return this.banks.find(b=>b.category&&b.enabled&&this.categoryKey(b)===key)}
    categoryTypes(){return Object.fromEntries(this.banks.filter(b=>b.category&&b.enabled).map(b=>[this.categoryKey(b),[...new Set(b.bank.map(q=>q[0]))]]))}
    questionPool(a,b,category,nonPhysical=false){
      const bank=this.categoryBank(category)
      return (bank?bank.bank:this.bank.filter(q=>q[0]===category)).filter(q=>q[0]!=='physical'||!nonPhysical&&H.canFight(['physical'],a,b))
    }
    available(){
      return [...H.contests.filter(t=>this.cfg[t]&&(t==='rps'||t==='ttt'||t==='math'||this.bank.some(q=>q[0]===t))),
        ...this.banks.filter(b=>b.category&&b.enabled&&b.bank.length).map(b=>this.categoryKey(b))]
    }
    actsFor(a,b){
      return this.available().filter(t=>H.canFight([t],a,b,this.categoryTypes()))
    }
    fallback(d){
      const a=this.who(d.a),b=this.who(d.b)
      if(d.category)return this.questionPool(a,b,d.category,true).length?d.category:undefined
      const options=this.actsFor(a,b),types=this.categoryTypes()
      return options.find(t=>(types[t]||[t]).some(k=>k!=='physical'))||(d.type==='choose'?options[0]:undefined)
    }
    switchGame(d){
      const type=this.fallback(d)
      if(type)this.challenge(this.who(d.a),this.who(d.b),type,null,d.type==='physical')
      else this.finish(null,'skipped')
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
      this.left=this.deadline?Math.max(3000,this.deadline-Date.now()):0
      this.duel={id:++this.ticket,a:p.id,b:b.id,type:'choose',followup,votes:{},prompt:b.name+' chooses the contest.'}
      this.deadline=Date.now()+15000;this.nextBot=Date.now()+750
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
      const d=this.duel
      check(!this.paused&&d?.type==='choose'&&d.id===m.duel&&p.id===d.b,'Only the current defender can choose.')
      const a=this.who(d.a)
      check(this.actsFor(a,p).includes(m.type),'That category is unavailable.')
      this.challenge(a,p,m.type)
    }
    challenge(a,b,type,excludePrompt=null,nonPhysical=false){
      check(this.actsFor(a,b).includes(type),'That category is unavailable.')
      const source=this.categoryBank(type),category=source?type:undefined
      const pool=this.questionPool(a,b,type,nonPhysical).filter(q=>q[1]!==excludePrompt)
      const deck=type+(source?(pool.some(q=>q[0]==='physical')?'|human':'|questions'):'')
      let prompt='Choose a hand in secret.',answer,options,promptHU,optionsHU,answerHU
      if(type==='ttt'){prompt='Get three in a row.';promptHU='Legyen három jeled egy sorban!'}
      else if(!source&&type==='math'&&!this.bank.some(q=>q[0]==='math')){
        do{
          const x=6+Math.floor(Math.random()*17), y=3+Math.floor(Math.random()*10), z=Math.floor(Math.random()*27)
          prompt=x+' × '+y+' + '+z+' = ?';answer=x*y+z
        }while(prompt===excludePrompt)
      }else if(type!=='rps'){
        check(pool.length,'That category is unavailable.')
        if(excludePrompt)this.draws[deck]=(this.draws[deck]||[]).filter(q=>q[1]!==excludePrompt)
        if(!this.draws[deck]?.length)this.draws[deck]=H.shuffle(pool)
        const row=this.draws[deck].pop();type=row[0];prompt=row[1];answer=row[2]
        promptHU=row[3]?.prompt
        if(type==='quiz'){
          const indices=H.shuffle([0,1,2,3])
          options=indices.map(i=>answer[i])
          if(row[3])optionsHU=indices.map(i=>row[3].answer[i])
          answer=indices.indexOf(0)
        }else if(type==='text')answerHU=row[3]?.answer
      }
      this.duel={id:++this.ticket,a:a.id,b:b.id,type,category,prompt,promptHU,answer,answerHU,options,optionsHU,votes:{}}
      if(type==='ttt')Object.assign(this.duel,{grid:Array(9).fill(null),x:pick([a.id,b.id]),round:1})
      if(type==='ttt')this.duel.next=this.duel.x
      this.deadline=Date.now()+(type==='physical'?60000:25000)
      this.nextBot=Date.now()+1200
      this.record(a.name+' vs '+b.name+' • Contest started.','duel',a.name+' és '+b.name+' párbaja elkezdődött.')
    }
    // Reveal a solution only after both responses are final or the deadline passes.
    // Each seat receives only its own submission, even after reconnecting.
    review(d,winner,expired=false){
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
      const d=this.duel
      if(d&&d.type!=='rps'&&d.type!=='choose')return null
      const result=id?this.reviews.get(id):this.lastResult
      if(!result)return null
      if(!host)return result
      const local=this.p.filter(p=>p.kind==='local').map(p=>this.reviews.get(p.id)).filter(r=>r?.id===result.id)
      return {...result,local:local.map(r=>r.own)}
    }
    tieBreak(d,reason='equal'){
      this.lastResult=null
      this.reviews.delete(d.a);this.reviews.delete(d.b)
      this.review(d,null)
      // RPS is the universal tiebreaker even when its normal category is off.
      // Keep the contested tile and remaining movement clock until it is settled.
      this.duel={id:++this.ticket,a:d.a,b:d.b,type:'rps',prompt:'Choose a hand in secret.',votes:{},round:1,tiebreak:reason}
      this.outcome=null
      this.deadline=Date.now()+25000;this.nextBot=Date.now()+1200
      this.record('Tied duel. Rock, paper, scissors decides the winner.','duel','Döntetlen párbaj. Kő, papír, olló dönti el a győztest.')
    }
    ticMove(p,m){
      const d=this.duel
      check(m.op==='answer'&&p.id===d.next,'Wait for your tic-tac-toe turn.')
      check(valid(m.value,0,8)&&d.grid[m.value]===null,'Choose an empty square.')
      d.grid[m.value]=p.id
      const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
      if(lines.some(line=>line.every(i=>d.grid[i]===p.id))){this.finish(p.id,'threeInRow');return}
      if(d.grid.every(v=>v!==null)){
        this.tieBreak(d,'draw');return
      }else d.next=p.id===d.a?d.b:d.a
      d.id=++this.ticket
      this.deadline=Date.now()+25000;this.nextBot=Date.now()+800
    }
    vote(p,m){
      const d=this.duel
      check(d&&m.duel===d.id&&!this.paused&&[d.a,d.b].includes(p.id),'This duel is closed.')
      check(d.type!=='choose','Waiting for the defender.')
      if(d.type==='ttt'){this.ticMove(p,m);return}
      if(d.type==='physical'){
        check(m.op==='switch','The host decides this challenge.')
        this.switchGame(d);return
      }
      check(!(p.id in d.votes),'Answer already locked.')
      check(m.op==='answer'&&(d.type==='rps'?valid(m.value,0,2):d.type==='quiz'?valid(m.value,0,3):d.type==='text'?typeof m.value==='string'&&m.value.trim()&&m.value.length<=120:Number.isFinite(m.value)&&Math.abs(m.value)<=1e12),'Enter a valid guess.')
      d.votes[p.id]=m.value
      if(Object.keys(d.votes).length<2)return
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
        this.duel={...d,id:++this.ticket,votes:{},round:(d.round||1)+1,tie:x}
        delete this.duel.first
        this.deadline=Date.now()+25000;this.nextBot=Date.now()+1200
        this.record('Rock, paper, scissors tied. Play another round.','duel','Döntetlen a kő, papír, ollóban. Új kör következik.')
        return
      }
      if(equal){this.tieBreak(d);return}
      const winner=(rps?delta===1:delta>0)?d.a:d.b
      const why=rps?'hands':binary?'correct':exact(d,d.votes[winner])?'exact':'closer'
      this.review(d,winner)
      this.finish(winner,why)
    }
    finish(winner,reason){
      const d=this.duel,a=this.who(d.a),b=this.who(d.b)
      const entry=this.contested??b.at
      this.contested=null;this.duel=null;this.deadline=this.left?Date.now()+this.left:0
      const loser=winner?(winner===a.id?b.id:a.id):null
      const hands=d.type==='rps'&&Object.keys(d.votes).length===2?[d.votes[d.a],d.votes[d.b]]:undefined
      const why={
        threeInRow:['Three in a row.','Három jel egy sorban.'],
        tttTimeout:['The other player ran out of time.','A másik játékos ideje lejárt.'],
        correct:['Only correct answer.','Egyedül válaszolt helyesen.'],
        exact:['Exact answer.','Pontosan eltalálta.'],
        closer:['Closer to the correct answer.','Közelebb járt a helyes válaszhoz.'],
        judge:['The host chose the winner.','A játékvezető döntött.'],
        void:['The host cancelled the duel.','A játékvezető törölte a párbajt.'],
        skipped:['No alternative game available.','Nincs másik választható játék.'],
        time:winner?['Only one answer arrived in time.','Csak egy válasz érkezett időben.']:['Neither player answered in time.','Egyik játékos sem válaszolt időben.']
      }
      if(reason==='hands'){
        const win=d.votes[winner],lose=d.votes[loser]
        why.hands=[choices[win]+' beats '+choices[lose].toLowerCase()+'.',['A kő legyőzi az ollót.','A papír legyőzi a követ.','Az olló legyőzi a papírt.'][win]]
      }
      const [text,hu]=why[reason]
      this.outcome={id:d.id,type:d.type,category:d.category,a:d.a,b:d.b,winner,loser,reason,text,hu,hands,grid:d.grid,x:d.x}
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
    configValues(changes={}){
      const c={...this.cfg}
      for(const k of Object.keys(c))if(Object.hasOwn(changes,k))c[k]=changes[k]
      check(valid(c.radius,3,7)&&valid(c.count,1,7)&&valid(c.seed,0,999999)&&
        [0,2,3,4,5,6].includes(c.teams)&&['hunt','vault'].includes(c.goal)&&
        [0,15,30,45,60,90].includes(c.seconds)&&valid(c.portals,0,6)&&['bows','boosts','open','assist','requirePhotos',...H.contests].every(k=>typeof c[k]==='boolean'),'Check the game settings.')
      return c
    }
    setConfig(m){
      const c=this.configValues(m.cfg)
      let custom=m.walls===undefined?(this.cfg.radius===c.radius&&c.seed===this.cfg.seed?this.custom:null):m.walls
      if(Array.isArray(m.walls)){
        c.open=!m.walls.length
        if(c.open)custom=null
      }
      if(this.cfg.open&&!c.open&&custom?.length===0)custom=null
      const old=this.p.map(p=>p.team)
      if(this.cfg.teams!==c.teams)this.p.forEach((p,i)=>p.team=c.teams?i%c.teams:i)
      try{this.layout(c,custom)}
      catch(e){this.p.forEach((p,i)=>p.team=old[i]);throw e}
    }
    admin(m){
      if(m.op==='lobby'){this.lobby();return}
      if(m.op==='pause'){
        check(this.phase==='play','Start a game first.')
        if(!this.paused){this.paused=true;this.freeze=Date.now()}
        else{
          if(this.deadline)this.deadline+=Date.now()-this.freeze
          this.paused=false;this.nextBot=Date.now()+700
        }
        return
      }
      if(m.op==='skip'){
        check(this.phase==='play'&&!this.paused,'Resume the game first.')
        if(this.duel)this.finish(null,'void')
        else{this.record(this.label(this.active)+' ended the turn.','move','Vége a körnek · '+this.label(this.active,true));this.advance()}
        return
      }
      if(m.op==='judge'){
        check(this.duel?.type==='physical'&&m.duel===this.duel.id&&!this.paused&&(m.id===null||[this.duel.a,this.duel.b].includes(m.id)),'No such contest.')
        if(m.id===null)this.tieBreak(this.duel,'draw')
        else this.finish(m.id,'judge')
        return
      }
      if(m.op==='takeover'){
        const p=this.who(m.id)
        check(this.phase==='play'&&p&&p.kind==='phone','Choose a phone player.')
        p.auto=!p.auto;return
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
          try{if(!this.cfg.teams)this.balance();else this.layout()}
          catch(err){this.p=previous;this.p.forEach((p,i)=>p.team=teams[i]);throw err}
          break
        }
        case 'team':{
          const p=this.who(m.id)
          check(p&&valid(m.team,0,this.cfg.teams-1),'Unknown team.')
          p.team=m.team;this.layout();break
        }
        case 'balance':this.balance();break
        case 'generate':{
          const {sizes,...plan}=H.playerPlan(this.p.length)
          const cfg=this.configValues({...m.cfg,...plan,seed:(this.cfg.seed+1)%1000000})
          const before=this.p.map(p=>p.team)
          this.p.forEach((p,i)=>p.team=i%plan.teams)
          try{this.layout(cfg,null)}
          catch(error){this.p.forEach((p,i)=>p.team=before[i]);throw error}
          break
        }
        case 'bank':{
          const banks=m.banks!==undefined?cleanBanks(m.banks):[{id:'custom',name:'Custom challenges',enabled:true,bank:cleanBank(m.bank)}]
          const bank=banks.filter(b=>b.enabled&&!b.category).flatMap(b=>b.bank)
          if(m.enabled!==undefined){
            check(Array.isArray(m.enabled)&&m.enabled.every(t=>H.contests.includes(t)),'Check the game settings.')
            for(const type of H.contests)this.cfg[type]=m.enabled.includes(type)
          }
          this.banks=banks;this.bank=bank;this.draws={};break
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
      if(m.op==='choose')this.choose(p,m)
      else if(['answer','switch'].includes(m.op))this.vote(p,m)
      else this.perform(p,m)
    }
    autoMove(p){
      const options=this.actions(p)
      if(!options.length){this.perform(p,{op:'pass',turn:this.turn});return}
      let goals=this.map.sites.filter((_,i)=>!this.bags[p.team].includes(i))
      if(this.cfg.goal==='vault'){
        const holder=this.who(this.carrier)
        goals=[this.chest||(holder.team===p.team?this.map.bases[p.team]:holder.at)]
      }
      // Spread teammates over different unclaimed relics. Break out of long stalemates.
      const party=this.p.filter(x=>x.team===p.team)
      if(goals.length>1&&party.length>1){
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
      const d=this.duel
      if(this.deadline&&now>=this.deadline){
        if(d){
          if(d.type==='ttt')this.finish(d.next===d.a?d.b:d.a,'tttTimeout')
          else if(d.type==='physical'||d.type==='choose')this.switchGame(d)
          else{
            const winner=+Object.keys(d.votes)[0]||null
            this.review(d,winner,true)
            this.finish(winner,'time')
          }
        }else{this.record(this.label(this.active)+' ran out of time.','move','Lejárt az idő · '+this.label(this.active,true));this.advance()}
        return true
      }
      if(now<this.nextBot)return false
      this.nextBot=now+800
      const auto=p=>p.kind==='bot'||p.auto
      if(d){
        if(d.type==='choose'){
          const defender=this.who(d.b)
          if(!auto(defender))return false
          const options=this.actsFor(this.who(d.a),defender)
          if(!options.length)this.finish(null,'skipped')
          else this.choose(defender,{duel:d.id,type:pick(options)})
          return true
        }
        if(d.type==='ttt'){
          const p=this.who(d.next)
          if(!auto(p))return false
          const empty=d.grid.flatMap((v,i)=>v===null?[i]:[])
          this.vote(p,{duel:d.id,op:'answer',value:pick(empty)})
          return true
        }
        const ready=this.p.filter(p=>auto(p)&&[d.a,d.b].includes(p.id)&&!(p.id in d.votes))
        const p=ready.length>1?pick(ready):ready[0]
        if(!p)return false
        if(d.type==='physical')this.vote(p,{duel:d.id,op:'switch'})
        else{
          const v=d.type==='text'?(Math.random()<.4?d.answer:'?'):d.type==='rps'?pick([0,1,2]):d.type==='quiz'?pick([0,1,2,3]):d.answer+(Math.random()<.25?0:pick([-1,1])*Math.ceil(Math.random()*9))
          this.vote(p,{duel:d.id,op:'answer',value:v})
        }
        return true
      }
      const p=this.p.find(p=>auto(p)&&this.allowed(p))
      if(!p)return false
      this.autoMove(p);return true
    }
    view(forId,host=false,online=null){
      const d=this.duel
      const controlled=this.p.filter(p=>host?p.kind==='local':p.id===forId&&!p.auto)
      const actions=Object.fromEntries(controlled.map(p=>[p.id,this.actions(p)]))
      const categories=d?.type==='choose'&&controlled.some(p=>p.id===d.b)?this.actsFor(this.who(d.a),this.who(d.b)):undefined
      return {phase:this.phase,cfg:this.cfg,map:this.map,custom:!!this.custom,turn:this.turn,round:this.round,
        p:this.p.map(p=>({...p,online:p.kind!=='phone'||!online||online.has(p.id)})),actions,
        bags:this.bags,chest:this.chest,carrier:this.carrier,drops:this.drops,paused:this.paused,
        winner:this.winner,active:this.active,order:this.order,log:this.log,
        ms:this.deadline?Math.max(0,this.deadline-(this.paused?this.freeze:Date.now())):null,
        categoryNames:Object.fromEntries(this.banks.filter(b=>b.category).map(b=>[this.categoryKey(b),b.name])),categoryTypes:this.categoryTypes(),
        available:this.available(),outcome:this.outcome,result:this.resultView(forId,host),
        duel:d?{categories,grid:d.grid,x:d.x,next:d.next,round:d.round,tie:d.tie,retry:d.retry,tiebreak:d.tiebreak,id:d.id,a:d.a,b:d.b,type:d.type,category:d.category,prompt:d.prompt,promptHU:d.promptHU,options:d.options,optionsHU:d.optionsHU,locked:Object.keys(d.votes).map(Number),
          followup:d.followup,fallback:['choose','physical'].includes(d.type)?this.fallback(d):undefined}:null,
        me:forId,host,banks:host&&this.phase==='lobby'?this.banks:undefined,bank:host&&this.phase==='lobby'?this.bank:undefined}
    }
  }
  return Room
})(typeof require==='function'?require('./public/hex'):Hex,typeof require==='function'?require('./map'):Maps)
if(typeof module!=='undefined')module.exports=Game
