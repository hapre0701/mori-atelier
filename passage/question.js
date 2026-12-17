// 2026-12-17 매장 안에서 묻던 같은 다섯 질문을 첫 조형물 위에 둔다.
// 번호와 마음은 기억 목록의 배열 순서에 의존하지 않고 병의 키로 연결한다.
import { memories, visit } from '../memory.js';

export function questionLayer(root, scenes, choose, leave) {
  const panel=document.createElement('section');
  panel.setAttribute('aria-labelledby','moodTitle');
  panel.className='passage-question';
  panel.innerHTML='<h2 id="moodTitle" tabindex="-1">요즘 마음이 어떠세요?</h2>'
    +'<div class="jmood"></div><div class="jacts">'
    +'<button class="jback" type="button" aria-label="가게로 돌아가기">'
    +'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.35"><path d="M10 5 3 12l7 7M3 12h18"/></svg></button>'
    +'<button class="ghost" type="button">다섯 병 모두 보기</button></div>';
  const buttons=[];
  for (const [index,scene] of scenes.entries()) {
    if(!scene.k) continue;
    const b=document.createElement('button');
    b.type='button';
    b.textContent=memories[scene.id].mood;
    if(visit.opened.includes(scene.id)){
      b.classList.add('visited');
      b.setAttribute('aria-label',b.textContent+', 다녀온 병');
    }
    b.dataset.id=scene.id;
    b.onclick=()=>choose(index);
    buttons.push(b);
    panel.querySelector('.jmood').append(b);
  }
  panel.querySelector('.jback').onclick=leave;
  const all=panel.querySelector('.ghost');
  all.onclick=()=>choose(1,false);
  panel.inert=true;
  root.append(panel);
  const original=[...root.querySelectorAll('.jc,.jr,.jhint')];
  function show(open,focus) {
    panel.inert=!open;
    original.forEach(e=>{e.inert=open;});
    root.classList.toggle('asking',open);
    if (open && focus) buttons[0].focus({preventScroll:true});
  }
  function move(dir) {
    const list=[...buttons,all];
    const i=list.indexOf(document.activeElement);
    list[i<0 ? (dir>0?0:list.length-1) : (i+dir+list.length)%list.length].focus({preventScroll:true});
  }
  return {show,move,get visible(){return !panel.inert;}};
}
