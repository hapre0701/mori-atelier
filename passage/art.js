// 2026-12-17 원본의 첫 조형과 홀 전환만 이곳에서 재생한다.
// 촉감과 이름표는 팀의 최신 여정에서 이어 받는다. 다음 방문으로 넘어가면 영상과 렌더러를 비운다.
import * as THREE from 'three';
// 2026-12-05 t_gate.mp4 첫 장면은 Higgsfield가 3D 홀(시작 이미지)을 왼쪽 위로 11px 옮기고 97.7%로 다시 그림(tools/clip_align.py로 잼: dx -11.2, dy -11.6px, 1280x720).
// 덮을 때 이만큼 맞춰 그려 3D와 겹치게 하고, 재생 첫 1.2초 동안 원래대로 풂. [x, y, 배율] = 텍스처 좌표(위가 +)에서 .5 + 배율·(c-.5) + (x, y)를 읽음
const GATE_FIX = [-11.2 / 1280, 11.6 / 720, 0.9771];
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 눌림: 손 자리 둘레를 안쪽에서 끌어와 그려 표면이 부드럽게 눌린 렌즈처럼 보이고, 가장자리에 아주 옅은 호박빛
const FS = `precision highp float;
varying vec2 vUv;
uniform sampler2D tA,tB,tC;
uniform float uMix,uClip,uPress,uAspect,uTime,uOA,uOB;
uniform vec2 uP;
uniform vec3 uCT;
// 2026-12-07 사용자: "처음 들어갔을 때 이미지 화질이 깨져 보임". 전환 영상은 1280x720이라 큰 화면에서 늘어나 흐리고, 어두운 면은 압축 띠가 보였음.
// uSA·uSB·uSC = 영상마다 (한 화소 가로, 세로, 선명하게 할 양). 화면이 영상보다 클 때만 그만큼 윤곽을 살리고(tap), 끝에 화면 화소 크기의 고운 입자를 얹어 띠·뭉개짐을 가림
uniform vec3 uSA,uSB,uSC;
vec3 tap(sampler2D t,vec2 uv,vec3 s){
  vec3 c=texture2D(t,uv).rgb;
  if(s.z<=0.)return c;
  vec3 b=(texture2D(t,uv+vec2(s.x,0.)).rgb+texture2D(t,uv-vec2(s.x,0.)).rgb+texture2D(t,uv+vec2(0.,s.y)).rgb+texture2D(t,uv-vec2(0.,s.y)).rgb)*.25;
  return c+clamp(c-b,-.07,.07)*s.z;
}
vec2 cover(vec2 uv){vec2 c=uv-.5;float s=uAspect/(16./9.);if(s>1.)c.y/=s;else c.x*=s;return c+.5;}
// 2026-12-05 병 사이 배경을 스크롤 방향으로 밀며 바꿈(o = 영상 높이 비율). 밀린 만큼 살짝 당겨 가장자리가 비지 않게
vec2 push(vec2 c,float o){return (c-.5)/(1.+2.2*abs(o))+.5+vec2(0.,o);}
void main(){
  vec2 d=vUv-uP;d.x*=uAspect;
  float r2=dot(d,d);
  float k=uPress*exp(-r2/.02);
  vec2 uv=uP+(vUv-uP)*(1.-.16*k);
  uv+=vec2(sin(uTime*.7+vUv.y*5.),cos(uTime*.6+vUv.x*4.))*.0012*uPress;
  vec2 c=cover(uv);
  vec3 col=mix(tap(tA,push(c,uOA),uSA),tap(tB,push(c,uOB),uSB),uMix);
  col=mix(col,tap(tC,.5+uCT.z*(c-.5)+uCT.xy,uSC),uClip);
  float rim=exp(-pow(sqrt(r2)-.11,2.)/.0012)*uPress;
  col+=vec3(.89,.68,.41)*rim*.05;
  vec2 v=vUv-.5;col*=1.-dot(v,v)*.55;
  vec2 g = gl_FragCoord.xy + mod(floor(uTime*24.),127.) * vec2(5.,7.);
  vec3 p3 = fract(vec3(g.xyx) * .1031);
  p3 += dot(p3,p3.yzx+33.33);
  col += (fract((p3.x+p3.y)*p3.z)-.5)*.013;
  gl_FragColor=vec4(col,1.);
}`;

