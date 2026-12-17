// 2026-12-17 원본 영상의 입장과 다섯 병의 구도를 유지한다.
// 3D 진열장에서 직접 꺼내기, 이름표, 코르크, 풍경, 편지와 돌아온 가게는 팀의 모듈이 맡는다.
import { questionLayer } from './question.js';
import { projector } from './art.js';
import { visit, keep } from '../memory.js';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const baseTitle='mori, 촉감을 보관하는 가게';

// 방문자의 이름이나 대답은 주소에 남기지 않고, 보던 곳만 기록한다.
export function rememberRoom(scene,bottle,title) {
  const q=new URLSearchParams();
  if (new URLSearchParams(location.search).get('render')==='3d') q.set('render','3d');
  if (bottle) q.set('pick',bottle);
  else if (scene) q.set('scene',scene);
  const query=q.size?'?'+q:'';
  if (location.search!==query) history.replaceState(null,'',location.pathname+query);
  document.title=title?'mori · '+title:baseTitle;
  try{
    if(parent!==window && frameElement?.id==='app'){
      parent.history.replaceState(null,'','./'+query);
      parent.document.title=document.title;
    }
  }catch { /* 외부 전시 창은 안쪽에서만 반영한다. */ }
}

export function makePassage({root,rail,holder,kinds,scenes,gesture,signal,
  onCover,back,covered,choose,leave,matchHall,record=rememberRoom}){
  const layer=document.createElement('section');
  layer.id='passage';
  layer.inert=true;
  layer.className='first intro';
  layer.setAttribute('aria-label','mori 안쪽 공간');
  layer.innerHTML='<canvas aria-hidden="true"></canvas>'
    +'<video class="jsrc" muted playsinline preload="auto" aria-hidden="true"></video>'.repeat(3)
    +'<div class="jc out"><small>INSIDE MORI</small><h2>촉감이 잠든 곳</h2>'
    +'<p>병마다 한 번의 기억이 촉감으로 남아 있어요. 아래로 내려가며 하나씩 깨워 보세요.</p></div>'
    +'<ol class="jr" aria-label="공간 목록"></ol>'
    +'<button class="jhint" aria-label="마음 고르기" type="button"><i></i>아래로 스크롤 · ↓</button>';
  root.after(layer);
  const title=layer.querySelector('.jc'), list=layer.querySelector('.jr');
  const store=document.getElementById('store');
  const fromHall=()=>!!matchHall && store?.dataset.at==='hall';
  let film=null, epoch=0, phase='off', timer=0, started=0, aligned=false;
  let homePath='';
  const projectorOf=()=>film??=projector(layer,signal,!!store);
  const header=on=>document.body.classList.toggle('in-art',on);
  const question=questionLayer(layer,scenes,select,goOut);
  const introButton=layer.querySelector('.jhint');
  const backItem=document.createElement('li'), inner=document.createElement('button');
  backItem.className='gate-item';
  inner.type='button'; inner.textContent='안쪽';
  inner.setAttribute('aria-label','마음 다시 고르기');
  inner.onclick=back; backItem.append(inner);rail.append(backItem);
  for(const [i,s] of scenes.entries()){
    const li=document.createElement('li'), b=document.createElement('button');
    b.type='button';b.textContent=i?kinds[s.k].no:'안쪽';
    b.setAttribute('aria-label',i?'No. '+kinds[s.k].no+' '+kinds[s.k].name:'신비로운 공간');
    if(!i)b.className='on';
    b.onclick=()=>i?select(i,false):ask();
    li.append(b);list.append(li);
  }
  // 원본의 보이는 높이를 기준으로 유리와 코르크를 한 좌표에서 계산한다.
  // 확대될 때도 코르크의 잡는 영역과 병의 모양이 따로 움직이지 않는다.
  function scale(){
    const sample=Number(getComputedStyle(holder).getPropertyValue('--sample'))||1;
    const w=holder.offsetWidth/sample;
    if(!w)return;
    const narrow=innerWidth<=760 && !(innerHeight<=475 && innerWidth>innerHeight);
    // 600×940 원본에서 실제 유리 폭은 74.2%, 높이는 너비의 1.251배. 사진과 같은 외곽선에 맞춘다.
    const size=narrow?Math.min(innerWidth*.52,innerHeight*.295):Math.min(innerWidth*.212,innerHeight*.35);
    const factor=size/w;
    root.style.setProperty('--art-scale',factor.toFixed(5));
    root.style.setProperty('--art-width',size.toFixed(2)+'px');
  }
  const sizes=new ResizeObserver(scale);sizes.observe(holder);
  addEventListener('resize',scale,{signal});
  function route(on,walking=false){
    root.classList.toggle('art-path',on);
    if(on)scale();
    header(on&&!walking);
  }
  function describe(s,{rack,seat}){
    header(true);
    inner.textContent=rack?'선반':seat?'가게':'안쪽';
    inner.setAttribute('aria-label',rack?'선반에 놓기':seat?'가게로 돌아가기':'마음 다시 고르기');
    if(!rack&&!seat)record(null,s.id,kinds[s.k].name);
    scale();
  }
  function release(){
    if(aligned)matchHall(false,0);
    aligned=false;
  }
  function prime(){
    if(fromHall()||store?.dataset.at==='walk')projectorOf().prime();
  }
  function ask(keys=false){
    if(phase!=='title')return;
    clearTimeout(timer);phase='mood';
    layer.inert=false;
    question.show(true,keys);
    record('mood');
  }
  function later(){
    clearTimeout(timer);
    if(phase!=='title'||document.hidden)return;
    timer=setTimeout(()=>{
      if(!document.hidden&&!layer.contains(document.activeElement))ask();
    },Math.max(80,3600-(performance.now()-started)));
  }
  document.addEventListener('visibilitychange',later,{signal});
  async function show({direct=false,artTitle=false,origin=0}={}){
    const stamp=++epoch;
    if(phase==='cross')film?.pause();
    phase='enter';clearTimeout(timer);
    const hall=fromHall();
    const opening=hall&&!direct&&!origin;
    const animate=opening&&!calm;
    const path=animate?'hall':origin===1&&!calm?'moss':'';
    if(!origin){
      const seat=new URLSearchParams(location.search).get('back')||visit.opened.at(-1);
      homePath=!store||hall||!seat?'':'?back='+encodeURIComponent(seat);
    }
    layer.inert=true;
    layer.className='first intro'+(animate?' quick':'');
    title.classList.add('out');
    question.show(false);
    if(animate){matchHall(true,660);aligned=true;}
    let ready;
    const shown=()=>{
      if(stamp!==epoch)return;
      layer.classList.add('on');
      ready=wait(calm?40:animate?340:origin?640:370).then(()=>{
        if(stamp!==epoch)return;
        header(true);onCover?.(true);release();covered();
      });
    };
    await projectorOf().start(path,shown);
    await ready;
    if(stamp!==epoch)return;
    layer.classList.remove('quick');
    layer.inert=false;phase='title';
    if((direct&&!artTitle)||origin){ask();layer.classList.remove('intro');}
    else{
      title.classList.remove('out');layer.classList.remove('intro');
      started=performance.now();record('art');later();
    }
  }
  function fold(){
    clearTimeout(timer);layer.inert=true;
    title.classList.add('out');layer.classList.add('intro');question.show(false);
  }
  async function select(index,byMood=true){
    if(!['title','mood'].includes(phase) || !scenes[index]?.k)return;
    const stamp=++epoch;
    phase='cross';fold();
    keep({asked:byMood?scenes[index].id:''});
    if(index===1 && !calm)await film.toward(true);
    if(stamp!==epoch)return;
    route(true);
    choose(index);
    await next();await next();
    if(stamp!==epoch)return;
    layer.classList.add('to-bottle');layer.classList.remove('on');
    await wait(calm?90:775);
    if(stamp!==epoch)return;
    film?.pause();phase='off';
  }
  async function goOut(){
    if(!['title','mood'].includes(phase))return;
    const stamp=++epoch;
    phase='exit';fold();
    const hall=fromHall();
    if(hall&&!calm){matchHall(true,0);aligned=true;}
    onCover?.(false);
    if(hall&&!calm)await film.toward(false);
    if(stamp!==epoch)return;
    header(false);layer.classList.toggle('quick',hall);layer.classList.remove('on');
    await wait(calm?55:hall?310:815);
    if(stamp!==epoch)return;
    if(aligned){matchHall(false,790);aligned=false;await wait(735);}
    if(stamp!==epoch)return;
    film?.pause();phase='off';
    if(hall)record('hall');
    else if(homePath){
      history.replaceState(null,'',location.pathname+homePath);
      document.title=baseTitle;
      try{if(parent!==window&&frameElement?.id==='app'){
        parent.history.replaceState(null,'','./'+homePath);parent.document.title=document.title;
      }}catch{}
    }
    leave();
  }
  function reset(){
    ++epoch;phase='off';clearTimeout(timer);release();film?.pause();
    layer.classList.remove('on');layer.inert=true;route(false);
  }
  function dispose(){
    sizes.disconnect();film?.dispose();film=null;layer.remove();
  }
  title.onclick=()=>ask();introButton.onclick=()=>ask();
  const enabled=()=>phase==='title'||phase==='mood';
  gesture(dir=>{if(dir<0)goOut();else if(phase==='title')ask();},enabled,()=>false,signal);
  addEventListener('keydown',e=>{
    if(!enabled()||e.defaultPrevented||e.isComposing||e.repeat||e.target.closest('dialog,input')||e.metaKey||e.ctrlKey||e.altKey)return;
    const down=['ArrowRight','ArrowDown','PageDown'].includes(e.key);
    const up=['ArrowLeft','ArrowUp','PageUp'].includes(e.key);
    if(e.key==='Escape'){e.preventDefault();goOut();return;}
    if(down||up){
      e.preventDefault();
      if(phase==='mood')question.move(down?1:-1);
      else if(down)ask(true);
      else goOut();
    }else if((e.key==='Enter'||e.key===' ')&&!e.target.closest('button,a')){
      e.preventDefault();
      if(phase==='title')ask(true);else question.move(1);
    }
  },{signal});
  return {show,prime,reset,dispose,route,describe,get browsing(){return root.classList.contains('art-path');}};
}
