// Sizes and movement, shared by the server (who decides) and the screens (which draw).
// Metres and milliseconds. x: right, y: up, z: from the goal line towards the kicker. Everybody,
// the goalkeeper too, sees the goal from behind the ball, so left is left on every screen.
const Pitch=(()=>{
  const HALF=3.66, BAR=2.44, POST=.06, BALL=.11, SPOT=11
  const RUN=600                      // Run-up
  const REACH=3.2                    // Furthest dive
  const HANDS=1.35                   // A dive this close to the ball saves it, see near()
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
  // How hard the shot was only changes how it looks. A dive always fits inside the flight.
  const flight=power=>1050-350*power
  const diving=d=>120+Math.hypot(d.x,d.y-1.1)*150
  function ball(kick,ms){
    const u=clamp(ms/flight(kick.power),0,1),arch=4*u*(1-u)
    const lift=Math.min(.6,kick.y*.35)*(1.2-kick.power)
    return {x:kick.x*u+kick.curl*1.4*arch,y:BALL+(kick.y-BALL)*u+lift*arch,z:SPOT*(1-u)}
  }
  function reach(x,y){
    x=clamp(x,-9,9);y=clamp(y,.12,2.6)
    const d=Math.hypot(x,y-1.1),k=d>REACH?REACH/d:1
    return {x:x*k,y:1.1+(y-1.1)*k}
  }
  // Hands, hips and feet, ms after the dive began. No dive: standing in the middle.
  function keeper(dive,ms=0){
    const rest={hands:{x:0,y:1.15},hips:{x:0,y:.92},feet:{x:0,y:.05}}
    if(!dive)return rest
    const time=diving(dive)
    const t=clamp(ms/time,0,1),s=1-(1-t)**2
    // Nobody hangs in the air.
    const late=Math.max(0,ms-time-150)/1000,drop=4.9*late*late
    const hands={x:dive.x*s,y:Math.max(.12,1.15+(dive.y-1.15)*s-drop)}
    const side=Math.min(1,Math.abs(dive.x)/1.6)
    const hips={x:dive.x*.62*s,y:Math.max(.16,.92+(.92+(dive.y-1.1)*.55-.92)*s-drop)}
    const dx=hips.x-hands.x,dy=hips.y-hands.y,n=Math.hypot(dx,dy)||1
    const flat={x:hips.x+dx/n*.85,y:hips.y+dy/n*.85},stand={x:hips.x,y:.05}
    return {hands,hips,feet:{x:stand.x+(flat.x-stand.x)*side*s,y:Math.max(.05,stand.y+(flat.y-stand.y)*side*s)}}
  }
  function gap(p,a,b){
    const x=b.x-a.x,y=b.y-a.y,n=x*x+y*y,t=n?clamp(((p.x-a.x)*x+(p.y-a.y)*y)/n,0,1):0
    return Math.hypot(p.x-a.x-x*t,p.y-a.y-y*t)
  }
  // The right side matters more than the right height.
  const near=(kick,dive)=>Math.hypot(kick.x-dive.x,(kick.y-dive.y)*.75)
  // Only the two places count: where the ball goes and where the goalkeeper went. No dive: standing in the middle.
  function outcome(kick,dive){
    const pose=keeper(dive,dive?diving(dive):0)
    const x=Math.abs(kick.x),y=kick.y
    if(x>HALF+POST*2+BALL||y>BAR+POST*2+BALL)return 'wide'
    if(x>HALF-BALL*.5||y>BAR-BALL*.5)return 'post'
    if(dive&&near(kick,dive)<HANDS)return 'save'
    if(gap(kick,pose.hands,pose.hips)<.42||gap(kick,pose.hips,pose.feet)<.35||!dive&&gap(kick,{x:-.45,y:1.1},{x:.45,y:1.1})<.45)return 'save'
    return 'goal'
  }
  return {HALF,BAR,POST,BALL,SPOT,RUN,REACH,HANDS,near,clamp,flight,diving,ball,reach,keeper,outcome}
})()
if(typeof module!=='undefined')module.exports=Pitch
