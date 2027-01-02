// Player engine, started from RISEN's code/music.js. Everything it keeps is named "tape-".
const Player=(()=>{
  const MAX=60*1024*1024, EXT=/\.(mp3|m4a|aac|wav|ogg|flac|mp4)$/i;
  const REPO='tape-music', COVERS='tape-covers', API='https://api.github.com/repos/wrabaa/tape/contents/music';
  const audio=new Audio(); audio.preload='auto'; audio.setAttribute('x-webkit-airplay','allow'); document.body.appendChild(audio);
  let phone=[], repo=[], list=[], saved=new Set(), order=[], idx=-1, url=null, seq=0, pre=null;
  const get=k=>{ try{ return localStorage.getItem(k); }catch(e){ return null; } }, put=(k,v)=>{ try{ localStorage.setItem(k,v); }catch(e){} };
  // separate lists, never mixed: "git" is the music/ folder, the others hold songs added from the phone
  let mine=[]; try{ mine=(JSON.parse(get('tape-lists'))||[]).filter(l=>l.id!=='phone'); }catch(e){}
  let at=get('tape-current')||'git'; if(at!=='git'&&at!=='phone'&&!mine.some(l=>l.id===at)) at='git';
  const listOf=x=>mine.some(l=>l.id===x.list)?x.list:'phone';
  const loose=()=>phone.some(x=>listOf(x)==='phone');   // songs added before there were lists: MY MUSIC shows only for them
  let shuffle=get('tape-shuffle')==='1', repeat=get('tape-repeat')==='1';
  const subs=[], emit=()=>subs.forEach(f=>f());
  // ---- phone songs (IndexedDB "tape-songs")
  let dbp=null;
  const db=()=>dbp||(dbp=new Promise((ok,no)=>{ const r=indexedDB.open('tape-songs',1); r.onupgradeneeded=()=>{ r.result.createObjectStore('meta',{keyPath:'id'}); r.result.createObjectStore('data'); }; r.onsuccess=()=>ok(r.result); r.onerror=()=>{ dbp=null; no(r.error); }; }));
  const tx=async(stores,mode,run)=>{ const d=await db(); return new Promise((ok,no)=>{ const t=d.transaction(stores,mode); const out=run(t); t.oncomplete=()=>ok(out&&out.result); t.onerror=t.onabort=()=>no(t.error); }); };
  const phoneSongs=()=>tx('meta','readonly',t=>t.objectStore('meta').getAll());
  const phoneBlob=id=>tx('data','readonly',t=>t.objectStore('data').get(id));
  // ---- songs in the repo's music/ folder
  const rKey=s=>new URL(s.url+'?sha='+s.sha,location.href).href;
  const isSaved=s=>!!(s&&s.repo&&saved.has(rKey(s)));
  const nice=n=>n.replace(/\.[^.]+$/,'').replace(/_+/g,' ').trim()||'Song';
  const toSongs=files=>files.filter(f=>EXT.test(f.name)).map(f=>({id:'gh:'+f.name,name:nice(f.name),sha:f.sha,size:f.size,url:'music/'+encodeURIComponent(f.name),repo:true}));
  const kept=()=>{ try{ return JSON.parse(get('tape-list'))||[]; }catch(e){ return []; } };
  async function readSaved(){ saved=new Set(); try{ for(const k of await (await caches.open(REPO)).keys()) saved.add(k.url); }catch(e){} }
  async function refresh(){      // true when the GitHub list was read
    if(!navigator.onLine) return;
    try{ const r=await fetch(API,{cache:'no-store'}); let files;
      if(r.status===404) files=[]; else if(r.ok) files=(await r.json()).filter(f=>f.type==='file').map(f=>({name:f.name,sha:f.sha,size:f.size})); else return;
      put('tape-list',JSON.stringify(files)); repo=toSongs(files);
      try{ const keep=new Set(repo.map(rKey)), c=await caches.open(REPO); for(const k of await c.keys()) if(!keep.has(k.url)){ await c.delete(k); saved.delete(k.url); } }catch(e){}
      merge(); return true; }catch(e){}
  }
  async function save(s){
    if(!s||!s.repo||isSaved(s)||!navigator.onLine) return;
    try{ const r=await fetch(s.url,{cache:'no-store'}); if(r.status!==200) return; await (await caches.open(REPO)).put(rKey(s),r); saved.add(rKey(s)); if(list.some(x=>x.id===s.id)&&!order.includes(s.id)){ order.push(s.id); if(idx<0) idx=0; } emit(); }catch(e){}
  }
  const dropPre=()=>{ if(pre&&pre.url.startsWith('blob:')) URL.revokeObjectURL(pre.url); pre=null; };
  async function unsave(s){      // drops the phone copy only; the song stays in music/
    try{ await (await caches.open(REPO)).delete(rKey(s)); saved.delete(rKey(s)); dropPre(); drop(s.id); emit(); }catch(e){}
  }
  function drop(id){      // take it out of the play order; if it was on the player, move on
    const at=order.indexOf(id); if(at<0) return; const was=at===idx, playing=!audio.paused;
    order.splice(at,1); if(at<idx) idx--; if(idx>=order.length) idx=order.length?0:-1;
    if(!was) return prefetch();
    seq++; audio.pause(); audio.removeAttribute('src'); audio.load();
    if(playing&&order.length) start(); else prefetch();
  }
  async function loadRepo(progress){      // every song in music/, kept on the phone once
    if(!await refresh()) return null;
    const all=repo.slice(); try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){}
    for(let i=0;i<all.length;i++){ progress(i+1,all.length); await save(all[i]); }
    return {total:all.length,kept:all.filter(isSaved).length};
  }
  // ---- the list and its order
  const cur=()=>list.find(s=>s.id===order[idx])||null;
  const mix=a=>{ for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
  // a deleted song stays in the list, but never plays by itself (tapping it still works)
  const gone=()=>{ let g=[]; try{ g=JSON.parse(get('tape-seen'))||[]; }catch(e){} return s=>s.repo&&!isSaved(s)&&g.includes(s.sha); };
  function build(first){
    const off=gone(), ids=list.filter(s=>s.id===first||!off(s)).map(s=>s.id), rest=ids.filter(id=>id!==first);
    if(first) order=shuffle?[first,...mix(rest)]:ids; else order=shuffle?mix(rest):rest;
    idx=first?order.indexOf(first):(order.length?0:-1); dropPre();
  }
  function merge(){
    const c=cur(); if(at==='phone'&&!loose()) at='git'; list=(at!=='git'?phone.filter(x=>listOf(x)===at):navigator.onLine?repo:repo.filter(isSaved))
      .slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true}));      // every list A to Z
    build(c&&list.some(s=>s.id===c.id)?c.id:undefined); emit(); if(c) prefetch();
  }
  async function load(){
    try{ phone=(await phoneSongs()).sort((a,b)=>a.added.localeCompare(b.added)); }catch(e){ phone=[]; }
    repo=toSongs(kept()); await readSaved(); merge();
  }
  async function blobOf(s){ try{ if(!s.repo) return await phoneBlob(s.id); const h=await (await caches.open(REPO)).match(rKey(s)); return h?await h.blob():null; }catch(e){ return null; } }
  // ---- playing
  async function start(){
    const s=cur(); if(!s) return; const my=++seq; emit();
    if(s.repo&&!isSaved(s)){ playUrl(s,s.url); save(s); return; }
    const b=await blobOf(s); if(my!==seq) return;
    if(b) playUrl(s,URL.createObjectURL(b)); else if(s.repo) playUrl(s,s.url);
  }
  function playUrl(s,u){      // no waiting in here: a locked iPhone only goes on if play() is called at once
    if(url&&url.startsWith('blob:')) URL.revokeObjectURL(url); url=u; audio.src=u; audio.play().catch(()=>emit());
    media(s); emit(); prefetch(); findCover(s);
  }
  const nextIdx=()=>(idx+1)%order.length;
  async function prefetch(){
    if(!order.length) return; const id=order[nextIdx()], s=list.find(x=>x.id===id); if(!s||(pre&&pre.id===id)) return;
    findCover(s);
    if(s.repo&&!isSaved(s)){ pre={id,url:s.url,s}; return; }
    const b=await blobOf(s); if(b&&order[nextIdx()]===id) pre={id,url:URL.createObjectURL(b),s};
  }
  function toggle(){
    if(!list.length) return; if(!audio.src||!cur()){ if(!cur()) build(); return start(); }
    if(audio.paused) audio.play().catch(()=>{}); else audio.pause();
  }
  function next(){
    if(!order.length) return; idx=nextIdx();
    if(pre&&pre.id===order[idx]){ seq++; const p=pre; pre=null; playUrl(p.s,p.url); if(p.s.repo) save(p.s); return; }
    start();
  }
  function prev(){ if(!order.length) return; if(audio.currentTime>3){ audio.currentTime=0; return; } idx=(idx-1+order.length)%order.length; start(); }
  function pick(id){ build(id); start(); }
  // ---- cover picture saved inside the song (MP3 "APIC", M4A "covr")
  const covers=new Map();
  const ss=(a,i)=>(a[i]&127)<<21|(a[i+1]&127)<<14|(a[i+2]&127)<<7|(a[i+3]&127), be=(a,i)=>(a[i]<<24|a[i+1]<<16|a[i+2]<<8|a[i+3])>>>0;
  async function coverOf(blob){
    const h=new Uint8Array(await blob.slice(0,10).arrayBuffer());
    if(h[0]===0x49&&h[1]===0x44&&h[2]===0x33){
      const ver=h[3], b=new Uint8Array(await blob.slice(10,10+ss(h,6)).arrayBuffer()); let p=0;
      if(h[5]&0x40) p=ver===4?ss(b,0):be(b,0)+4;
      while(p+10<b.length){
        let id,sz,q;
        if(ver===2){ id=String.fromCharCode(b[p],b[p+1],b[p+2]); sz=b[p+3]<<16|b[p+4]<<8|b[p+5]; q=p+6; }
        else { id=String.fromCharCode(b[p],b[p+1],b[p+2],b[p+3]); sz=ver===4?ss(b,p+4):be(b,p+4); q=p+10; }
        if(!/^[A-Z0-9]{3,4}$/.test(id)||!sz) break;
        const end=Math.min(b.length,q+sz);
        if(id==='APIC'||id==='PIC'){
          const enc=b[q++]; let mime='';
          if(id==='PIC'){ mime='image/'+String.fromCharCode(b[q],b[q+1],b[q+2]); q+=3; } else { while(q<end&&b[q]) mime+=String.fromCharCode(b[q++]); q++; }
          q++;
          if(enc===1||enc===2){ while(q+1<end&&!(b[q]===0&&b[q+1]===0)) q+=2; q+=2; } else { while(q<end&&b[q]) q++; q++; }
          if(end-q>100) return new Blob([b.slice(q,end)],{type:mime.includes('/')?mime:mime.includes('png')?'image/png':'image/jpeg'});
        }
        p=end;
      }
      return null;
    }
    const W=3*1024*1024, parts=blob.size<=2*W?[blob]:[blob.slice(0,W),blob.slice(blob.size-W)];
    for(const part of parts){
      const a=new Uint8Array(await part.arrayBuffer());
      for(let i=4;i<a.length-24;i++) if(a[i]===0x63&&a[i+1]===0x6f&&a[i+2]===0x76&&a[i+3]===0x72&&a[i+8]===0x64&&a[i+9]===0x61&&a[i+10]===0x74&&a[i+11]===0x61){
        const len=be(a,i+4), st=i+20, en=Math.min(a.length,i+4+len);
        if(en-st>100) return new Blob([a.slice(st,en)],{type:a[i+15]===14?'image/png':'image/jpeg'});
      }
    }
    return null;
  }
  const coverKey=s=>new URL('cover/'+encodeURIComponent(s.id)+'?v='+(s.sha||s.size||1),location.href).href;
  async function findCover(s){
    if(covers.has(s.id)) return; let c=null;
    try{ const store=await caches.open(COVERS), hit=await store.match(coverKey(s));
      if(hit) c=await hit.blob();
      else { let b=await blobOf(s); if(!b&&s.repo&&navigator.onLine) b=await (await fetch(s.url,{headers:{Range:'bytes=0-1572863'}})).blob();
        if(b) c=await coverOf(b); if(c) await store.put(coverKey(s),new Response(c,{headers:{'content-type':c.type}})); }
    }catch(e){}
    if(covers.has(s.id)) return; covers.set(s.id,c?URL.createObjectURL(c):null);
    if(cur()&&cur().id===s.id){ media(s); emit(); }
  }
  function announce(){      // tell iOS again what is playing, once sound really runs
    const s=cur(); if(!s||!('mediaSession' in navigator)) return;
    media(s); try{ navigator.mediaSession.playbackState=audio.paused?'paused':'playing'; }catch(e){}
  }
  audio.addEventListener('playing',announce); audio.addEventListener('pause',announce);
  function media(s){
    if(!('mediaSession' in navigator)) return;
    try{ const art=covers.get(s.id); navigator.mediaSession.metadata=new MediaMetadata(Object.assign({title:s.name,artist:'TAPE'},art?{artwork:[{src:art,sizes:'512x512'}]}:{}));
      const on=(a,f)=>navigator.mediaSession.setActionHandler(a,f);
      on('play',()=>audio.play()); on('pause',()=>audio.pause()); on('nexttrack',next); on('previoustrack',prev); }catch(e){}
  }
  // ---- adding and deleting
  function stopAll(){ seq++; audio.pause(); audio.removeAttribute('src'); audio.load(); }
  function choose(id){ if(id===at||(id!=='git'&&!(id==='phone'&&loose())&&!mine.some(l=>l.id===id))) return; stopAll(); at=id; put('tape-current',id); order=[]; idx=-1; merge(); if(list.length) findCover(cur()); }
  function newList(name){ const id='l-'+Date.now().toString(36); mine.push({id,name:name.slice(0,18).toUpperCase()}); put('tape-lists',JSON.stringify(mine)); choose(id); }
  async function deleteList(){      // a list you made, with the songs in it
    if(at==='git'||at==='phone') return; const id=at;
    stopAll(); await tx(['meta','data'],'readwrite',t=>{ for(const x of phone.filter(p=>p.list===id)){ t.objectStore('meta').delete(x.id); t.objectStore('data').delete(x.id); } });
    mine=mine.filter(l=>l.id!==id); put('tape-lists',JSON.stringify(mine)); phone=phone.filter(p=>p.list!==id); choose('git');
  }
  async function add(files){
    if(at==='git') return {added:0,skipped:files.length}; const into=at; let added=0, skipped=0;
    for(const f of files){
      if(!((f.type||'').startsWith('audio/')||EXT.test(f.name))||f.size>MAX){ skipped++; continue; }
      const id='s-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
      try{ await tx(['meta','data'],'readwrite',t=>{ t.objectStore('meta').put({id,list:into,name:nice(f.name),size:f.size,added:new Date().toISOString()}); t.objectStore('data').put(f,id); }); added++; }catch(e){ skipped++; }
    }
    try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){}
    await load(); return {added,skipped};
  }
  async function remove(id){
    const was=cur()&&cur().id===id;
    if(was){ seq++; audio.pause(); audio.removeAttribute('src'); audio.load(); }
    await tx(['meta','data'],'readwrite',t=>{ t.objectStore('meta').delete(id); t.objectStore('data').delete(id); });
    const art=covers.get(id); if(art) URL.revokeObjectURL(art); covers.delete(id); await load();
  }
  audio.addEventListener('play',emit); audio.addEventListener('pause',emit);
  audio.addEventListener('ended',()=>{ if(repeat){ audio.currentTime=0; audio.play().catch(()=>{}); } else next(); });
  addEventListener('online',()=>{ merge(); refresh(); }); addEventListener('offline',merge);
  function reorder(){ const c=cur(); build(c&&audio.src?c.id:undefined); prefetch(); }
  return {
    load:async()=>{ await load(); await refresh(); if(list.length) findCover(cur()||list[0]); },
    toggle,next,prev,pick,choose,newList,deleteList,output(){ if(!audio.webkitShowPlaybackTargetPicker) return false; try{ announce(); audio.webkitShowPlaybackTargetPicker(); return true; }catch(e){ return false; } },add,remove,loadRepo,sync:refresh,keep:save,unsave,isSaved,on:f=>subs.push(f),
    setShuffle(){ shuffle=!shuffle; if(shuffle){ repeat=false; put('tape-repeat','0'); } put('tape-shuffle',shuffle?'1':'0'); reorder(); emit(); },
    setRepeat(){ repeat=!repeat; put('tape-repeat',repeat?'1':'0'); if(repeat&&shuffle){ shuffle=false; put('tape-shuffle','0'); reorder(); } emit(); },
    state:()=>{ const s=cur(); return {list,repo,lists:[{id:'git',name:'TAPE'}].concat(loose()?[{id:'phone',name:'MY MUSIC'}]:[],mine),at,song:s,playing:!audio.paused&&!!s,pos:audio.currentTime||0,dur:isFinite(audio.duration)?audio.duration:0,art:s?covers.get(s.id):null,shuffle,repeat,repoCount:repo.length}; }
  };
})();
