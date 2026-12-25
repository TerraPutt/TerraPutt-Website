import {clamp,ease} from './fairway.js';
import {contact} from './blade.js';
import {focalLength,strokeScale} from './stance.js';

// The eye sees the putter head on a shallow arc. Invert the projection near
// address so its face travels exactly one screen pixel per pixel of mouse
// movement, with no change in gain as the shaft rises or the green tilts.
export function calibrate(P,s){
  const k=strokeScale(s.w,s.h);
  const [x,y]=contact(P,s,0);
  const dx=-s.travel*k;
  const native=focalLength(s.w,s.h)/1.325;
  let d=clamp(-dx/native,-.46,.3);
  for(let i=0;i<5;i++){
    const residual=contact(P,s,d)[0]-x-dx;
    if(Math.abs(residual)<.008)break;
    d=clamp(d+residual/native,-.46,.3)
  }
  s.travel=d;
  return {k,x,y,dx}
}

export function makeRuler(el){
  const child=name=>el.querySelector('.pace-'+name);
  const bar=child('bar'),gate=child('contact'),face=child('face'),cap=child('cap');
  const move=(node,x)=>node.style.transform='translate3d('+x+'px,0,0) translateX(-50%)';
  let origin=null;
  function hide(){
    if(!el.hidden)el.hidden=true;
    origin=null
  }
  function draw(s,ref,mps,back,ms,demo){
    const {k,x,y,dx}=ref;
    const width=s.w,short=width<540||s.h<500;
    // Start and finish outside the impact line. The bar sweeps at uniform
    // CSS pixels per second, even through the last few pixels at the ball.
    const ahead=Math.min(k*.108,x-(short?95:124));
    const behind=Math.min(width-x-11,Math.max(k*.24,k*back));
    const span=behind+ahead,pxPerSec=k*mps;
    const clearance=Math.max(37,.06*k+(short?23:31));
    el.hidden=false;
    el.style.transform='translate3d('+(x-ahead)+'px,'+(y-clearance)+'px,0)';
    el.style.width=span+'px';
    const label=mps.toFixed(2)+' m/s';
    if(cap.textContent!==label)cap.textContent=label;
    move(gate,ahead);
    move(face,clamp(ahead+dx,0,span));
    if(origin===null)origin=ms;
    // Wait at the back for the next stroke, then pass through the gate.
    // No easing during the active interval. The demonstration and its
    // putter share a clock so they cross the gate on the same frame.
    // Time relative to the gate is independent of the length of the pull.
    // Changing the backswing must never speed up an in-flight sweep.
    const t=demo==null?((ms-origin)*.001+.21)%1.02-.615:demo-.24/mps;
    const xBar=clamp(ahead-t*pxPerSec,0,span);
    move(bar,xBar);
    // Keep the guide visible and brighten it before each pass.
    bar.style.opacity=String(t<-behind/pxPerSec?.6+.4*ease(-.32,0,t+behind/pxPerSec):clamp(1-(t-ahead/pxPerSec)*12));
    bar.style.setProperty('--wake',clamp(span-xBar,0,Math.min(57,span*.41))+'px');
    gate.classList.toggle('pass',Math.abs(xBar-ahead)<k*.028);
  }
  return {draw,hide}
}
