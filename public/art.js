// Vector art stays sharp at controller size and on a large projector.
const Art=(H=>{
  const colors=['#ff7654','#39edff','#cb98ff','#ffdb37','#75a5ff','#83ee6f','#b9e76b','#ffaeb1','#87edff','#babbff','#b1ffbb','#f9b578','#e997ef','#52e2ff','#ff7e79']
  colors.push(...colors)
  const species=H.species
  const gems=['#ff5b83','#43e8ff','#b889ff','#84f782','#ffac49','#ff7ee7','#ffe86a']
  const names=['Diamond','Star','Heart','Triangle','Moon','Cross','Hexagon']
  const inks=['#ff8639','#82c554','#a486ee','#c78b51','#fbefe1','#ffc34b','#f2f4ff','#96b5ce','#273a56','#9889cb','#a1b5b7','#fc963b','#ecaab5','#b16c44','#eaba87']
  const iconPath={
    home:'M3 11 12 3l9 8v9h-6v-6H9v6H3Z',maze:'M3 21V3h18v18H8V8h8v8h-3v-4M3 13h5M21 7h-5',
    swords:'M4 3l4 1 11 12-3 3L4 7zM14 19l5-5m-2 3 4 4M20 3l-4 1-3 4m7-5-1 4-4 4M5 14l5 5m-3-2-4 4m3-6 3-3',
    tv:'M2 4h20v13H2zM12 17v4m-5 0h10',sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
    mute:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',play:'M6 4v16l14-8Z',pause:'M8 5v14m8-14v14',
    gear:'M4 6h9m4 0h3M4 12h3m4 0h9M4 18h9m4 0h3M13 4h4v4h-4zM7 10h4v4H7zM13 16h4v4h-4z',
    plus:'M4 12h16M12 4v16',close:'M5 5l14 14m0-14L5 19',back:'M20 12H4m7-7-7 7 7 7',arrow:'M3 12h17m-7-7 7 7-7 7',
    undo:'M3 10h11a6 6 0 010 12H9M9 4l-6 6 6 6',refresh:'M20 9a9 9 0 10.1 6M20 4v5h-5',dice:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3M8 8h.1M12 12h.1M16 16h.1M16 8h.1M8 16h.1',
    users:'M14 21v-2a6 5 0 00-12 0v2M12 7a4 4 0 11-8 0 4 4 0 118 0m4-4a4 4 0 010 8m1 3q5 1 5 7',
    bot:'M5 7h14q2 0 2 3v7q0 3-3 3H6q-3 0-3-3v-7q0-3 2-3M12 7V3m-2 0h4m-6 9v2m8-2v2M1 12v3m22-3v3',
    help:'M22 12a10 10 0 11-20 0 10 10 0 1120 0M9 9a3 3 0 016 0c0 3-3 2-3 5m0 3h.1',
    expand:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',tick:'M4 12l5 5L20 6',
    edit:'M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4',clock:'M21 12a9 9 0 11-18 0 9 9 0 1118 0M12 7v5l4 2',
    copy:'M8 8h13v13H8zM3 16V3h13',link:'M9 15l6-6m-2-3 2-2a4 4 0 016 6l-3 3m-7 5-2 2a4 4 0 01-6-6l3-3',
    flag:'M5 21V3q4-3 8 0t8 0v10q-4 3-8 0t-8 0',skip:'M4 5v14l11-7zM19 5v14',
    save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',wifi:'M2 8q10-9 20 0M5 12q7-6 14 0m-11 4q4-4 8 0m-4 4h.1'
  }
  const icon=(name,size=19)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="'+(name==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+iconPath[name]+'"/></svg>'
  const frame=(body,s=36)=>'<svg aria-hidden="true" width="'+s+'" height="'+s+'" viewBox="-32 -32 64 64" overflow="visible">'+body+'</svg>'
  // A cream-feathered hen with a three-lobed comb, a tilted beak and freckles.
  const hen='<g data-animal="hen" stroke="#1b2038" stroke-linejoin="round" stroke-width="2.4">'+
    '<path d="M-19-3Q-24 6-24 11L-18 10Q-16 20-6 21L0 25L6 21Q18 20 19 10L24 11Q23 3 19-4Q16-18 0-19Q-16-18-19-3" fill="#fff7d9"/>'+
    '<path d="M-10-14C-22-21-9-31-5-21C-5-35 9-33 6-21C16-29 21-16 9-13Q0-17-10-14Z" fill="#ff4658"/>'+
    '<path d="M-1 7C-14 17 2 24 2 14C11 21 12 9 2 7Z" fill="#f3414e" stroke-width="1.7"/>'+
    '<path d="M-8 6Q-1-2 2 1L10 6 1 12Z" fill="#ffa52a" stroke-width="2"/>'+
    '<path d="M-6 6H8" stroke="#a95725" stroke-width="1.4"/>'+
    '<g stroke="none"><ellipse cx="-10" cy="-1" rx="3.3" ry="4.8" fill="#202539"/><ellipse cx="10" cy="-1" rx="3.3" ry="4.8" fill="#202539"/>'+
    '<circle cx="-9" cy="-2.5" r="1.25" fill="white"/><circle cx="11" cy="-2.5" r="1.25" fill="white"/>'+
    '<ellipse cx="-14" cy="6" rx="4" ry="2.7" fill="#ffab92"/><ellipse cx="14" cy="6" rx="4" ry="2.7" fill="#ffab92"/></g></g>'
  // Characters with their own silhouettes, so each stays recognizable on a small tile.
  const critters=(()=>{
    const dark='#142539'
    const twin=part=>part+'<g transform="scale(-1 1)">'+part+'</g>'
    const shape=(d,fill,w=2.5)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+dark+'" stroke-width="'+w+'"/>'
    const line=(d,color=dark,w=1.8)=>'<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round"/>'
    const oval=(x,y,rx,ry,fill)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'"/>'
    const eyes=(x=9,y=0,white=false)=>[-x,x].map(cx=>(white?oval(cx,y,6,6.6,'#fff'):'')+oval(cx,y,3.3,4.6,dark)+'<circle cx="'+(cx+1)+'" cy="'+(y-1.6)+'" r="1.25" fill="white"/>').join('')
    const blush=(x=15,y=7)=>oval(-x,y,3.6,2.2,'#ff8179" opacity=".6')+oval(x,y,3.6,2.2,'#ff8179" opacity=".6')
    const smile=(y=12)=>line('M-4 '+y+'Q0 '+(y+4)+' 4 '+y)
    const head='M0-17Q18-17 21-3Q24 10 14 18Q7 22 0 22Q-7 22-14 18Q-24 10-21-3Q-18-17 0-17Z'
    const mane=(n,r,R)=>'M'+Array.from({length:n*2},(_,k)=>{const a=Math.PI*k/n,q=k%2?r:R;return (Math.sin(a)*q).toFixed(1)+' '+(1-Math.cos(a)*q).toFixed(1)}).join('L')+'Z'
    const wool=Array.from({length:11},(_,k)=>{const a=2*Math.PI*k/11;return '<circle cx="'+(Math.sin(a)*18).toFixed(1)+'" cy="'+(-1-Math.cos(a)*17).toFixed(1)+'" r="8" fill="#fffaf0" stroke="'+dark+'" stroke-width="2.4"/>'}).join('')
    const all={
      Lion:shape(mane(13,21,28),'#b4541c')+twin('<circle cx="14" cy="-15" r="5.5" fill="#ffc552" stroke="'+dark+'" stroke-width="2.2"/>')+
        shape('M0-15Q16-15 18-1Q19 12 10 17Q5 20 0 20Q-5 20-10 17Q-19 12-18-1Q-16-15 0-15Z','#ffc552')+oval(0,11,9,7,'#fff1cd')+eyes(8,-1)+blush(13,6)+shape('M-4 6H4L0 11Z','#7c3a22',1.2)+line('M0 11V13')+smile(13),
      Elephant:twin(shape('M12-12Q29-22 29-3Q29 13 17 12Z','#8fa9c9')+'<path d="M17-8Q25-12 25-2Q24 7 18 7Z" fill="#f0b3c0"/>')+shape('M0-18Q17-18 18-3Q18 11 7 13H-7Q-18 11-18-3Q-17-18 0-18Z','#a9c1dc')+
        shape('M-5 4Q-6 14-5 20Q-4 27 4 26Q11 25 10 18L5 18Q5 21 3 21Q1 21 2 16Q4 9 5 4Z','#a9c1dc')+line('M-3 11H2M-3 16H1','#7089a8',1.5)+eyes(10,-3)+blush(13,5),
      Pig:twin(shape('M5-14Q10-27 21-23Q24-13 17-6Z','#ff9db3')+'<path d="M11-15Q14-21 18-19Q19-14 16-10Z" fill="#e2708f"/>')+shape(head,'#ffb3c4')+eyes(10,-3)+blush(16,6)+
        '<ellipse cy="8" rx="9.5" ry="7" fill="#ff8fa9" stroke="'+dark+'" stroke-width="2"/>'+oval(-3.4,8,1.8,2.8,'#8c3350')+oval(3.4,8,1.8,2.8,'#8c3350')+line('M-3 18Q0 20 3 18'),
      Monkey:twin('<circle cx="22" cy="0" r="7.5" fill="#8a5330" stroke="'+dark+'" stroke-width="2.4"/><circle cx="22" cy="0" r="4" fill="#f6c99b"/>')+shape(head,'#8a5330')+shape('M-3-20Q-7-27 1-28Q-1-23 5-25Q6-20 3-17Z','#8a5330',2)+
        '<path d="M0-6Q5-13 12-10Q19-6 16 3Q20 9 14 15Q8 19 0 19Q-8 19-14 15Q-20 9-16 3Q-19-6-12-10Q-5-13 0-6Z" fill="#f6c99b"/>'+eyes(8,0)+blush(13,8)+oval(-1.8,8,1.1,1.5,dark)+oval(1.8,8,1.1,1.5,dark)+line('M-7 12Q0 18 7 12'),
      Cow:twin(shape('M9-15Q11-27 20-26Q17-20 17-12Z','#f4e3b5',2.2)+shape('M17-9Q30-15 29-6Q27 2 18 0Z','#4a3b3f',2.2))+shape('M0-18Q16-18 18-5L15 12Q12 22 0 22Q-12 22-15 12L-18-5Q-16-18 0-18Z','#fffdf6')+
        '<path d="M3-17Q17-16 17-4Q16 7 8 5Q0 1 3-17Z" fill="#4a3b3f"/><ellipse cy="14" rx="13" ry="7.5" fill="#ffb3b8" stroke="'+dark+'" stroke-width="2"/>'+eyes(8,-2,true)+oval(-5,13,1.8,2.4,'#8c3f55')+oval(5,13,1.8,2.4,'#8c3f55'),
      Sheep:wool+twin(shape('M12-3Q25-6 26 2Q22 9 13 5Z','#4b4a5e',2))+shape('M0-10Q12-10 13 1Q12 20 0 21Q-12 20-13 1Q-12-10 0-10Z','#5f5e75')+'<path d="M-11-8Q-8-16 0-14Q8-16 11-8Q6-4 0-7Q-6-4-11-8Z" fill="#fffaf0"/>'+
        [-6,6].map(x=>oval(x,3,3.8,4.6,'#fff')+oval(x,3.6,2.2,3,dark)).join('')+line('M-3 12L0 14L3 12M0 14V16','#f5b9c2',1.7),
      Unicorn:shape('M-15-13Q-29-6-25 13Q-19 18-15 9Z','#ff7fc4',2.2)+shape('M15-13Q29-6 25 13Q19 18 15 9Z','#7f9bff',2.2)+twin(shape('M7-14L16-25Q20-15 16-7Z','#fbf5ff',2.2))+shape('M0-17Q17-16 17-2L13 13Q9 22 0 22Q-9 22-13 13L-17-2Q-17-16 0-17Z','#fbf5ff')+
        shape('M-5-13L0-31L5-13Z','#ffd34d',2.2)+line('M-3-18L3-20M-2-23L2-25','#c98a12',1.5)+'<path d="M-12-14Q-3-20 3-13Q-5-13-9-6Q-13-8-12-14Z" fill="#b07bff"/>'+eyes(9,0)+blush(12,7)+oval(-3,15,1.3,1.7,'#a98bb8')+oval(3,15,1.3,1.7,'#a98bb8'),
      Deer:line('M-9-14Q-13-21-18-24M-12-20L-8-28M9-14Q13-21 18-24M12-20L8-28',dark,6)+line('M-9-14Q-13-21-18-24M-12-20L-8-28M9-14Q13-21 18-24M12-20L8-28','#e2b277',3)+twin(shape('M14-9Q29-15 28-5Q24 2 16 0Z','#bd7440',2.2))+
        shape('M0-17Q16-16 17-3Q15 9 10 16Q6 22 0 22Q-6 22-10 16Q-15 9-17-3Q-16-16 0-17Z','#cf8650')+'<path d="M0 3Q9 5 9 14Q6 21 0 21Q-6 21-9 14Q-9 5 0 3Z" fill="#fff1cd"/>'+oval(-5,-11,1.8,1.5,'#fff1cd')+oval(0,-13,1.8,1.5,'#fff1cd')+oval(5,-11,1.8,1.5,'#fff1cd')+eyes(9,-1)+oval(0,10,4,3,'#d5313f')+smile(15),
      Hedgehog:shape(mane(12,20,28.5),'#6d5244')+shape('M0-9Q8-16 15-6Q20 4 12 14Q6 21 0 21Q-6 21-12 14Q-20 4-15-6Q-8-16 0-9Z','#f8d9ae')+eyes(7,1)+blush(11,8)+oval(0,9,3.6,3,dark)+smile(14),
      Duck:shape('M-4-16Q-9-26-1-28Q-1-23 5-26Q7-20 4-16Z','#ffd93b',2.2)+shape(head,'#ffd93b')+eyes(9,-4)+blush(17,4)+shape('M-13 6Q-6 0 0 3Q6 0 13 6Q15 11 7 13Q0 16-7 13Q-15 11-13 6Z','#ff8a1f',2)+line('M-11 8Q0 12 11 8','#9c4708',1.6),
      Octopus:shape('M0-24Q20-24 20-4Q20 4 17 8Q27 10 26 18Q22 23 18 18Q17 15 13 15Q14 24 8 26Q3 25 5 17H-5Q-3 25-8 26Q-14 24-13 15Q-17 15-18 18Q-22 23-26 18Q-27 10-17 8Q-20 4-20-4Q-20-24 0-24Z','#c65bd6')+
        oval(-10,-15,3,2.2,'#e6a0ee')+oval(-4,-19,2,1.5,'#e6a0ee')+eyes(8,-3,true)+blush(14,5)+'<ellipse cy="7" rx="3" ry="3.4" fill="#5c1c69"/>',
      Dragon:shape('M-5-15L0-28L5-15Z','#ffb02e',2)+twin(shape('M8-14Q13-27 22-27Q18-20 18-10Z','#fff1cd',2.2)+shape('M18-5L30-9L26 0L30 7L18 7Z','#ffb02e',2))+shape('M0-18Q18-17 20-4Q20 4 15 7Q18 21 0 22Q-18 21-15 7Q-20 4-20-4Q-18-17 0-18Z','#2fae72')+
        '<path d="M0 5Q13 5 13 14Q10 20 0 20Q-10 20-13 14Q-13 5 0 5Z" fill="#9fe6a6"/>'+eyes(9,-3,true)+oval(-4,9,1.5,2,'#17583b')+oval(4,9,1.5,2,'#17583b')+line('M-8 14Q0 19 8 14','#17583b')+'<path d="M-6 15.3L-4 19L-2 16.5M6 15.3L4 19L2 16.5" fill="#fff"/>',
      Bee:twin('<ellipse cx="22" cy="-9" rx="8" ry="11" transform="rotate(35 22 -9)" fill="#d9f6ff" stroke="'+dark+'" stroke-width="2.2"/>')+line('M-5-16Q-6-25-12-26M5-16Q6-25 12-26',dark,2.6)+'<circle cx="-12" cy="-26" r="3" fill="'+dark+'"/><circle cx="12" cy="-26" r="3" fill="'+dark+'"/>'+
        shape('M0-18Q19-18 20 2Q19 22 0 24Q-19 22-20 2Q-19-18 0-18Z','#ffcb2e')+'<path d="M-14-13Q0-7 14-13L11-16Q0-19-11-16ZM-18 11Q0 18 18 11L15 16.5Q0 23-15 16.5Z" fill="#33262b"/>'+eyes(8,-1)+blush(14,5)+smile(6),
      Shark:shape('M-3-15Q0-29 14-29Q8-22 10-13Z','#6f93b5',2.3)+twin(shape('M17 2L30 12L17 14Z','#6f93b5',2.2))+shape('M0-19Q18-17 21 0Q21 14 11 20Q6 23 0 23Q-6 23-11 20Q-21 14-21 0Q-18-17 0-19Z','#7fa6ca')+
        '<path d="M-18 5Q0-3 18 5Q17 15 10 18.500Q5 21 0 21Q-5 21-10 18.500Q-17 15-18 5Z" fill="#f2f8fc"/>'+eyes(11,-4)+shape('M-13 7Q0 4 13 7Q10 17 0 17Q-10 17-13 7Z','#8c2438',1.8)+'<path d="M-11 7L-8 11.500L-5 6.200L-2 11L0 5.800L2 11L5 6.200L8 11.500L11 7Q0 4-11 7Z" fill="#fff"/>'
    }
    return Object.fromEntries(Object.entries(all).map(([name,art])=>[name,'<g data-animal="'+name.toLowerCase()+'" stroke-linejoin="round">'+art+'</g>']))
  })()
  function face(i){
    if(critters[species[i]])return critters[species[i]]
    if(species[i]==='Hen')return hen
    const dark='#142539',light='#fff1cd',fur=inks[i],eyes=i===8?'#061b27':dark
    const type=['point','frog','owl','round','long','point','round','point','none','point','round','round','round','round','point'][i]
    const ears={point:'M6-13L22-26Q27-24 23 3Z',round:'M9-12a10 10 0 112 9Z',long:'M4-10C0-38 20-40 16-11Z',frog:'M3-10a10 10 0 1120 0v8H6Z',owl:'M2-13 22-25 20 0Z'}
    const half=part=>part+'<g transform="scale(-1 1)">'+part+'</g>'
    const patch=[6,7,8,2].includes(i), round=type==='round'
    return '<g stroke-linejoin="round">'+half((ears[type]?'<path d="'+ears[type]+'" fill="'+(i===6?dark:fur)+'" stroke="'+dark+'" stroke-width="2.6"/>':'')+
      (type==='point'?'<path d="M12-12 21-20 20-7Z" fill="#723f52"/>':round?'<circle cx="18" cy="-13" r="5" fill="#8c525e"/>':type==='long'?'<path d="M10-12Q7-30 12-26L13-12Z" fill="#f3a5a4"/>':''))+
      '<path d="M0-17Q19-18 22-4L25 7Q18 20 0 22Q-18 20-25 7L-22-4Q-19-18 0-17Z" fill="'+fur+'" stroke="'+dark+'" stroke-width="2.7"/>'+
      '<path d="M-23 6Q-9 5 0 13Q9 5 23 6Q11 20 0 20Q-11 20-23 6" fill="'+(i===1?'#def6a2':light)+'"/>'+
      half((patch?'<ellipse cx="10" cy="0" rx="9" ry="10" fill="'+(i===6||i===7?dark:light)+'"/>':'')+
      (i===11||i===14?'<path d="M4-15l3 8 3-7M21-5l-6 3 7 1M22 3l-7 3 7 1" fill="#75422e"/>':'')+
      '<ellipse cx="10" cy="1" rx="'+(i===2?5:3.3)+'" ry="'+(i===2?6:4.7)+'" fill="'+(i===6||i===7?'#050d18':eyes)+'"/><circle cx="11" cy="-.5" r="1.25" fill="white"/><ellipse cx="15" cy="7" rx="3.5" ry="2" fill="#ff8179" opacity=".62"/>')+
      (i===2||i===8?'<path d="M-5 5 0 2 5 5 0 12Z" fill="#ffac27" stroke="#542f21" stroke-width="1.4"/>':i===1?'<path d="M-6 7Q0 14 6 7" fill="none" stroke="'+dark+'" stroke-width="2"/>':'<ellipse cy="10" rx="9" ry="7" fill="'+light+'"/><path d="M-4 7Q0 4 4 7Q0 14-4 7" fill="'+dark+'"/><path d="M-4 12Q0 15 4 12" fill="none" stroke="'+dark+'" stroke-width="1.7"/>')+'</g>'
  }
  const portrait=photo=>'<image href="'+photo+'" x="-27" y="-27" width="54" height="54" style="clip-path:circle(26px at center);transform-box:fill-box" preserveAspectRatio="xMidYMid slice"/>'
  const avatar=(i,t,s=40,photo)=>frame('<circle r="30" fill="'+colors[t%colors.length]+'" stroke="#061923" stroke-width="2"/><circle r="22" fill="#0b2936" opacity=".33"/>'+(photo?portrait(photo):face(i)),s)
  const cuts=[
    ['M0-25 20-3 0 25-20-3Z','M-20-3H20L0 25 8-3 0-25-8-3 0 25Z','M-17-5 0-22-6-5Z'],
    ['M0-26 7-9 25-8 11 4 15 23 0 13-15 23-11 4-25-8-7-9Z','M0 0 25-8 11 4 15 23 0 13-15 23ZM0 0 0-26 7-9Z','M-23-8-7-9 0-24 0 0Z'],
    ['M0 24C-6 16-26 4-24-9Q-19-30 0-15Q19-30 24-9C26 4 6 16 0 24Z','M0 24Q6 16 21 1Q9 9 0 9T-22-1Q-7 17 0 24Z','M-19-5Q-16-19-5-13Q-14-12-19-5Z'],
    ['M0-25 24 19H-24Z','M0-25 24 19 0 8-24 19Z','M0-20 0-6-15 10Z'],
    ['M11-22A24 24 0 1 0 23 11A21 21 0 0 1 11-22Z','M-22 4Q-4 23 22 11Q-2 38-22 4Z','M-18 1Q-17-17 3-20Q-11-15-18 1Z'],
    ['M-9-24H9V-9H24V9H9V24H-9V9H-24V-9H-9Z','M-24 0H24V9H9V24H-9V9H-24Z','M-7-21H6L-7-9Z'],
    ['M0-25 22-13 22 13 0 25-22 13-22-13Z','M0 0 22-13 22 13 0 25Z','M-18-11 0-21 0-7Z']
  ]
  function jewel(i){
    const [shape,shadow,light]=cuts[i]
    return '<g data-shape="'+names[i]+'" stroke-linejoin="round"><path d="'+shape+'" fill="'+gems[i]+'" stroke="#071225" stroke-width="6"/><path d="'+shadow+'" fill="#320055" opacity=".35"/><path d="'+light+'" fill="white" opacity=".76"/><path d="'+shape+'" fill="none" stroke="#fffde8" stroke-width="2"/></g>'
  }
  // Same order as H.gates. Keep these away from the six team colors above.
  const gateColors=['#ffffff','#ff3fa8','#e3122f','#9a9a94','#a3602c','#05080c']
  const magyar=()=>typeof document!=='undefined'&&document.documentElement?.lang==='hu'
  const tileShape='0,-33 28.58,-16.5 28.58,16.5 0,33 -28.58,16.5 -28.58,-16.5'
  // A portal colors its whole tile, so a player standing on it never hides it. The edge
  // is left out along walls: the color then runs straight up to the wall.
  function portal(n,walled=[]){
    const label=H.gates[n-1],k=(n-1)%gateColors.length,color=gateColors[k],dashed=n>gateColors.length
    // Black needs a light edge to show on the dark board.
    const black=k===5,edge=black?'#d5e4ea':'#04121b'
    // Side i runs clockwise from corner i. Neighboring open sides share one line, whose
    // ends reach a little further so they finish under the wall.
    const corners=tileShape.split(' '),clear=corners.map((_,i)=>!walled.includes((i+5)%6)),first=clear.indexOf(false)+1,tuck=3.5
    const beyond=(from,to)=>{const [a,b]=[from,to].map(c=>c.split(',').map(Number));return b.map((v,k)=>+(v+(v-a[k])*tuck/33).toFixed(2)).join()}
    let path=first?'':'M'+corners.join('L')+'Z'
    if(first)for(let j=0;j<6;j++){
      const i=(first+j)%6,a=corners[i],b=corners[(i+1)%6]
      if(clear[i])path+=(clear[(i+5)%6]?'':'M'+beyond(b,a))+'L'+(clear[(i+1)%6]?b:beyond(a,b))
    }
    const outline=(color,width,extra='')=>path&&'<path d="'+path+'" transform="scale(.86)" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-linejoin="round"'+extra+'/>'
    return '<g data-gate="'+label+'"><title>'+(magyar()?H.gatesHU[n-1]+' kapu':label+' portal')+'</title>'+
      '<polygon points="'+tileShape+'" transform="scale(.86)" fill="'+color+'" fill-opacity="'+(black?.9:.82)+'"/>'+
      // The second set repeats the colors, so only the dashes tell it apart.
      outline(edge,12)+outline(color,7.5,dashed?' stroke-dasharray="19 14" stroke-dashoffset="'+(first?9.5-tuck:9.5)+'"':'')+'</g>'
  }
  // A soft light under the treasure, also while a player carries it. It fades out
  // inside the tile, so the floor, a portal and the neighbors stay visible.
  const gold='<g data-gold=""><radialGradient id="treasureGlow"><stop stop-color="#fff0a0" stop-opacity=".85"/><stop offset=".55" stop-color="#ffd34d" stop-opacity=".5"/><stop offset="1" stop-color="#ffc233" stop-opacity="0"/></radialGradient>'+
    '<circle class="shine" r="33" fill="url(#treasureGlow)"/></g>'
  const bow='<g stroke-linejoin="round" stroke-linecap="round"><path d="M-20-16Q14-14 17 21Z" fill="none" stroke="#fff1bc" stroke-width="2"/><path d="M-20-16Q15-16 17 21" fill="none" stroke="#3b241b" stroke-width="10"/><path d="M-20-16Q15-16 17 21" fill="none" stroke="#ffac40" stroke-width="6"/><path d="M-20-17Q15-17 18 21" fill="none" stroke="#ffe18b" stroke-width="2.6"/><path d="M-18 19 18-17" stroke="#fff1c8" stroke-width="3"/><path d="M8-18 22-21 19-7ZM-18 10l-6 7v7h7l7-7-7 1Z" fill="#ffd46a" stroke="#58332a" stroke-width="1.5"/></g>'
  // Elijah's chariot of fire: a red car with a gold wheel and flames behind it.
  const wheel=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#5a1420" stroke="#2b0d14" stroke-width="7"/><path d="M'+(x-r)+' '+y+'h'+2*r+'M'+x+' '+(y-r)+'v'+2*r+'" stroke="#ffd75a" stroke-width="2.2"/><circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" stroke="#ffd75a" stroke-width="3.6"/><circle cx="'+x+'" cy="'+y+'" r="2.4" fill="#fff3b0"/>'
  const chariot='<g transform="translate(1.5 1.5) scale(.77)" stroke-linejoin="round" stroke-linecap="round"><path d="M2 14Q-20 20-31 9-26 9-25 5-34-1-30-13-26-6-21-7-24-18-14-27-14-16-7-12-6-20 0-24 2-10 8-4Z" fill="#ff7a1f" stroke="#2b0d14" stroke-width="2.6"/><path d="M0 11Q-16 14-22 5-18 5-17 1-22-5-18-10-12-3-7-3-7-9-4-12 0-4 4 0Z" fill="#ffe25a"/>'+
    '<path d="M12 8 30 3" stroke="#2b0d14" stroke-width="7"/><path d="M12 8 30 3" stroke="#ffd75a" stroke-width="3"/><path d="M-12 10V-3Q6-2 9-21 18-24 23-19 17-8 20 10Z" fill="#c8202f" stroke="#2b0d14" stroke-width="2.8"/><path d="M-11-2Q8-2 10-20 17-22 22-18" fill="none" stroke="#ffd75a" stroke-width="3.4"/>'+wheel(3,13,9)+'</g>'
  // The rider sits in the car: its low front covers only the bottom of the picture.
  const riding='<g data-rider="" stroke-linejoin="round" stroke-linecap="round"><path d="M-12 24Q-27 28-34 18-29 18-28 14-35 8-31-2-27 5-22 5-21 11-14 13Z" fill="#ff7a1f" stroke="#2b0d14" stroke-width="2"/><path d="M-14 21Q-24 23-28 17-24 16-25 10-20 14-14 15Z" fill="#ffe25a"/>'+
    '<path d="M-19 9Q0 17 21 7L18 23H-16Z" fill="#c8202f" stroke="#2b0d14" stroke-width="2.4"/><path d="M-18 10Q0 18 20 8" fill="none" stroke="#ffd75a" stroke-width="2.8"/>'+wheel(-8,23,5.5)+wheel(10,23,5.5)+'</g>'
  const chest='<g stroke="#642e18" stroke-width="3"><rect x="-24" y="-17" rx="8" width="48" height="37" fill="#b14e23"/><path d="M-24-2v-7q0-11 11-11h26q11 0 11 11v7Z" fill="#fc9429"/><path d="M-23-6h46v7h-46zM-19-18h6v36h-6zM13-18h6v36h-6z" fill="#ffd856" stroke-width="1.6"/><path d="M-6-6h12V7H-6Z" fill="#fff492"/><circle r="2"/></g>'
  const flag='<path d="M-12 19v-40" stroke="#fff3cd" stroke-width="5" stroke-linecap="round"/><path d="M-10-20H19L11-9 19 1H-10Z" fill="currentColor" stroke="#152336" stroke-width="2"/>'
  function item(t){
    if(typeof t==='number')return jewel(t)
    if(t==='bow')return bow
    if(t==='chariot')return chariot
    if(t==='chest')return chest
    if(t==='base')return flag
    return '<g stroke="#9dbaff" stroke-linejoin="round" fill="none" stroke-width="6"><path d="M-18 8-8-2-18-12M-6 8 4-2-6-12M6 8 16-2 6-12"/></g>'+
      (t==='dash'?'':'<text y="23" text-anchor="middle" fill="#d8e6ff" font-family="Arial" font-weight="900" font-size="18">'+t+'</text>')
  }
  const logo='<svg width="50" height="52" viewBox="-34 -34 68 68"><path fill="#f7ac39" d="M-32-14H-19L-5 18-28-3-17 1ZM32-14H19L5 18 28-3 17 1Z"/><path d="M0-30 20-14 15 11 0 28-15 11-20-14Z" fill="#0a3142" stroke="#ffda75" stroke-width="3"/><path d="M0-21 12-10 0 17-12-10Z" fill="#36e3d1"/><path d="M0-21V-5L-12-10Z" fill="#d2fff9"/><path d="M0 17V-5L12-10Z" fill="#0b9ba0"/><path d="M-4 24 0 20 4 24 0 29Z" fill="#ffda75"/></svg>'
  function forest(){
    const rand=H.rng(2813)
    let s='<svg viewBox="0 0 1600 960" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><defs>'+
      '<linearGradient id="night" x2="0" y2="1"><stop stop-color="#081328"/><stop offset=".34" stop-color="#174064"/><stop offset=".58" stop-color="#478692"/><stop offset="1" stop-color="#0b1c2a"/></linearGradient>'+
      '<radialGradient id="aura"><stop stop-color="#81efe2" stop-opacity=".33"/><stop offset="1" stop-color="#4fa5b7" stop-opacity="0"/></radialGradient>'+
      '<radialGradient id="fire"><stop stop-color="#ffe995"/><stop offset=".18" stop-color="#ffd557" stop-opacity=".4"/><stop offset="1" stop-color="#ffc336" stop-opacity="0"/></radialGradient></defs>'+
      '<path d="M0 0H1600V960H0Z" fill="url(#night)"/><circle cx="291" cy="271" r="330" fill="url(#aura)"/>'
    for(let i=0;i<320;i++){
      const x=rand()*1600,y=rand()*520,r=.45+rand()*1.45
      s+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#d4ffff" opacity="'+(.15+rand()*.65)+'"/>'
      if(i%20===1)s+='<path d="M'+x+' '+y+'m-6 0 5-1 1-6 1 6 5 1-5 1-1 6-1-6Z" fill="#fff6ca"/>'
    }
    s+='<path d="M225 172a49 49 0 1052 74A53 53 0 01225 172" fill="#ffedb9"/>'+
      '<path d="M0 434 86 377 112 393 256 293 317 356 348 337 494 449 643 316 836 498 1084 254 1228 436 1390 302 1432 338 1600 230V960H0" fill="#255475"/>'+
      '<path d="M182 345 256 293 317 356 279 339 266 345 252 317 223 341 218 333ZM997 340 1084 254 1155 344 1100 309 1094 319 1079 287" fill="#8fbfc7" opacity=".5"/>'
    for(let l=0;l<5;l++){
      let color=['#1b4963','#103751','#092b40','#081f30','#061725'][l]
      let ground='M-10 990',trees=''
      const terrain=x=>475+99*l+67*Math.sin(x/135-l*.76)+38*Math.sin(x/63+3*l)+65*Math.sin(x/452)
      for(let x=-30;x<1660;x+=10)ground+='L'+x+' '+terrain(x)
      for(let x=-15;x<1670;x+=6+l*4+rand()*12){
        const y=terrain(x)+9,h=16+rand()*(40+l*l*8)
        trees+='<path transform="translate('+x+' '+y+') scale('+h/100+')" d="M0-100-12-69-6-71-18-47-10-51-23-25-13-29-28 1H28L13-29 23-25 10-51 18-47 6-71 12-69Z"/>'
      }
      s+='<g fill="'+color+'"><path d="'+ground+'V990Z"/>'+trees+'</g>'
    }
    for(let i=0;i<78;i++){
      const x=rand()*1600,y=570+rand()*410,r=4+rand()*13
      s+='<g opacity="'+(.25+rand()*.7)+'"><circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="url(#fire)"/><circle cx="'+x+'" cy="'+y+'" r="'+r/7+'" fill="#ffd670"/></g>'
    }
    return s+'</svg>'
  }
  const letters='ABCDEF'
  const code=t=>t<26?String.fromCharCode(65+t):'A'+String.fromCharCode(65+t-26)
  const ink='#060f1b',open='#65ffbb',bar='#ffcb42'
  // Wall edges use a single centered stroke. Drawing every casing together keeps
  // junctions continuous. The black slash stays recognizable in grayscale.
  const wallFace='<path d="M-17 0H17" stroke="'+bar+'" stroke-width="9" stroke-linecap="round"/>'+
    '<path d="M-16-3H16" stroke="#fffba7" stroke-width="2.5" stroke-linecap="round"/>'+
    '<path d="M-4 4.5 0-4.5H5L1 4.5Z" fill="#57340c"/>'
  const wallGlyph='<path d="M-17 0H17" stroke="'+ink+'" stroke-width="14" stroke-linecap="round"/>'+wallFace
  const arrow='<path d="M-10-3.5H-2V-9L10 0-2 9V3.5H-10Z" fill="'+open+'" stroke="'+ink+'" stroke-width="2.4" stroke-linejoin="round"/>'
  const both='<path d="M-1-6-9 0-1 6ZM1-6 9 0 1 6Z" fill="'+open+'" stroke="'+ink+'" stroke-width="2.5" stroke-linejoin="round"/>'
  const swords='<circle r="10" fill="#cf3342" stroke="'+ink+'" stroke-width="2.6"/><path d="M-5-5 5 5M5-5-5 5M1 5 5 1M-1 5-5 1" stroke="white" stroke-width="2.3" stroke-linecap="round"/>'
  function cue(type,size=28){
    const symbol=type==='wall'?wallGlyph:type==='duel'?swords:arrow
    const box=type==='wall'?'-25 -14 50 28':'-12 -12 24 24'
    return '<svg aria-hidden="true" width="'+(type==='wall'?size*1.52:size)+'" height="'+size+'" viewBox="'+box+'">'+symbol+'</svg>'
  }
  // The spectator has no private action list. Only show adjacent exits inferred
  // from public geometry. Personal destinations always come from the engine.
  function exits(s,focusId=null){
    if(s.phase!=='play'||s.paused||s.tactics)return []
    const walls=new Set(s.map.walls),found=new Map()
    const ready=s.p.filter(p=>p.team===s.active&&!p.done&&!(s.duels||[]).some(d=>[d.a,d.b].includes(p.id))&&(focusId==null||p.id===focusId))
    for(const from of new Set(ready.map(p=>p.at))){
      for(let d=0;d<6;d++){
        const to=H.next(from,d),edge=H.edge(from,to)
        if(H.dist(to)>s.cfg.radius||walls.has(edge))continue
        const via=s.map.portals.find(pair=>pair.includes(to))
        const hostile=!s.map.camps.some(c=>c.includes(to))&&s.p.some(p=>(p.at===to||via?.includes(p.at))&&p.team!==s.active&&
          ready.some(a=>a.at===from&&H.canFight(s.available??H.contests,a,p,s.categoryTypes)))
        const kind=found.has(edge)?'both':hostile?'duel':'walk'
        found.set(edge,{from,to,edge,d,kind})
      }
    }
    return [...found.values()]
  }
  function board(s,{edit=null,possible=[],previous={},focus=null,selected=null,viewer=null,inspect=null,aim=false,lane=false,closeUp=false}={}){
    const R=s.cfg.radius, scale=34, w=scale*(Math.sqrt(3)*R+1.6),h=scale*(1.5*R+1.65)
    const cells=H.cells(R),walls=new Set(edit||s.map.walls),rand=H.rng(1101)
    const point=id=>H.point(id).map(v=>+(v*scale).toFixed(2))
    let floor='',edges='',bars='',loot='',tokens='',touch='',hints='',specials='',glow=''
    const polygon=tileShape
    const palettes=['#194656','#1b4959','#194354','#194452','#1c495a','#1d4a57']
    const personal=s.p.find(p=>p.id===viewer)
    const focusId=inspect??(personal?.team===s.active?viewer:null)
    const showing=s.phase==='play'&&!s.paused&&!s.tactics&&!edit
    for(const a of cells){
      const [x,y]=point(a),tr='translate('+x+' '+y+')',base=s.map.bases.indexOf(a),camp=s.map.camps.findIndex(c=>c.includes(a)),gem=s.map.sites.indexOf(a)
      const group=s.p.filter(p=>p.at===a),pick=possible.filter(m=>m.to===a)
      const highlight=pick.length?(pick.some(m=>m.target)?'#ff767e':open):null
      const color=highlight||(camp>=0?colors[camp]:null)
      const gate=(s.map.portals||[]).findIndex(pair=>pair.includes(a))+1
      const golden=s.chest===a||group.some(p=>p.id===s.carrier)
      const isTarget=selected===a
      // Portals keep the tile edge; other marks move inside it.
      const mark=color?'<polygon points="'+polygon+'" fill="'+color+'" fill-opacity="'+(isTarget?.68:highlight?.37:.25)+'" transform="scale('+(gate?.62:.84)+')" stroke="'+color+'" stroke-width="'+(gate?5:3.5)+'"/>':''
      floor+='<g transform="'+tr+'"><polygon points="'+polygon+'" fill="#071f2b" stroke="#041729" stroke-width="2.4" transform="translate(0 10)"/>'+
        '<polygon points="'+polygon+'" stroke="#123543" fill="'+palettes[Math.floor(rand()*6)]+'" stroke-width="1.5"/>'+
        '<path d="M-27 14v-29L0-31 27-15" fill="none" stroke="#79c5cc" stroke-opacity=".16" stroke-width="1.5"/>'
      if(rand()>.59)floor+='<path d="M-10 5q0-5-4-7m4 7 3-10m-3 10 5-4M7 11l2-1" stroke="#78b8af" opacity=".18" stroke-linecap="round" stroke-width="2.6"/>'
      if(!gate)floor+=mark
      const ready=showing&&group.some(p=>p.team===s.active&&!p.done&&(focusId==null||focusId===p.id))
      const here=group.some(p=>p.id===(inspect??viewer))
      if((ready||here)&&!gate)floor+='<polygon points="'+polygon+'" fill="#fffddd" fill-opacity=".29" stroke="#fff" stroke-width="3" transform="scale(.87)"/>'
      floor+='</g>'
      // Drawn after every floor tile, so no neighbor covers the edge.
      if(gate)specials+='<g transform="'+tr+'">'+portal(gate,H.dirs.map((_,d)=>d).filter(d=>walls.has(H.edge(a,H.next(a,d)))))+mark+'</g>'
      if(golden)glow+='<g transform="'+tr+'">'+gold+'</g>'
      const objects=[]
      if(gem>=0)objects.push({kind:'gem',draw:jewel(gem),name:names[gem],claimed:s.bags[focus]?.includes(gem)})
      if(base>=0)objects.push({kind:'base',draw:item('base'),name:magyar()?H.teamsHU[base]||'Rajthely':H.teams[base]||'Base'})
      if(s.chest===a)objects.push({kind:'chest',draw:item('chest'),name:magyar()?'Kincs':'Treasure'})
      if(s.map.items[a])objects.push({kind:s.map.items[a],draw:item(s.map.items[a]),name:s.map.items[a]})
      if(s.drops[a]&&!objects.some(o=>o.kind==='bow'))objects.push({kind:'bow',draw:bow,name:magyar()?'Íj':'Bow'})
      if(s.chariotDrops[a]&&!objects.some(o=>o.kind==='chariot'))objects.push({kind:'chariot',draw:chariot,name:magyar()?'Tüzes szekér':'Chariot of fire'})
      // Every object gets a separate slot. Players use the upper part of an
      // occupied tile; its persistent objects remain visible along the bottom.
      function drawObjects(occupied=false){
        const n=objects.length,cols=n>3?2:n,rows=Math.ceil(n/cols)
        return objects.map((o,i)=>{
          const col=i%cols,row=Math.floor(i/cols)
          const scale=occupied?(rows>1?.22:n>2?.29:.36):n===1?(golden?.7:.86):n===2?.43:n===4?.38:.29
          const dx=n===1?0:(col-(cols-1)/2)*(occupied?(cols===2?18:18):cols===2?25:18)
          const dy=occupied?(rows>1?9+row*14:18):rows===1?0:(row-(rows-1)/2)*25
          return '<g data-object="'+o.kind+'" transform="translate('+dx+' '+dy+') scale('+scale+')" opacity="'+(o.claimed?.43:1)+'" style="color:'+(base>=0?colors[base]:'#ffd077')+'">'+o.draw+'</g>'
        }).join('')
      }
      if(!group.length)loot+='<g data-objects="'+a+'" transform="'+tr+'">'+drawObjects()+'</g>'
      const priority=p=>p.id===(inspect??viewer)?4:p.id===s.carrier?3:p.team===s.active&&!p.done?2:1
      group.sort((a,b)=>priority(b)-priority(a))
      // Shared tiles keep one avatar per team, identified by its colored ring.
      const parties=[]
      for(const p of group){
        let party=parties.find(ps=>ps[0].team===p.team)
        if(!party){party=[];parties.push(party)}
        party.push(p)
      }
      const shown=parties.slice(0,4)
      shown.forEach((ps,j)=>{
        const p=ps[0],large=shown.length===1,occupied=objects.length>0,sub=(large?1:shown.length===2?.55:.45)*(occupied?.61:gate||golden?.84:1)
        const ang=2*Math.PI*j/shown.length-(shown.length===3?Math.PI/2:Math.PI/4)
        const px=x+(large?0:Math.cos(ang)*(occupied?12:15)),py=y+(large?0:Math.sin(ang)*(occupied?5:15))-(occupied?(objects.length>3?14:9):0)
        const before=previous[p.id],[ox,oy]=before?point(before):[x,y]
        const team=colors[p.team], carrier=ps.some(x=>x.id===s.carrier)
        const on=showing&&ps.some(x=>x.team===s.active&&!x.done&&(focusId==null||x.id===focusId))
        // Photos sit inside a wide team-colored ring; tiny tokens get a wider one.
        const size=p.photo?(sub<.6?.56:.64):.79
        const moving=before&&before!==a&&!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches)
        const warp=moving&&p.warp?.from===before&&p.warp.exit===a
        const entrance=warp?point(p.warp.entry).join(' '):''
        const motion=warp?
          '<animateTransform attributeName="transform" type="translate" values="'+ox+' '+oy+';'+entrance+';'+entrance+';'+px+' '+py+';'+px+' '+py+'" keyTimes="0;.38;.49;.51;1" dur=".55s"/>'+
          '<animate attributeName="opacity" values="1;1;0;0;1" keyTimes="0;.3;.46;.54;1" dur=".55s"/>':
          moving?'<animateTransform attributeName="transform" type="translate" from="'+ox+' '+oy+'" to="'+px+' '+py+'" dur=".38s" calcMode="spline" keySplines=".2 .8 .3 1"/>':''
        tokens+='<g transform="translate('+px+' '+py+')" data-party="'+p.team+'">'+
          motion+
          '<g transform="scale('+sub+')">'+
          (on||here?'<circle class="pulse" r="23" stroke="white" stroke-width="3.5" fill="none"/>':'')+
          (p.photo?'<circle r="22" fill="'+team+'" stroke="'+ink+'" stroke-width="1.5"/><circle r="'+(26*size+.8)+'" fill="'+ink+'"/>':
            '<circle r="21" fill="'+team+'" stroke="'+ink+'" stroke-width="2.5"/>')+
          '<g transform="scale('+size+')">'+(p.photo?portrait(p.photo):face(p.avatar))+'</g>'+
          (ps.some(x=>x.chariot)?riding:'')+
          (ps.some(x=>x.bow)?'<g transform="translate(-12 -12) scale(.39)">'+bow+'</g>':'')+
          (carrier?'<g transform="translate(11 -12) scale(.5)">'+chest+'</g>':'')+'</g></g>'
      })
      if(group.length&&objects.length)tokens+='<g data-objects="'+a+'" transform="'+tr+'">'+drawObjects(true)+'</g>'
      if(parties.length>4)tokens+='<g transform="'+tr+'"><circle r="10" fill="'+ink+'"/><text y="5" fill="white" font-size="14" text-anchor="middle">+'+(parties.length-4)+'</text></g>'
      if(pick.length&&!edit){
        const move=pick[0],numbered=lane&&move.op==='move'
        let label=''
        if(numbered){
          const accent=move.target?'#ff8b89':'#7affe1'
          hints+='<g data-steps="'+move.i+'" transform="'+tr+'">'+
            '<polygon points="'+polygon+'" transform="scale('+(gate?.64:.89)+')" fill="'+(move.target?'#6e2536':'#063b3b')+'" stroke="'+accent+'" stroke-width="4"/>'+
            '<text x="'+(move.target?-7:0)+'" y="'+(objects.length?(gate?'1':'-5'):'10')+'" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="'+(objects.length?21:30)+'" font-weight="900">'+move.i+'</text>'+
            drawObjects(true)+
            (move.target?'<g transform="translate(13 -13) scale(.65)">'+swords+'</g>':'')+'</g>'
          label=(magyar()?H.namesHU:H.names)[move.d]+' · '+move.i+(magyar()?' lépés':move.i===1?' step':' steps')+
            (gate?' · '+(magyar()?H.gatesHU:H.gates)[gate-1]:'')+(move.target?(magyar()?' · párbaj':' · duel'):'')
        }
        touch+='<polygon data-tile="'+a+'" points="'+polygon+'" fill="transparent" style="cursor:pointer" transform="'+tr+'"'+
          (numbered?' role="button" tabindex="0" aria-label="'+label+'"':'')+'/>'
      }
    }
    for(const e of H.edges(R)){
      const [a,b]=e.split('|'),[x,y]=point(a),[u,v]=point(b)
      const dx=(y-v)/Math.sqrt(12),dy=(u-x)/Math.sqrt(12)
      const path='M'+((x+u)/2-dx)+' '+((y+v)/2-dy)+'l'+dx*2+' '+dy*2
      if(walls.has(e)){
        edges+='<path d="'+path+'" stroke="'+ink+'" stroke-width="14"/>'
        const angle=Math.round(Math.atan2(dy,dx)*180/Math.PI)
        bars+='<g data-barrier="'+e+'" transform="translate('+((x+u)/2)+' '+((y+v)/2)+') rotate('+angle+')">'+wallFace+'</g>'
      }
      if(edit)touch+='<path d="'+path+'" class="edge" data-wall="'+e+'" stroke="transparent" stroke-width="20" />'
    }
    if(showing&&!aim&&!lane){
      for(const {from,to,edge,d,kind} of exits(s,focusId)){
        const [x,y]=point(from),[u,v]=point(to)
        const mark=kind==='duel'?swords:kind==='both'?both:arrow
        hints+='<g data-exit="'+edge+'" data-kind="'+kind+'" transform="translate('+((x+u)/2)+' '+((y+v)/2)+') rotate('+(kind==='duel'?0:d*60)+')">'+mark+'</g>'
      }
    }
    let box=[-w,-h,2*w,2*h+9],style=''
    if(closeUp&&lane&&personal&&possible.length){
      const points=[personal.at,...possible.map(a=>a.to)].map(point)
      const bounds=i=>[Math.min(...points.map(p=>p[i])),Math.max(...points.map(p=>p[i]))]
      const [x0,x1]=bounds(0),[y0,y1]=bounds(1)
      const width=Math.max(280,x1-x0+102),height=Math.max(215,y1-y0+102)
      box=[(x0+x1-width)/2,(y0+y1-height)/2,width,height]
      style=' style="min-width:'+Math.ceil(width*.8)+'px;aspect-ratio:'+width+'/'+height+'"'
    }
    return '<svg class="board" xmlns="http://www.w3.org/2000/svg" aria-label="'+(magyar()?'Hatszögletű labirintus':'Hexagonal maze')+'"'+style+' viewBox="'+box.join(' ')+'">'+floor+specials+glow+loot+tokens+'<g stroke-linecap="round">'+edges+bars+'</g>'+hints+touch+'</svg>'
  }
  return {portal,gateColors,colors,species,gems,names,icon,logo,frame,item,avatar,face,board,forest,code,cue,exits}
})(typeof require==='function'?require('./hex'):Hex)
if(typeof module!=='undefined')module.exports=Art
