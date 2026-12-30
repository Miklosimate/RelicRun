// Shared by the server, balance experiments and standalone practice build.
const Maps = (H => {
  const {next,edge,dist,rotate,cells,edges,key,shuffle,rng}=H
  function graph(R,walls,portals=[]) {
    const all=cells(R), include=new Set(all), locked=new Set(walls)
    const adj=new Map(all.map(a=>[a,H.dirs.map((_,d)=>next(a,d)).filter(b=>include.has(b)&&!locked.has(edge(a,b)))]))
    return routing(all,adj,portals)
  }
  // Physical neighbors control steps and shots. The travel graph redirects only
  // the last tile of a walk, so a gate never bounces the player straight back.
  function routing(all,adj,portals){
    const warp=new Map(portals.flatMap(([a,b])=>[[a,b],[b,a]]))
    const land=tile=>warp.get(tile)??tile
    const travel=warp.size?new Map(all.map(x=>[x,adj.get(x).map(land)])):adj
    const reverse=warp.size?new Map(all.map(x=>[x,[]])):adj
    if(warp.size)for(const [a,outs] of travel)for(const b of outs)reverse.get(b).push(a)
    function bfs(start,links=travel) {
      const q=[start], cost={[start]:0}
      for(let i=0;i<q.length;i++)for(const b of links.get(q[i]))if(cost[b]===undefined){
        cost[b]=cost[q[i]]+1;q.push(b)
      }
      return cost
    }
    const toGoal=goal=>bfs(goal,reverse)
    const connected=()=>Object.keys(bfs('0,0')).length===all.length&&
      (!warp.size||Object.keys(toGoal('0,0')).length===all.length)
    return {all,adj,land,bfs,toGoal,connected}
  }
  // density is the percentage of inner edges to wall off. Connectivity can stop it a little short.
  function maze(R,seed,goal,density=33) {
    const rand=rng(seed), taken=new Set(), walls=new Set()
    // Leave three gates to the vault, or a six-way crossroads for the hunt.
    if(goal==='vault')for(const d of [1,3,5])walls.add(edge('0,0',next('0,0',d)))
    for(const e of shuffle(edges(R),rand)){
      if(taken.has(e))continue
      let [a,b]=e.split('|')
      const orbit=[]
      for(let i=0;i<6;i++){
        orbit.push(edge(a,b));taken.add(edge(a,b));a=rotate(a);b=rotate(b)
      }
      if(!dist(a)||!dist(b)||walls.size>=Math.round(density/100*3*R*(3*R+1)))continue
      for(const w of orbit)walls.add(w)
      const g=graph(R,walls)
      if(!g.connected()||[...g.adj.values()].some(ns=>ns.length<2))for(const w of orbit)walls.delete(w)
    }
    return [...walls]
  }
  function homes(R,n) {
    let a=key(R,0);const rim=[]
    for(const d of [2,3,4,5,0,1])for(let i=0;i<R;i++){rim.push(a);a=next(a,d)}
    return Array.from({length:n},(_,i)=>rim[Math.round(i*rim.length/n)])
  }
  // Each team starts side by side along the rim. Every side gets the same number of tiles.
  function camps(R,bases,want){
    const rim=homes(R,6*R),gap=Math.floor(rim.length/bases.length),size=Math.max(1,Math.min(want,5,gap-1))
    return bases.map(b=>{
      const i=rim.indexOf(b)
      return Array.from({length:size},(_,k)=>rim[(i+(k%2?1:-1)*Math.ceil(k/2)+rim.length)%rim.length])
    })
  }
  // Held-Karp open paths for every subset, then partition those paths across runners.
  function makespan(D,base,sites,runners) {
    const n=sites.length, size=1<<n, best=new Float64Array(size).fill(Infinity)
    const end=new Float64Array(n*size).fill(Infinity)
    best[0]=0
    for(let i=0;i<n;i++)end[(1<<i)*n+i]=D[base][sites[i]]
    for(let mask=1;mask<size;mask++)for(let i=0;i<n;i++)if(mask&(1<<i)){
      const v=end[mask*n+i]
      if(v<best[mask])best[mask]=v
      for(let j=0;j<n;j++)if(!(mask&(1<<j))){
        const ix=(mask|(1<<j))*n+j
        end[ix]=Math.min(end[ix],v+D[sites[i]][sites[j]])
      }
    }
    let prev=best
    for(let k=2;k<=Math.min(runners,n);k++){
      const cur=prev.slice()
      for(let mask=1;mask<size;mask++)for(let sub=mask;sub;sub=(sub-1)&mask)
        cur[mask]=Math.min(cur[mask],Math.max(prev[mask^sub],best[sub]))
      prev=cur
    }
    return prev[size-1]
  }
  const spread=a=>Math.max(...a)-Math.min(...a)
  // Reject placements that strand a player, including on hand-drawn maps.
  function portalSet(g,bases,n,rand,D,home){
    if(!n)return []
    const pool=g.all.filter(x=>x!=='0,0'&&!home.has(x))
    let best=[],loss=Infinity
    // Crowded boards need more tries before one layout keeps every tile reachable.
    for(let i=0;i<36||!best.length&&i<400;i++){
      const left=shuffle(pool.slice(),rand),pairs=[]
      while(pairs.length<n){
        const a=left.pop(),j=left.findIndex(b=>D[a][b]>=4)
        const b=left.splice(j<0?0:j,1)[0]
        pairs.push([a,b])
      }
      const routes=routing(g.all,g.adj,pairs)
      if(!routes.connected())continue
      const center=routes.toGoal('0,0')
      const access=bases.map(b=>Math.min(...pairs.flat().map(x=>D[b][x])))
      const saving=bases.map(b=>center[b])
      const score=4*spread(access)+8*spread(saving)+2*Math.max(0,2-Math.min(...access))
      if(score<loss){loss=score;best=pairs}
    }
    if(!best.length)throw Error('No safe portal layout found. Try fewer pairs or open more walls.')
    return best
  }
  function vaultLayout(g,D,bases,sizes,ends,assist,home){
    let best={tile:'0,0',bases,assisted:false},loss=Infinity
    if(!assist||!spread(sizes))return best
    // Sort starts by graph distance and assign the shortest trips to smaller parties.
    const order=sizes.map((_,i)=>i).sort((a,b)=>sizes[a]-sizes[b])
    for(const tile of g.all){
      if(home.has(tile)||ends.has(tile))continue
      const slots=bases.slice().sort((x,y)=>D[x][tile]-D[y][tile])
      const assigned=bases.slice()
      order.forEach((t,i)=>assigned[t]=slots[i])
      const costs=assigned.map(b=>D[b][tile])
      let score=dist(tile)*1.5+(g.adj.get(tile).length<2?25:0)+10*Math.max(0,3-Math.min(...costs))
      for(let j=1;j<order.length;j++)for(let k=0;k<j;k++){
        const a=order[k],b=order[j],delta=Math.min(2,sizes[b]-sizes[a])
        const gap=costs[b]-costs[a]
        score+=3*(gap-delta)**2+(delta&&!gap?45:0)
      }
      if(score<loss){loss=score;best={tile,bases:assigned,assisted:true}}
    }
    return best
  }
  // Tiles between two hexes in a straight line, ignoring walls.
  const hops=(a,b)=>{const [q,r]=a.split(','),[u,v]=b.split(',');return dist(key(q-u,r-v))}
  // The host's own number of bows, chariots or speed tiles. Whole rings keep two, three or six sides
  // equal. The rest is spread over the board with the nearest one about as far from every
  // base. Rings use the widest gap that still fits; types take turns.
  function setItems(items,empty,want,types,gaps,n,bases,D,rand){
    let set=Object.keys(items).filter(x=>types.includes(items[x])),turn=0
    const put=x=>{items[x]=types[turn%types.length];empty.delete(x);set.push(x)}
    const even=bases.length===n
    if(set.length>want||!even){for(const x of set){delete items[x];empty.add(x)};set=[]}
    for(const gap of gaps)for(const a of shuffle([...empty],rand)){
      if(!even||want-set.length<n)break
      const ring=Array.from({length:n},(_,i)=>{let x=a;for(let j=0;j<i*6/n;j++)x=rotate(x);return x})
      if(ring.every(x=>empty.has(x))&&ring.every(x=>set.every(b=>hops(x,b)>=gap))){ring.forEach(put);turn++}
    }
    if(set.length>=want)return
    // Compare random layouts that keep them apart: equal trips first, then equal shares of the board.
    let best=[],loss=Infinity
    // Many tiles leave little to choose between layouts, so fewer are enough.
    for(let t=0;t<(want>20?60:240);t++){
      const pool=shuffle([...empty],rand),next=set.slice()
      for(const apart of [4,3,2,1])for(const x of pool)if(next.length<want&&next.every(b=>hops(x,b)>=apart))next.push(x)
      const share=bases.map(()=>0)
      for(const x of next){
        const trips=bases.map(b=>D[b][x]),low=Math.min(...trips),owners=trips.filter(d=>d===low).length
        trips.forEach((d,k)=>{if(d===low)share[k]+=1/owners})
      }
      const near=bases.map(b=>Math.min(...next.map(x=>D[b][x])))
      const score=4*spread(near)+2*spread(share)+3*Math.max(0,2-Math.min(...near))+5*(want-next.length)
      if(score<loss){loss=score;best=next}
    }
    for(const x of best)if(!set.includes(x)){put(x);turn++}
  }
  function build(cfg,sizes,custom) {
    const {radius:R,seed,goal,count}=cfg, rand=rng(seed^0x67812)
    const walls=cfg.open?[]:custom??maze(R,seed,goal,cfg.density), legal=new Set(edges(R))
    if(!Array.isArray(walls)||walls.length>legal.size||walls.some(w=>!legal.has(w)))throw Error('Invalid wall edge.')
    const g=graph(R,walls)
    if(!g.connected())throw Error('Those walls cut off part of the maze. Open a path to every hex.')
    let bases=homes(R,sizes.length)
    const rows=camps(R,bases,Math.max(...sizes)),campOf=new Map(bases.map((b,i)=>[b,rows[i]])),home=new Set(rows.flat())
    const distances=graph=>Object.fromEntries(g.all.map(a=>[a,graph.bfs(a)]))
    const physical=distances(g)
    const portals=portalSet(g,bases,cfg.portals===null?H.autoPortals(R):Math.min(cfg.portals||0,H.portalLimit(R)),rand,physical,home)
    const ends=new Set(portals.flat())
    const D=portals.length?distances(graph(R,walls,portals)):physical
    const vault=vaultLayout(g,D,bases,sizes,ends,goal==='vault'&&cfg.assist!==false,home)
    bases=vault.bases
    const pool=g.all.filter(a=>dist(a)<R&&dist(a)>0&&!ends.has(a))
    if(pool.length<count)pool.push('0,0')
    let sites=[], score=Infinity, costs=[], first=[]
    if(goal==='vault'){
      first=bases.map(b=>D[b][vault.tile])
      costs=bases.map((b,i)=>first[i]+D[vault.tile][b])
    }else{
      for(let t=0;t<144;t++){
        const a=shuffle(pool.slice(),rand).slice(0,count)
        // Test a rotationally symmetric candidate for compatible site counts.
        if(t%3===0 && [2,3,4,6].includes(count)){
          const stride=count===4?2:6/count
          for(let j=1;j<6/stride;j++){
            let b=a[j-1];for(let z=0;z<stride;z++)b=rotate(b)
            a[j]=b
          }
          if(count===4)a[3]='0,0'
        }else if(t%2===0)a[0]='0,0'
        if(a.length!==count||new Set(a).size!==count||a.some(x=>ends.has(x)))continue
        const nearest=bases.map(b=>Math.min(...a.map(x=>D[b][x])))
        const cost=bases.map((b,i)=>makespan(D,b,a,sizes[i]))
        const close=a.flatMap((x,i)=>a.slice(i+1).map(y=>Math.max(0,3-D[x][y]))).reduce((x,y)=>x+y,0)
        const loss=10*spread(cost)+3*spread(nearest)+2*close+4*Math.max(0,2-Math.min(...nearest))+
          .12*Math.abs(cost.reduce((x,y)=>x+y,0)/sizes.length-(R+count))
        if(loss<score){score=loss;costs=cost;sites=a;first=nearest}
      }
    }
    // Place matched sets of power-ups on rotational orbits away from the homes.
    const empty=new Set(g.all.filter(a=>a!=='0,0'&&a!==vault.tile&&!ends.has(a)&&!sites.includes(a)&&!home.has(a)))
    const items={},types=[...(cfg.bows?['bow']:[]),...(cfg.boosts&&cfg.boostCount==null?H.speeds:[]),...(cfg.chariots&&cfg.chariotCount==null?['chariot']:[])]
    const n=[2,3,6].includes(sizes.length)?sizes.length:3
    for(const type of types){
      let available=shuffle([...empty],rand)
      for(const a of available){
        const orbit=[];let x=a
        for(let i=0;i<n;i++){
          orbit.push(x)
          for(let j=0;j<6/n;j++)x=rotate(x)
        }
        if(!orbit.every(x=>empty.has(x)))continue
        for(const y of orbit){items[y]=type;empty.delete(y)}
        break
      }
      if(!Object.values(items).includes(type))for(const x of available.slice(0,n)){items[x]=type;empty.delete(x)}
    }
    if(cfg.bows&&cfg.bowCount!=null)setItems(items,empty,cfg.bowCount,['bow'],[2],n,bases,D,rand)
    if(cfg.chariots&&cfg.chariotCount!=null)setItems(items,empty,cfg.chariotCount,['chariot'],[2],n,bases,D,rand)
    // Last, so a high number never takes the room of the bows and chariots.
    if(cfg.boosts&&cfg.boostCount!=null)setItems(items,empty,cfg.boostCount,H.speeds,[3,2,1],n,bases,D,rand)
    return {walls:[...new Set(walls)],bases,camps:bases.map(b=>campOf.get(b)),sites,items,costs,first,portals,vault:vault.tile,assisted:vault.assisted}
  }
  return {graph,maze,homes,makespan,build}
})(typeof require==='function'?require('./public/hex'):Hex)
if(typeof module!=='undefined')module.exports=Maps
