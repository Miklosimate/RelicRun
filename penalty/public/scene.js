// Draws the penalty on a canvas. The phones and the projector use the same picture.
// It holds no rules: the server says what happened, the scene lets it play out.
function Scene(canvas,{big=false}={}){
  const NAVY='#0c1a2b'
  let COLORS=['#ffd23c','#ff5a4e']                              // Shirts, for player 0 and 1
  const P=Pitch,g=canvas.getContext('2d'),FAR=big?19:15          // Distance from the camera to the goal
  let W=0,H=0,f=1,ground=0,tall=1,game=null,fate=null,times={},hit=null,crowd=[],trail=null,mark=null,balls=[]
  function size(){
    const r=Math.min(2,window.devicePixelRatio||1)
    W=canvas.clientWidth;H=canvas.clientHeight;canvas.width=W*r;canvas.height=H*r;g.setTransform(r,0,0,r,0,0)
    f=Math.min((big?.6:.9)*W/7.5,(big?.36:.3)*H/2.6)*FAR
    ground=H*(big?.6:.52)
    // The camera is as high as it takes to put the ball near the bottom of the picture.
    tall=H*(big?.26:.3)/(f*(1/(FAR-P.SPOT)-1/FAR))
    crowd=Array.from({length:900},()=>[Math.random(),Math.random(),Math.random()])
  }
  const scale=z=>f/(FAR-z)
  const at=(x,y,z=0)=>{const k=scale(z);return [W/2+x*k,ground-f*tall/FAR+(tall-y)*k]}
  // What a finger needs to know, see swipe.js.
  const view=()=>{
    const [x,y]=at(0,P.BALL,P.SPOT),k=scale(0)
    return {ball:{x,y},ground:at(0,0)[1],height:H,toGoal:(px,py)=>({x:(px-W/2)/k,y:(ground-py)/k})}
  }
  function poly(...points){g.beginPath();points.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p))}
  function line(a,b,width,color){g.strokeStyle=color;g.lineWidth=width;poly(a,b);g.stroke()}

  function stadium(){
    const horizon=ground-f*tall/FAR,top=Math.min(ground-f*3.6/FAR,at(0,0,-14)[1])
    const sky=g.createLinearGradient(0,0,0,top);sky.addColorStop(0,'#081423');sky.addColorStop(1,'#17324d')
    g.fillStyle=sky;g.fillRect(0,0,W,H)
    // The crowd, a wall of small heads that jumps at a goal.
    const from=Math.max(0,top-H*.3),party=fate==='goal'?1:0,now=performance.now()/90
    g.fillStyle='#0f2238';g.fillRect(0,from,W,top-from)
    const shades=['#37536f','#2a4259','#4d6a86',COLORS[0]+'99',COLORS[1]+'99','#c9d6e2aa'],d=big?W/260:W/120
    for(const [x,y,c] of crowd){g.fillStyle=shades[c*shades.length|0];g.fillRect(x*W,from+y*(top-from)-party*Math.abs(Math.sin(now+c*40))*d*1.5,d,d)}
    g.fillStyle='#0a1828';g.fillRect(0,top-H*.03,W,H*.03)
    // Mown stripes run across the pitch.
    const grass=(z0,z1,color)=>{const a=z0===null?top:at(0,0,z0)[1],b=Math.min(H,at(0,0,z1)[1]);if(b>a){g.fillStyle=color;g.fillRect(0,a,W,b-a+1)}}
    grass(null,-3,'#1c7a3e')
    for(let z=-3,i=0;z<FAR-.6;z+=2,i++)grass(z,Math.min(z+2,FAR-.5),i%2?'#1c7a3e':'#239049')
    const b=at(0,0,FAR-.5)[1];if(b<H){g.fillStyle='#239049';g.fillRect(0,b,W,H-b)}
    const w=Math.max(1.5,scale(0)*.09),white='#ffffffd0'
    line([0,ground],[W,ground],w,white)
    poly(at(-9.16,0),at(-9.16,0,5.5),at(9.16,0,5.5),at(9.16,0));g.strokeStyle=white;g.lineWidth=w*1.2;g.stroke()
    const [x,y]=at(0,0,P.SPOT),r=scale(P.SPOT)*.11;g.fillStyle='#ffffffb0';g.beginPath();g.ellipse(x,y,r*1.3,r*.45,0,0,7);g.fill()
  }
  function net(){
    const deep=-1.7,h=P.HALF,t=P.BAR,shake=fate==='goal'&&hit?Math.max(0,1-hit.ms/700):0
    const bulge=(x,y)=>{if(!shake)return 0;const d=Math.hypot(x-hit.x,y-hit.y);return -Math.exp(-d*d*1.4)*.9*shake}
    g.strokeStyle='#ffffff48';g.lineWidth=Math.max(.7,scale(0)*.018)
    const back=(x,y)=>at(x,y,deep*(1-y/t*.45)+bulge(x,y))
    for(let i=0;i<=22;i++){const x=-h+2*h*i/22;poly(...Array.from({length:9},(_,k)=>back(x,t*k/8)));g.stroke();poly(at(x,t),back(x,t));g.stroke()}
    for(let k=0;k<=8;k++){
      const y=t*k/8;poly(...Array.from({length:23},(_,i)=>back(-h+2*h*i/22,y)));g.stroke()
      for(const x of [-h,h]){poly(at(x,y),back(x,y));g.stroke()}
    }
    for(const x of [-h,h])for(let i=1;i<4;i++){const u=i/4;poly(at(x,0,deep*u),at(x,t,deep*.55*u));g.stroke()}
  }
  function frame(){
    const w=scale(0)*P.POST*2,x=P.HALF+P.POST,y=P.BAR+P.POST
    g.lineCap='round';g.lineJoin='round'
    poly(at(-x,0),at(-x,y),at(x,y),at(x,0));g.strokeStyle='#b9c6d0';g.lineWidth=w*1.25;g.stroke();g.strokeStyle='#fff';g.lineWidth=w*.85;g.stroke()
  }
  function shadow(x,z,r){const [a,b]=at(x,0,z),k=scale(z);g.fillStyle='#00000045';g.beginPath();g.ellipse(a,b,r*k,r*k*.28,0,0,7);g.fill()}
  // A player from joints, in metres. Arms and legs are thick lines.
  function person(j,z,shirt,shorts,gloves){
    const k=scale(z),q=p=>at(p.x,p.y,z)
    g.lineCap='round';g.lineJoin='round'
    const limb=(pts,w,color)=>{poly(...pts.map(q));g.strokeStyle=color;g.lineWidth=w*k;g.stroke()}
    for(const l of j.legs){limb(l,.15,'#e0ac85');limb([l[0],{x:l[0].x+(l[1].x-l[0].x)*.75,y:l[0].y+(l[1].y-l[0].y)*.75}],.21,shorts);limb([{x:(l[1].x+l[2].x)/2,y:(l[1].y+l[2].y)/2},l[2]],.15,shirt);limb([l[2],{x:l[2].x+.05,y:l[2].y}],.13,'#101820')}
    limb([j.hips,j.chest],.38,shirt)
    for(const a of j.arms){limb(a,.12,'#e0ac85');limb([a[0],a[1]],.16,shirt);if(gloves){const [x,y]=q(a[2]);g.fillStyle='#fff';g.beginPath();g.arc(x,y,.13*k,0,7);g.fill()}}
    const [x,y]=q(j.head);g.fillStyle='#e0ac85';g.beginPath();g.arc(x,y,.135*k,0,7);g.fill()
    g.fillStyle='#3a2417';g.beginPath();g.arc(x,y-.02*k,.14*k,Math.PI*(gloves?1.05:.8),Math.PI*(gloves?1.95:2.2));g.fill()
  }
  const mid=(a,b,side,bend)=>{const dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy)||1;return {x:(a.x+b.x)/2-dy/n*bend*side,y:(a.y+b.y)/2+dx/n*bend*side}}
  function keeper(now){
    const dive=game&&game.dive,ms=dive?Math.max(0,now-times.dive):0,p=P.keeper(dive,ms),far=dive?Math.min(1,ms/200):0
    // Before the dive the goalkeeper bounces on the spot. Only for show.
    const idle=!far&&game&&game.phase!=='result'?Math.sin(now/170)*.035:0
    const ax=p.hands.x-p.hips.x,ay=p.hands.y-p.hips.y,n=Math.hypot(ax,ay)
    const ux=far?ax/(n||1):0,uy=far?ay/(n||1):1,s=(v,d,o)=>({x:p.hips.x+ux*d*far+uy*o,y:v+idle})
    const chest=far?{x:p.hips.x+ux*.5*far,y:p.hips.y+(uy*far+(1-far))*.5+idle}:s(p.hips.y+.5,0,0)
    const head=far?{x:p.hips.x+ux*.76*far,y:p.hips.y+(uy*far+(1-far))*.8+idle}:s(p.hips.y+.84,0,0)
    const spread=1-far
    const hand=o=>({x:p.hands.x+o*(.52*spread+.1),y:p.hands.y+idle+far*o*.06})
    const foot=o=>({x:p.feet.x+o*(.26*spread+.1),y:p.feet.y+far*(o>0?.12:0)})
    const hips={x:p.hips.x,y:p.hips.y+idle}
    shadow((p.hands.x+p.feet.x)/2,0,.5+far*.5)
    person({hips,chest,head,
      legs:[-1,1].map(o=>[{x:hips.x+o*.09,y:hips.y},mid(hips,foot(o),-o,.09),foot(o)]),
      arms:[-1,1].map(o=>{const a={x:chest.x+o*.2*spread+o*.05,y:chest.y},h=hand(o);return [a,mid(a,h,o*(o>0?-1:-1),.1*spread),h]})},
      0,COLORS[game?1-game.kicker:1],NAVY,true)
  }
  // Only on the projector: on a phone the kicker would stand in the way of the finger.
  function kicker(now){
    if(!game)return
    const running=!!game.kick
    const u=running?P.clamp((now-times.run)/P.RUN,0,1):0,after=running?P.clamp((now-times.run-P.RUN)/350,0,1):0
    // Out of the picture once the ball is on its way: everybody wants to see the goal.
    if(after>=1)return
    g.save();g.globalAlpha=1-after
    const x=-3+2.45*u,z=P.SPOT+2.6-2.4*u,step=Math.sin(u*Math.PI*3.4),swing=u>.8?(u-.8)*5:0
    const hips={x,y:.93+Math.abs(step)*.03},chest={x:x+.05+u*.05,y:1.45},head={x:x+.08+u*.05,y:1.76}
    const kickFoot={x:x+.12+.3*swing*(1-after)+.25*after,y:.06+(u>.6?.35*(1-swing):Math.max(0,step)*.25)*(1-after)+.5*after*(1-after)*2}
    shadow(x,z,.4)
    person({hips,chest,head,
      legs:[[{x:x-.08,y:hips.y},{x:x-.1,y:.5},{x:x-.12-step*.08*(1-u),y:.05+Math.max(0,-step)*.22*(1-u)}],[{x:x+.08,y:hips.y},{x:(x+.1+kickFoot.x)/2+.05,y:.5+swing*.08},kickFoot]],
      arms:[[{x:x-.18,y:1.42},{x:x-.4-u*.08,y:1.2},{x:x-.42-u*.2-step*.08,y:.95+u*.3}],[{x:x+.24,y:1.42},{x:x+.4,y:1.18},{x:x+.42+step*.08,y:.93}]]},
      z,COLORS[game.kicker],NAVY,false)
    g.restore()
  }
  function where(now){
    if(!game||!game.kick)return {x:0,y:P.BALL,z:P.SPOT,roll:0}
    const ms=now-times.fly,T=P.flight(game.kick.power),e=ms-T,t=Math.max(0,e)/1000,k=game.kick
    if(e<=0)return {...P.ball(k,Math.max(0,ms)),roll:Math.max(0,ms)/60}
    fate=game.fate
    hit={x:k.x,y:k.y,ms:e}
    const fall=(v)=>{const y=k.y+v*t-4.9*t*t;return y>P.BALL?y:P.BALL}
    const roll=T/60+t*5
    if(fate==='goal')return {x:k.x*(1-.03*Math.min(1,t*4)),y:fall(0),z:-Math.min(1.35,t*13),roll}
    if(fate==='wide')return {x:k.x*(1+t*.9),y:k.y>P.BAR?k.y+t*2:fall(1),z:-t*13,roll}
    const side=Math.sign(k.x)||1,back=fate==='post'?1:.55
    return {x:k.x+(fate==='post'?-side*.8:side*1.3)*Math.min(t,1.6),y:fall(1.4),z:Math.min(8,t*7*back),roll}
  }
  function drawBall(b){
    if(b.z>=FAR-1)return
    const k=scale(b.z),[x,y]=at(b.x,b.y,b.z),r=Math.max(2.5,P.BALL*k*(big?1.25:1.1))
    if(b.z>-3)shadow(b.x,b.z,.13)
    g.fillStyle='#fff';g.beginPath();g.arc(x,y,r,0,7);g.fill()
    g.save();g.clip();g.fillStyle='#1a2733'
    for(let i=0;i<6;i++){const a=b.roll*.5+i*1.257,c=i<5?.82:0;g.beginPath();g.arc(x+Math.cos(a)*r*c,y+Math.sin(a)*r*c,r*.27,0,7);g.fill()}
    g.restore();g.strokeStyle='#0003';g.lineWidth=1;g.beginPath();g.arc(x,y,r,0,7);g.stroke()
  }
  function draw(now=performance.now()){
    if(!W||canvas.clientWidth!==W||canvas.clientHeight!==H)size()
    if(!W)return
    hit=fate=null
    const b=where(now)
    stadium()
    net()
    if(b.z<0)drawBall(b)
    frame();keeper(now)
    if(b.z>=0){
      if(b.z<P.SPOT&&!fate){
        balls.push(at(b.x,b.y,b.z));if(balls.length>9)balls.shift()
        balls.forEach((p,i)=>{g.fillStyle=`rgba(255,255,255,${i*.03})`;g.beginPath();g.arc(...p,Math.max(2,P.BALL*scale(b.z)*i/9),0,7);g.fill()})
      }else balls=[]
      drawBall(b)
    }
    if(big)kicker(now)
    // A player's own secret choice, only on their own phone.
    if(mark){
      const [x,y]=at(mark.x,mark.y),r=scale(0)*.32
      g.strokeStyle='#fff';g.lineWidth=3;g.setLineDash([7,6]);g.beginPath();g.arc(x,y,r,0,7);g.stroke();g.setLineDash([])
      g.fillStyle='#ffffff40';g.fill()
    }
    if(trail&&trail.length>1){
      g.lineCap=g.lineJoin='round';g.strokeStyle='#ffffffb0';g.lineWidth=6;poly(...trail.map(p=>[p.x,p.y]));g.stroke()
    }
  }
  // News from the server says how long ago things began, so the clocks need not agree.
  function show(next,colors){
    if(colors)COLORS=colors
    game=next
    if(!game)return
    const now=performance.now()
    // Small differences are only the network. Following them would make the ball stutter.
    const set=(k,v)=>{if(!(Math.abs(times[k]-v)<120))times[k]=v}
    if(!game.kick){times={};return}
    const start=now-game.ago,struck=game.phase==='run'?start+P.RUN:game.phase==='fly'?start:start-P.flight(game.kick.power)
    set('fly',struck);times.run=times.fly-P.RUN
    if(game.dive)times.dive=times.fly+P.flight(game.kick.power)-P.diving(game.dive)
  }
  return {show,draw,view,finger:t=>{trail=t},mark:m=>{mark=m}}
}
