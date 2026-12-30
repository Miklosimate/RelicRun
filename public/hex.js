// Pointy-top hexagons. Screen direction order starts due east.
const Hex = (() => {
  const dirs = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]
  const names = ['E','SE','SW','W','NW','NE']
  const species=['Fox','Frog','Owl','Bear','Rabbit','Cat','Panda','Wolf','Penguin','Bat','Koala','Tiger','Mouse','Otter','Lynx','Hen']
  species.push('Lion','Elephant','Pig','Monkey','Cow','Sheep','Unicorn','Deer','Hedgehog','Duck','Octopus','Dragon','Bee','Shark')
  const maxPlayers=30,maxBows=20,maxBoosts=40,maxChariots=20
  const speeds=['x2','x3','dash']
  function playerPlan(n){
    if(!Number.isInteger(n)||n<2||n>maxPlayers)throw Error('Use 2–30 joined players.')
    const maxTeams=Math.min(6,Math.max(2,Math.floor(n/2)))
    const candidates=Array.from({length:maxTeams-1},(_,i)=>i+2)
    const score=t=>(Math.ceil(n/t)>5?1000:0)+(n%t?10:0)+Math.abs(n/t-3)+t/100
    const teams=candidates.sort((a,b)=>score(a)-score(b))[0]
    const sizes=Array.from({length:teams},(_,i)=>Math.floor(n/teams)+(i<n%teams?1:0))
    const radius=[3,4,5,6,7].find(r=>1+3*r*(r+1)>=n*5)||7
    return {teams,sizes,radius,count:Math.ceil(Math.max(...sizes)*1.4)}
  }
  // Small boards run out of room for portals, so they take fewer pairs.
  const portalLimit=R=>({3:6,4:9})[R]||12
  // The automatic number grows with the board: 3 pairs on the smallest, 7 on the largest.
  const autoPortals=R=>Math.min(R,portalLimit(R))
  // No portal shares a team color. Pairs 7–12 repeat the six colors with a dashed edge.
  const gates=['white','pink','red','gray','brown','black']
  gates.push(...gates.map(c=>'dashed '+c))
  const contests=['rps','ttt','penalty','math','history','estimate','quiz','text','physical','charades']
  // Games that need no question bank and are never written into one.
  const builtIn=['rps','ttt','penalty']
  const sumKinds=['add','sub','mul','div','mixed','brackets','square','power','root','percent']
  const sumLevels=['easy','medium','hard']
  const human=p=>p&&p.kind!=='bot'&&!p.auto
  const canFight=(available,a,b,types={})=>available.some(t=>(types[t]||[t]).some(kind=>!['physical','charades'].includes(kind)||human(a)&&human(b)))
  const teams=['Orange','Cyan','Purple','Yellow','Blue','Green']
  const teamsHU=['Narancssárga','Türkiz','Lila','Sárga','Kék','Zöld']
  const gatesHU=['fehér','rózsaszín','piros','szürke','barna','fekete']
  gatesHU.push(...gatesHU.map(c=>'szaggatott '+c))
  const namesHU=['K','DK','DNy','Ny','ÉNy','ÉK']
  const xy = id => id.split(',').map(Number)
  const key = (q,r) => q+','+r
  const next = (id,d) => {const [q,r]=xy(id), [a,b]=dirs[d];return key(q+a,r+b)}
  const edge = (a,b) => a<b ? a+'|'+b : b+'|'+a
  const rotate = id => {const [q,r]=xy(id);return key(-r,q+r)}
  const dist = id => {const [q,r]=xy(id);return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))}
  const point = id => {const [q,r]=xy(id);return [Math.sqrt(3)*(q+r/2),1.5*r]}
  function cells(R) {
    const a=[]
    for(let r=-R;r<=R;r++)for(let q=-R;q<=R;q++)if(dist(key(q,r))<=R)a.push(key(q,r))
    return a
  }
  function edges(R) {
    const c=cells(R),s=new Set(c)
    return c.flatMap(a=>dirs.slice(0,3).map((_,d)=>next(a,d)).filter(b=>s.has(b)).map(b=>edge(a,b)))
  }
  function rng(s) {
    return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
  }
  function shuffle(a,rand=Math.random) {
    for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
    return a
  }
  return {sumKinds,sumLevels,portalLimit,autoPortals,maxPlayers,maxBows,maxBoosts,maxChariots,speeds,playerPlan,dirs,names,namesHU,species,gates,gatesHU,teams,teamsHU,contests,builtIn,canFight,xy,key,next,edge,rotate,dist,point,cells,edges,rng,shuffle}
})()
if(typeof module!=='undefined')module.exports=Hex
