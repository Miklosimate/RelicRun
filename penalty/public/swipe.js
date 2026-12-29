// Turns a finger's path into a shot or a dive. A path is a list of {x,y,t}: pixels and milliseconds.
// view: {ball, toGoal(px,py), ground, height} comes from the scene the finger draws on.
const Swipe=((P)=>{
  function measure(path){
    if(!path||path.length<2)return null
    // Resting the finger before the flick does not make it slower.
    const first=path[0]
    let from=path.findIndex(p=>Math.hypot(p.x-first.x,p.y-first.y)>8)
    if(from<1)return null
    from--
    const a=path[from],b=path[path.length-1]
    let length=0,bow=0
    const dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy)
    if(n<30)return null
    for(let i=from+1;i<path.length;i++){
      const p=path[i],q=path[i-1]
      length+=Math.hypot(p.x-q.x,p.y-q.y)
      const off=((p.x-a.x)*dy-(p.y-a.y)*dx)/n
      if(Math.abs(off)>Math.abs(bow))bow=off
    }
    return {a,b,dx,dy,n,length,bow,time:Math.max(16,b.t-a.t)}
  }
  // The shot goes where the finger went, as if it had started on the ball. Fast is hard, a curved path bends the ball.
  function shot(path,view){
    const m=measure(path)
    if(!m||m.dy>-30)return null
    let x=view.ball.x+m.dx,y=view.ball.y+m.dy
    // A short flick: follow its direction along the grass to the goal line.
    if(y>view.ground){const k=(view.ground-view.ball.y)/m.dy;x=view.ball.x+m.dx*k;y=view.ground}
    const goal=view.toGoal(x,y),speed=m.length/view.height/(m.time/1000)
    return {x:P.clamp(goal.x,-8,8),y:P.clamp(goal.y,P.BALL,6),power:P.clamp((speed-.7)/3.3,0,1),
      // Moving up the screen, a bow to the right is negative here.
      curl:P.clamp(-m.bow/m.n/.25,-1,1)}
  }
  // The goalkeeper's hands go as far as the finger went, from the middle of the goal. A tap means: stay there.
  function dive(path,view){
    const m=measure(path)
    if(!m)return {x:0,y:1.1}
    const o=view.toGoal(0,0),e=view.toGoal(m.dx,m.dy)
    return P.reach((e.x-o.x)*1.25,1.1+(e.y-o.y)*1.25)
  }
  return {shot,dive}
})(typeof require==='function'?require('./pitch'):Pitch)
if(typeof module!=='undefined')module.exports=Swipe