export function projector(root,signal,useWebGL=true) {
  const [vA,vB,vC]=root.querySelectorAll('video'),canvas=root.querySelector('canvas');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ── 그리기: WebGL이 안 되면 영상 원본을 그대로 겹쳐 보여 줌(nogl) ──
  let gl = null;
  const U = { tA: { value: null }, tB: { value: null }, tC: { value: null }, uMix: { value: 0 }, uClip: { value: 0 }, uPress: { value: 0 }, uAspect: { value: 1 }, uTime: { value: 0 }, uP: { value: new THREE.Vector2(0.5, 0.5) }, uSA: { value: new THREE.Vector3() }, uSB: { value: new THREE.Vector3() }, uSC: { value: new THREE.Vector3() }, uOA: { value: 0 }, uOB: { value: 0 }, uCT: { value: new THREE.Vector3(0, 0, 1) } };
  const tex = new Map();
  if(useWebGL)try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false })));
    [vA, vB, vC].forEach((v) => { const t = new THREE.VideoTexture(v); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; tex.set(v, t); });
    gl = { renderer, scene, cam };
  } catch { gl=null; }
  if(!gl)root.classList.add('nogl');
  const size = () => { U.uAspect.value = innerWidth / innerHeight; gl?.renderer.setSize(innerWidth, innerHeight, false); };
  addEventListener('resize', size,{signal}); size();
  const P = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, v: 0, down: false };
  const move = (x, y) => { const nx = x / innerWidth, ny = 1 - y / innerHeight; P.v = Math.min(1, P.v + Math.hypot(nx - P.tx, ny - P.ty) * 6); P.tx = nx; P.ty = ny; };
  root.addEventListener('pointermove', (e) => move(e.clientX, e.clientY));
  root.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; P.down = true; move(e.clientX, e.clientY); });
  addEventListener('pointerup', () => { P.down = false; },{signal});

  let front = vA, back = vB, raf = 0, last = 0, live = false;
  // 2026-12-07 영상이 화면에서 몇 배로 늘어나는지에 맞춰 선명하게 할 양을 정함: 1배(1080p 영상을 1080 화면에)면 0, 1.5배(720p 영상)면 약 0.9, 그 이상은 1.4까지
  const sharp = (u, v) => { const w = v.videoWidth, h = v.videoHeight; if (!w) return u.set(0, 0, 0); const k = Math.max(canvas.width / w, canvas.height / h); u.set(1 / w, 1 / h, Math.max(0, Math.min(1.4, (k - 1) * 1.8))); };
  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((t - last) / 1000 || 0, 0.1); last = t;
    P.x += (P.tx - P.x) * Math.min(1, dt * 7); P.y += (P.ty - P.y) * Math.min(1, dt * 7);
    P.v *= Math.exp(-dt * 2.2);
    const target = reduce ? 0 : Math.max(P.down ? 1 : 0, P.v * 0.55);
    U.uPress.value += (target - U.uPress.value) * Math.min(1, dt * (target > U.uPress.value ? 6 : 2.4));
    U.uP.value.set(P.x, P.y); U.uTime.value = t / 1000;
    root.style.setProperty('--px', ((P.x - 0.5) * 2).toFixed(3)); root.style.setProperty('--py', ((0.5 - P.y) * 2).toFixed(3));
    if (gl) { U.tA.value = tex.get(front); U.tB.value = tex.get(back); U.tC.value = tex.get(vC); sharp(U.uSA.value, front); sharp(U.uSB.value, back); sharp(U.uSC.value, vC); gl.renderer.render(gl.scene, gl.cam); }
    else { front.style.opacity = 1; front.style.zIndex = -3; back.style.opacity = U.uMix.value; back.style.zIndex = -2; vC.style.opacity = U.uClip.value; vC.style.zIndex = -1; }
  }

  // ── 영상 다루기 ──
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function load(v, src, loop) {
    return new Promise((ok) => {
      v.loop = loop;
      if (v.dataset.src === src && v.readyState >= 2) { v.currentTime = 0; return ok(true); }
      const done=r=>{clearTimeout(timer);v.oncanplay=v.onerror=null;ok(r);};
      const timer=setTimeout(()=>done(v.readyState>=2),7000);
      v.oncanplay = () => done(true); v.onerror = () => done(false);
      v.dataset.src = src; v.src = src; v.load();
    });
  }
  // 첫 프레임이 실제로 그려질 수 있을 때까지 기다림(그 전에 올리면 검은 화면이 한 번 번쩍임).
  // 화면 밖·가려진 영상은 프레임 알림이 늦거나 안 오는 브라우저가 있어 0.3초가 지나면 그냥 진행
  const firstFrame = (v) => new Promise((r) => {
    let done = false; const fin = (ok) => { if (!done) { done = true; r(ok); } };
    setTimeout(()=>fin(v.readyState>=2),900);
    v.play().then(() => { if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(() => fin(true)); setTimeout(() => fin(v.readyState >= 2), 300); }).catch(() => fin(false));
  });
  const ended = v=> new Promise(resolve=>{
    if(v.ended || v.error){resolve();return;}
    const done=()=>{clearTimeout(stop);v.onended=v.onerror=null;resolve();};
    const stop=setTimeout(done,((v.duration||5)+3)*1000);
    v.onended=v.onerror=done;
  });
  function tween(ms, fn, ease = (k) => k * k * (3 - 2 * k)) {
    return new Promise((r) => { const t0 = performance.now(); const tick = (t) => { const k = ms>0 ? Math.min(1, Math.max(0,(t - t0) / ms)) : 1; fn(ease(k)); if (k < 1) requestAnimationFrame(tick); else r(); }; requestAnimationFrame(tick); });
  }
  // 전환 영상: 첫 장면이 지금 화면과 같으므로 바로 덮고, 끝나면 그 끝 장면과 같은 반복 영상 첫 장면으로 바꿔 끼움
  // hold(ms): 2026-12-04 첫 장면에 멈춘 채 덮개가 다 올라올 때까지 기다렸다가 재생(덮개가 올라오는 동안 영상이 먼저 움직이면 3D와 겹치는 순간이 없어 컷이 튐)
  // 2026-12-05 o.notBefore: 이 시각(performance.now) 전에는 덮지 않음(3D 카메라를 먼저 맞추는 동안). o.fix: 첫 장면 보정(GATE_FIX), 재생 o.settle ms 동안 풂.
  // 덮개 없이 바로 덮을 때(hold 0)는 0.2초에 겹침: 반복 영상이 어느 장면에 있든 툭 바뀌지 않게. 끝나고 반복 영상으로 넘어갈 때도 0.15초 섞음(예전엔 한 프레임에 바뀌어 조형이 튐)
  async function clip(src, scene, onShown, hold = 0, o = {}) {
    if (!(await load(vC, src, false)) || !(await firstFrame(vC))) return false;
    if (hold) { vC.pause(); vC.currentTime = 0; }
    if (o.notBefore) { const w = o.notBefore - performance.now(); if (w > 0) await wait(w); }
    if (o.fix) U.uCT.value.set(...o.fix);
    if (hold || reduce) U.uClip.value = 1; else await tween(200, (k) => { U.uClip.value = k; });
    onShown?.();
    if (hold) { await wait(hold); await vC.play().catch(() => {}); }
    // 2026-12-05 o.onPlay: 재생이 시작된 순간(남은 길이에 맞춰 글을 미리 띄우려고)
    o.onPlay?.();
    if (o.fix) { const [x, y, z] = o.fix; tween(o.settle || 1200, (k) => { U.uCT.value.set(x * (1 - k), y * (1 - k), z + (1 - z) * k); }); }
    // o.fixEnd: 거꾸로 영상(t_gate_r)은 끝 장면이 3D 홀이므로 마지막 o.settle ms 동안 보정을 걸어 3D 자리에 맞춤
    if (o.fixEnd) { const [x, y, z] = o.fixEnd, ms = o.settle || 1200; setTimeout(() => tween(ms, (k) => { U.uCT.value.set(x * k, y * k, 1 + (z - 1) * k); }), Math.max(0, ((vC.duration || 0) - vC.currentTime) * 1000 - ms)); }
    const ready = scene ? load(back, scene.loop, true) : null;
    await ended(vC);
    if (scene) {
      if(!await ready || !await firstFrame(back)) {
        root.classList.add('has-poster'); U.uClip.value=0;
        return true;
      }
      [front, back] = [back, front]; back.pause();
      await tween(reduce ? 0 : 150, (k) => { U.uClip.value = 1 - k; });
      U.uClip.value = 0; U.uCT.value.set(0, 0, 1);
    }
    return true;
  }
  const D='img/journey/';
  const gate={loop:D+'gate_loop.mp4'};
  function prime(){
    if(reduce || live || vC.dataset.src===D+'t_gate.mp4')return;
    vC.loop=false;
    vC.src=vC.dataset.src=D+'t_gate.mp4';
    vC.load();
  }
  async function start(path,shown){
    live=true;size();root.classList.remove('has-poster');
    last=performance.now();raf=requestAnimationFrame(frame);
    if(path && !reduce){
      const enter=path==='hall';
      const ok = await clip(D+(enter?'t_gate.mp4':'t_moss_r.mp4'),gate,shown,enter?150:48,
        enter?{notBefore:performance.now()+660,fix:GATE_FIX,settle:1200}:{});
      if(ok)return;
    }
    const ok=await load(front,gate.loop,true) && await firstFrame(front);
    root.classList.toggle('has-poster',!ok);
    if(reduce)front.pause();
    shown();
  }
  async function toward(moss){
    if(reduce || !live)return;
    if(moss)await clip(D+'t_moss.mp4',null);
    else await clip(D+'t_gate_r.mp4',null,null,0,{fixEnd:GATE_FIX,settle:1200});
  }
  function pause(){
    live=false;cancelAnimationFrame(raf);
    for(const v of [vA,vB,vC])v.pause();
    U.uClip.value=0; U.uMix.value=0; U.uCT.value.set(0,0,1);
    P.down=false; P.v=0;
  }
  function dispose(){
    pause();
    for (const t of tex.values())t.dispose();
    if(gl) {
      const quad=gl.scene.children[0];quad.geometry.dispose();quad.material.dispose();
      gl.renderer.dispose();gl.renderer.forceContextLoss();
    }
    for(const v of [vA,vB,vC]){v.removeAttribute('src');v.load();}
  }
  return {start,toward,prime,pause,dispose};
}
