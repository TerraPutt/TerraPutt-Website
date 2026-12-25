import {whirlpool} from './whirlpool.js';
import {greenGrid} from './green-grid.js';
const tau=Math.PI*2, ivory='#fff8dc',mint='#a5ffe2',gold='#ffce7d';
function dot(c,x,y,rx,ry,color,angle=0){
  c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);c.fillStyle=color;c.fill()
}
function line(c,a,b,color,lw=1){
  c.strokeStyle=color;c.lineWidth=lw;c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke();
}
function ring(c,x,y,rx,ry,color,lw){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.strokeStyle=color;c.lineWidth=lw;c.stroke()
}
function flag(c,P,s){
  const L=s.hole.length,z=s.ground(0,L);
  const [x,y,k]=P(0,L,z);
  const anchor=(point,a,b)=>P.pin?P.pin(x,y,k,point,a,b):[point[0],point[1],k];
  const pole=anchor(P(0,L,z+1.10),0,1.10);
  const r=.054*k,d=Math.max(.4,.38*r),sw=Math.max(.9,.013*pole[2]);
  const shadow=anchor(P(-1.68*s.sun,L-1.37,s.ground(-1.68*s.sun,L-1.37)),-1.83*s.sun,-.49);
  // Keep the flag attached to the cup during the shot and review. A
  // translucent shaft near impact leaves the ball and rim visible.
  const lift=s.path ? .36*Math.max(0,Math.min(1,(s.elapsed-.15)/.38)) : 0;
  c.save();c.globalAlpha*=1-lift;
  line(c,[x,y],shadow,'#1d250e4d',sw*1.6);
  line(c,[x,y],shadow,'#20260d36',sw*.85);
  c.restore();
  dot(c,x,y+1,r*1.21,d*1.28,'#372a12a3');
  dot(c,x,y,r*1.09,d*1.12,'#f5ecd5');
  dot(c,x,y+.52,r,d*.82,'#161e12');
  if(s.guide||s.review){
    ring(c,x,y,r*1.83,d*1.9,'#12382da3',3.3);ring(c,x,y,r*1.83,d*1.9,mint,1.5);
    if(s.made){
      const q=s.done%1;
      c.save();c.globalAlpha=1-q;ring(c,x,y,r*(1.9+q*3),d*(2+q*3),ivory,2.2);c.restore();
    }
  }
  c.save();c.globalAlpha*=1-lift;
  const A=[x,y],B=pole,ax=(x-pole[0])*.5;
  line(c,A,B,'#09160ec4',sw+1.25);
  line(c,A,B,'#f9edd2',sw);
  line(c,[x+sw*.33,y],[pole[0]+sw*.33,pole[1]],'#ac9070',sw*.36);
  dot(c,pole[0],pole[1],sw*.65,sw*.88,'#272d20');
  const t=s.time*2.3,wave=(u)=>u*.035*Math.sin(8*u-t)+.036*u+.008*Math.sin(u*7.1-1.2*t)*u;
  const edge=(u,v)=>{
    const a=.324*u,b=1.09-wave(u)-v*(.20-.025*u);
    return anchor(P(a,L+wave(u)*.4,z+b),a,b)
  };
  c.save();c.beginPath();
  for(let j=0;j<=21;j++){const p=edge(j/21,0);c.lineTo(p[0],p[1])}
  for(let j=21;j>=0;j--){const p=edge(j/21,1);c.lineTo(p[0],p[1])}
  c.closePath();
  const cloth=c.createLinearGradient(pole[0],pole[1],edge(1,0)[0],edge(1,0)[1]);
  ['#b6a280','#fff1cc','#fffbe4','#d4c3a3','#fff9e7','#e1d3b3','#fff3cc'].forEach((color,i)=>cloth.addColorStop(i/6,color));
  c.fillStyle=cloth;c.fill();c.strokeStyle='#564c3288';c.lineWidth=.7;c.stroke();c.clip();
  const leaf=edge(.44,.5);c.translate(leaf[0],leaf[1]);c.scale(.026*pole[2],.026*pole[2]);
  c.strokeStyle='#1b4635';c.lineWidth=.26;
  for(let i=0;i<3;i++){c.beginPath();c.ellipse(0,.29*i-.36,1.56-.26*i,.57+i*.04,.12*i,0,tau);c.stroke()}
  c.restore();c.restore();
}
export function golfBall(c,P,s,pos,drop=0) {
  if(drop>=1)return;
  const {x,y}=pos,sun=s.sun;
  const lift=(pos.z||0)-drop*.041;
  const [cx,cy,k]=P(x,y,s.ground(x,y)+.02135+lift);
  const r=k*.0214;
  c.save();c.translate(cx,cy);c.scale(r,r);
  c.globalAlpha*=1-drop;
  const base=P(x,y,s.ground(x,y)),ax=x-.079*sun,ay=y-.040;
  const sh=P(ax,ay,s.ground(ax,ay)),angle=Math.atan2(sh[1]-base[1],sh[0]-base[0]);
  const offsetX=(base[0]-cx)/r,offsetY=(base[1]-cy)/r;
  const flight=Math.max(0,lift/.02135);
  c.save();c.globalAlpha*=Math.max(0,Math.min(1,1+lift/.016));
  c.translate(offsetX,offsetY);c.rotate(angle);
  c.translate(flight*1.86,0);c.globalAlpha/=1+.72*flight;
  c.scale(1+.17*flight,1+.24*flight);
  const b=c.createLinearGradient(-.2,0,4,0);b.addColorStop(0,'#0f1704b0');b.addColorStop(.7,'#1e200980');b.addColorStop(1,'#2d2d0a00');
  dot(c,1.65,0,2.4,.77,b);c.restore();
  c.save();c.globalAlpha*=Math.max(0,1-Math.abs(lift)*135);
  dot(c,offsetX,offsetY,.93,.93,'#081606b0');c.restore();
  const lx=-Math.cos(angle),ly=-Math.sin(angle);
  const g=c.createRadialGradient(.68*lx,.68*ly,.05,.2*lx,.2*ly,1.18);
  ['#ffffff','#fffdf5','#f4f2e8','#dedfd9','#b3bab6','#6f796e'].forEach((a,i)=>g.addColorStop(i/5,a));
  dot(c,0,0,1,1,g);c.clip();
  if(r>3.5)for(let j=-4;j<=4;j++){
    const a=j*.209,b=Math.sqrt(1-a*a);
    for(let i=0;i<28;i++){
      const lat=i*tau/28+(j%2)*.109-y/.0214;
      const co=Math.cos(lat);
      if(co<0)continue;
      const v=b*Math.sin(lat);
      dot(c,a,v,.065*b,.072*co,'#2c3b4324');
      dot(c,a,v+.041,.048*b,.036*co,'#ffffff88');
    }
  }
  if(lift<-.006){
    c.globalAlpha*=Math.min(.85,(-lift-.006)*21);dot(c,0,0,1,1,'#111a0a');
  }
  c.restore();
}
export function track(c,P,s,path,end,color,dash=false,width=2.2) {
  const {points}=path;
  c.save();c.beginPath();
  let last;
  for(let j=0;j<points.length;j++){
    const {x,y,t}=points[j];if(t>end)break;
    last=P(x,y,s.ground(x,y)+.002+Math.max(0,points[j].z||0));
    c.lineTo(last[0],last[1]);
  }
  if(dash)c.setLineDash([3,6]);
  c.lineWidth=width+2.2;c.strokeStyle='#10211877';c.stroke();
  c.lineWidth=width;c.strokeStyle=color;c.shadowBlur=7;c.shadowColor=color;c.stroke();
  c.restore();
  return last;
}
export function props(c,P,s) {
  const {ground,hole,time,ideal}=s,L=hole.length;
  const here=(x,y)=>P(x,y,ground(x,y));
  c.save();c.lineCap=c.lineJoin='round';
  if((s.guide||s.review)&&!s.guest){
    const open=P.openGrid??(s.sideOn?0:1);
    const width=s.edit?2.08:.63+open*(s.w<550?.01:.61);
    c.save();
    const center=here(0,L),origin=here(0,0);
    c.strokeStyle='#e3ffd49e';c.lineWidth=.78;
    const grid=(a,b,d,e)=>{
      c.beginPath();
      for(let m=0;m<=24;m++){
        const [x,y]=here(a+(d-a)*m/24,b+(e-b)*m/24);
        c.lineTo(x,y)
      }
      c.stroke()
    };
    if(s.guides.grid&&P.gridBounds)greenGrid(c,P,s);
    else if(s.guides.grid){
      if(P.gridMask)c.clip(P.gridMask);
      const spiral=hole.id==='whirlpool';
      c.globalAlpha=s.edit?.71:.36+.20*open;
      if(spiral)c.globalAlpha*=1-.55*open;
      const n=s.edit?10:s.sideOn&&P.openGrid===undefined?5:6,a=s.edit?-.56:-.425+.245*open,b=s.edit?.55:.41;
      for(let i=-n;i<=n;i++)grid(width*i/n,a,width*i/n,L+b);
      for(let i=0;i<=16;i++)grid(-width,a+i*(L+b-a)/16,width,a+i*(L+b-a)/16);
    }
    c.restore();
    if(s.guides.grid)whirlpool(c,P,s);
    if(s.guides.aim&&!s.review&&!s.path&&!hole.unsolved) {
      const [x0,y0,d0]=origin;
      const t=here(L*Math.tan(s.angle*Math.PI/180),L);
      c.save();c.setLineDash([2,5]);
      line(c,[x0,y0],t,'#09161080',3.6);line(c,[x0,y0],t,'#ffffffeb',1.64);c.restore();
      ring(c,t[0],t[1],5.3,2.3,ivory,1.6);
      const r=d0*.06;
      ring(c,x0,y0,r,r*.69,'#ffffffc0',1.3);
    }
    if((s.guides.path||s.review)&&!hole.unsolved)track(c,P,s,ideal,10,mint,false,s.review?2:2.65);
  }
  if(s.guest&&s.guides?.grid){
    if(P.gridBounds)greenGrid(c,P,s);
    whirlpool(c,P,s);
  }
  if(s.opponent&&!s.guest&&s.guides.path) {
    c.save();c.globalAlpha=.61;
    track(c,P,s,s.opponent,9,'#fcd494',true,1.2);c.restore();
  }
  if(s.path){
    const p=track(c,P,s,s.path,s.elapsed,s.guest||s.review?gold:'#fff9de',false,s.review?2.6:1.8);
    if(p&&s.elapsed>=s.path.duration&&!s.path.made)ring(c,p[0],p[1],8,3.2,gold,1.7)
  }
  if(!s.sideOn)flag(c,P,s);c.restore();
}
