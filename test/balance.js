// Repeatable experiment. The same seed controls turn order, guesses and bot tie breaks.
const H=require('../public/hex'),Game=require('../game')
const fixed=process.argv.includes('--fixed')
const N=Number(process.argv[2]||60)
function experiment(teams,players,goal){
  const g=new Game()
  if(fixed)g.advance=function(){this.begin((this.order.indexOf(this.active)+1)%this.order.length)}
  g.admin({op:'config',cfg:{teams,goal,seconds:0}})
  for(let i=0;i<players;i++)g.add(null,null,'bot')
  const wins=g.map.bases.map(()=>0),places=wins.slice(),turns=[]
  let ties=0,duels=0,maxGap=0
  for(let k=0;k<N;k++){
    g.lobby()
    g.admin({op:'config',cfg:{seed:k+90}})
    const {costs}=g.map
    maxGap=Math.max(maxGap,Math.max(...costs)-Math.min(...costs))
    g.start()
    let steps=0
    while(!g.ended()&&steps++<1200){
      const d=g.duel
      g.nextBot=0;g.tick()
      if(!d&&g.duel)duels++
    }
    if(!g.ended()){ties++;continue}
    wins[g.winner]++;places[g.initialOrder.indexOf(g.winner)]++
    turns.push(g.round)
  }
  turns.sort((a,b)=>a-b)
  return {fixed,teams,players,goal,boards:N,maxGap,wins,byOrder:places,medianRound:turns[Math.floor(turns.length/2)],duels,unfinished:ties}
}
const original=Math.random
try{
  for(const settings of [[3,15,'hunt'],[3,15,'vault'],[2,10,'hunt'],[0,5,'hunt']]){
    Math.random=H.rng(427)
    console.log(JSON.stringify(experiment(...settings)))
  }
}finally{Math.random=original}
