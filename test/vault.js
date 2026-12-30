// Uneven rosters. Matched seeds for the two settings, alternating smaller side.
const H=require('../public/hex'),Game=require('../game')
const N=Number(process.argv[2]||100),original=Math.random
function run(assist){
  const game=new Game()
  game.revealMs=0
  game.admin({op:'config',cfg:{teams:2,goal:'vault',seconds:0,portals:2,assist}})
  for(let i=0;i<5;i++)game.add(null,null,'bot')
  let shorter=0,gap=0,smallWins=0,largeWins=0,unfinished=0
  for(let i=0;i<N;i++){
    Math.random=H.rng(i+1700)
    game.lobby()
    const small=i%2
    game.p[4].team=1-small
    game.admin({op:'config',cfg:{seed:i+90}})
    const costs=game.map.costs,diff=costs[1-small]-costs[small]
    gap+=diff
    if(diff>0)shorter++
    if(assist&&diff<0)throw Error('Smaller team assigned longer trip')
    game.start()
    for(let n=0;n<1200&&!game.ended();n++)game.tick()
    if(!game.ended())unfinished++
    else if(game.winner===small)smallWins++
    else largeWins++
  }
  console.log(JSON.stringify({assist,players:[2,3],portals:2,boards:N,shorter,meanRoundTripAdvantage:gap/N,smallWins,largeWins,unfinished}))
}
try{run(false);run(true)}finally{Math.random=original}
