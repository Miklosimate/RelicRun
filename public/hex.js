// Pointy-top hexagons. Screen direction order starts due east.
const Hex = (() => {
  const dirs = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]]
  const names = ['E','SE','SW','W','NW','NE']
  const species=['Fox','Frog','Owl','Bear','Rabbit','Cat','Panda','Wolf','Penguin','Bat','Koala','Tiger','Mouse','Otter','Lynx','Hen']
  const gates=['cyan','pink','yellow','green','purple','orange']
  const contests=['rps','math','history','estimate','quiz','text','physical']
  const human=p=>p&&p.kind!=='bot'&&!p.auto
  const canFight=(available,a,b)=>available.some(t=>t!=='physical'||human(a)&&human(b))
  const teams=['Ember','Tide','Dusk','Sun','Frost','Bloom']
  const teamsHU=['Parázs','Dagály','Alkony','Nap','Dér','Virág']
  const gatesHU=['türkiz','rózsaszín','sárga','zöld','lila','narancssárga']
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
  return {dirs,names,namesHU,species,gates,gatesHU,teams,teamsHU,contests,canFight,xy,key,next,edge,rotate,dist,point,cells,edges,rng,shuffle}
})()
if(typeof module!=='undefined')module.exports=Hex
