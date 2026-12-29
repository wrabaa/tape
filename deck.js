// What you see. The wave and the needles are animation only: they do not listen to the sound.
(()=>{
  const $=id=>document.getElementById(id), stage=$('stage');
  const fit=()=>{ const s=Math.min(innerWidth/1170,innerHeight/2250); stage.style.transform='translate(-50%,-50%) scale('+s+')'; };
  addEventListener('resize',fit); fit();
  ['32','64','125','250','500','1K','2K','4K','8K','16K'].forEach((t,i)=>{ const e=document.createElement('span'); e.textContent=t; e.style.left=(90+i*110)+'px'; $('freq').append(e); });
  // ---- buttons
  const tri=(x,d=1)=>`<path d="M${x-9*d} 27L${x-9*d} 63L${x+9*d} 45Z"/>`;
  const ICON={
    shuffle:'<path fill="none" stroke="currentColor" stroke-width="7" d="M11 61H29L55 29H67M11 29H29L55 61H67"/><path d="M65 17V41L83 29ZM65 49V73L83 61Z"/>',
    rew:tri(27,-1)+tri(63,-1), play:'<path d="M23 23V67L67 45Z"/>', pause:'<path d="M27 23H39V67H27ZM51 23H63V67H51Z"/>', next:tri(27)+tri(63),
    repeat:'<rect x="11" y="24" width="68" height="42" rx="20" fill="none" stroke="currentColor" stroke-width="7"/><text x="45" y="55" font-size="28" font-weight="700" text-anchor="middle">1</text>',
    add:'<path d="M41 21H49V41H69V49H49V69H41V49H21V41H41Z"/>'
  };
  const svg=n=>`<svg viewBox="0 0 90 90" fill="currentColor">${ICON[n]}</svg>`;
  const acts={shuffle:Player.setShuffle,rew:Player.prev,play:Player.toggle,next:Player.next,repeat:Player.setRepeat,add:()=>$('files').click()};
  const keys={};
  Object.keys(acts).forEach((n,i)=>{ const b=document.createElement('button'); b.className='key'; b.style.left=(30+i*186)+'px'; b.innerHTML=`<b>${n.toUpperCase()}</b>`+svg(n); b.onclick=acts[n]; b.onpointerdown=()=>{ clearTimeout(b.t); b.classList.add('lit'); }; b.onpointerup=b.onpointercancel=b.onpointerleave=()=>{ b.t=setTimeout(()=>b.classList.remove('lit'),180); }; $('buttons').append(b); keys[n]=b; });
  // ---- tape path: off the reel, round under the roller, past the heads
  function run(C,pr,roll,R,head,side){
    const t=Math.atan2(roll[1]-C[1],roll[0]-C[0])+Math.acos((pr-R)/Math.hypot(roll[0]-C[0],roll[1]-C[1]))*side;
    const base=Math.atan2(head[1]-roll[1],head[0]-roll[0]), off=Math.acos(R/Math.hypot(head[0]-roll[0],head[1]-roll[1]));
    const a1=Math.sin(base+off)>Math.sin(base-off)?base+off:base-off, sweep=Math.atan2(Math.sin(a1-t),Math.cos(a1-t));
    const pts=[[C[0]+pr*Math.cos(t),C[1]+pr*Math.sin(t)]];
    for(let i=0;i<=24;i++) pts.push([roll[0]+R*Math.cos(t+sweep*i/24),roll[1]+R*Math.sin(t+sweep*i/24)]);
    pts.push(head); return pts;
  }
  let shownP=-1;
  function reels(p){
    if(Math.abs(p-shownP)<.002) return; shownP=p;
    const a=(.93-.60*p)*280, b=(.33+.60*p)*280;
    $('packL').style.width=$('packL').style.height=a*2+'px'; $('packR').style.width=$('packR').style.height=b*2+'px';
    const pts=run([296,370],a,[173,848],62,[465,918],1).concat(run([874,370],b,[994,846],62,[705,918],-1).reverse());
    document.querySelector('#tape path').setAttribute('d','M'+pts.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L'));
  }
  // ---- what changes with the song
  const mmss=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
  let playShown=null;
  function draw(){
    const s=Player.state();
    $('name').textContent=s.song?s.song.name:s.list.length?s.list.length+(s.list.length>1?' songs':' song'):'No songs yet';
    $('cover').style.backgroundImage=s.art?`url("${s.art}")`:''; $('info').classList.toggle('art',!!s.art);
    if(playShown!==s.playing){ playShown=s.playing; keys.play.innerHTML=`<b>${s.playing?'PAUSE':'PLAY'}</b>`+svg(s.playing?'pause':'play'); }
    keys.shuffle.classList.toggle('on',s.shuffle); keys.repeat.classList.toggle('on',s.repeat);
    times(); if(!$('sheet').hidden) rows();
  }
  function times(){ const s=Player.state(); $('time').textContent=s.song?mmss(s.pos)+' / '+mmss(s.dur):s.list.length?'tap PLAY':'tap ADD'; }
  Player.on(draw);
  // ---- movement
  const ctx=$('wave').getContext('2d'), bars=new Array(32).fill(0), aim=new Array(32).fill(0);
  let angL=17, angR=-41, nl=-38, nr=-38, last=0, beat=0, sec=-1;
  function frame(now){
    const dt=Math.min(.05,(now-last)/1000||0); last=now; const s=Player.state();
    const p=s.dur?Math.min(1,s.pos/s.dur):0; reels(p);
    if(s.playing){ angL=(angL+dt*90/(.93-.60*p))%360; angR=(angR+dt*90/(.33+.60*p))%360; }
    $('reelL').style.transform='rotate('+angL+'deg)'; $('reelR').style.transform='rotate('+angR+'deg)';
    if(now-beat>110){ beat=now; const push=Math.random(); for(let i=0;i<32;i++) aim[i]=s.playing?Math.max(1,Math.min(15,4+4*push+3*Math.sin(i*.45+now/900)+Math.random()*6-3)):0; }
    ctx.clearRect(0,0,1110,340);
    let sum=0;
    for(let i=0;i<32;i++){ bars[i]+=(aim[i]-bars[i])*Math.min(1,dt*14); sum+=bars[i];
      for(let k=0;k<15;k++){ ctx.fillStyle=k<Math.round(bars[i])?`rgb(255,${130+k*7},${30+k*4})`:'#1b130c'; ctx.fillRect(32+i*33,275-k*17,24,12); } }
    const level=sum/32/15, to=s.playing?-38+level*95:-38;
    nl+=(to+Math.sin(now/130)*(s.playing?3:0)-nl)*Math.min(1,dt*9); nr+=(to+Math.sin(now/170+2)*(s.playing?4:0)-nr)*Math.min(1,dt*8);
    $('nL').style.transform='rotate('+nl+'deg)'; $('nR').style.transform='rotate('+nr+'deg)';
    $('peak').classList.toggle('on',level>.6);
    if(Math.floor(s.pos)!==sec){ sec=Math.floor(s.pos); times(); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // ---- song list (tap the cover / name)
  function rows(){
    const s=Player.state(), ul=$('songs'); ul.textContent='';
    if(!s.list.length){ const li=document.createElement('li'); li.className='empty'; li.textContent='No songs yet. Tap ADD.'; ul.append(li); }
    s.list.forEach(x=>{ const li=document.createElement('li'); if(s.song&&s.song.id===x.id) li.className='now';
      const a=document.createElement('button'); a.className='song'; a.textContent=x.name; a.onclick=()=>Player.pick(x.id); li.append(a);
      const b=document.createElement('button'); b.className='act';
      if(x.repo){ b.textContent=Player.isSaved(x)?'offline ✓':'repo'; b.disabled=true; }
      else { b.textContent='✕'; b.setAttribute('aria-label','Delete '+x.name); b.onclick=()=>{ if(b.textContent==='✕'){ b.textContent='delete?'; return; } Player.remove(x.id); }; }
      li.append(b); ul.append(li); });
    $('saveall').hidden=!s.list.some(x=>x.repo&&!Player.isSaved(x));
  }
  $('info').onclick=()=>{ $('sheet').hidden=false; rows(); };
  $('close').onclick=()=>$('sheet').hidden=true;
  $('saveall').onclick=()=>Player.saveAll();
  function toast(t){ $('toast').textContent=t; $('toast').hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>$('toast').hidden=true,3000); }
  $('files').onchange=async e=>{ const r=await Player.add([...e.target.files]); e.target.value=''; toast(r.added+' added'+(r.skipped?', '+r.skipped+' skipped':'')); };
  $('output').onclick=()=>{ if(!Player.output()) toast('Choose speaker or Bluetooth in Control Center'); };
  Player.load();
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
