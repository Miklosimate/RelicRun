'use strict'
// Small made-up sounds. A page may only make noise after somebody tapped it.
const Sound=(()=>{
  let a=null
  // shared: an audio context the page already has.
  function on(shared){if(shared){a=shared;return}const A=window.AudioContext||window.webkitAudioContext;if(A&&!a)a=new A();a?.resume()}
  function noise(len,freq,vol,q=1,attack=0){
    if(!a)return
    const n=a.sampleRate*len|0,b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0)
    for(let i=0;i<n;i++){const t=i/n;d[i]=(Math.random()*2-1)*(t<attack?t/attack:(1-(t-attack)/(1-attack))**2)}
    const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain()
    s.buffer=b;f.type='bandpass';f.frequency.value=freq;f.Q.value=q;g.gain.value=vol
    s.connect(f);f.connect(g);g.connect(a.destination);s.start()
  }
  function tone(type,from,to,len,vol,wait=0){
    if(!a)return
    const t=a.currentTime+wait,o=a.createOscillator(),g=a.createGain()
    o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+len)
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+len)
    o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+len)
  }
  return {on,
    whistle(){tone('square',2300,2250,.28,.05);tone('square',2370,2320,.28,.05)},
    kick(){tone('sine',170,45,.16,.8);noise(.06,1800,.4)},
    goal(){noise(.35,3200,.25);noise(2.4,900,.9,.6,.12)},
    save(){tone('sine',120,60,.14,.7);noise(1.4,500,.6,.7,.15)},
    post(){tone('triangle',620,590,.5,.5);tone('triangle',1410,1380,.35,.2);noise(1.3,450,.5,.7,.2)},
    wide(){noise(1.4,400,.5,.7,.25)},late(){noise(1.2,400,.4,.7,.25)}}
})()
