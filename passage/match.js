// 2026-12-17 원본 t_gate 첫 장면의 렌즈와 시점을 맞춘다.
// 가게 모듈과 조명은 바꾸지 않고, 선반에서 쓰는 카메라 이동 통로를 전환 중에만 빌린다.
import {X, stand} from '../store.js';

const tangent = a=>Math.tan(a*Math.PI/360);
const glass = { p:[-.1,2,3.75], t:[-1.7,1,-3.4] };
let rig=null;
export function matchHall(on,ms) {
  const {cam,camera}=X;
  const lens=()=>tangent(camera.aspect<.8 ? 58 : 40);
  if(!on && !rig)return;
  const p=cam.p.clone(),t=cam.t.clone();
  stand('near');
  const arrival=cam.p.clone(),aim=cam.t.clone();
  if(on) {arrival.set(...glass.p);aim.set(...glass.t);}
  const initial=rig?.amount??0,zoom0=tangent(camera.fov)/lens();
  const started=performance.now();
  const release=()=>{
    if(X.landing===rig)X.landing=null;
    rig=null;
    X.sway=null;
  };
  if(!on && !ms){release();return;}
  rig={
    amount:initial,zoom:zoom0,
    adjust(){
      const k=ms ? Math.min(1,(performance.now()-started)/ms) : 1;
      const e=k*k*(3-2*k);
      const zoom=on ? tangent(40)*Math.min(1,(16/9)/camera.aspect)/lens() : camera.aspect>1?1.071:1;
      this.zoom=zoom0+(zoom-zoom0)*e;
      this.amount=initial+((on?1:0)-initial)*e;
      cam.p.lerpVectors(p,arrival,e);
      cam.t.lerpVectors(t,aim,e);
      if(k===1&&!on)release();
    }
  };
  X.landing=rig;
  rig.adjust();
}
