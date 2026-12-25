import {clamp,ease} from './fairway.js';
import {estatePhoto,groundEdge,pinFrame} from './estate.js';
import {estateScene} from './estate-surface.js';
import {graphics} from './estate-gpu.js';

// Right-handed address. The pin lies on the positive Y axis, to the
// player's left. The eyes stay inside the ball line during the head turn.
const {min,max,abs,sin,cos,atan2,tan,sqrt,floor,round}=Math;
let grain;
function grass(){
  if(grain)return grain;
  const a=grain=new Float32Array(512*512);
  let seed=193403;
  const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
  for(let i=0;i<a.length;i++)a[i]=(rnd()-.5)*18;
  for(let i=0;i<182000;i++){
    const x=rnd()*512,y=rnd()*512,l=.68+2.45*rnd(),ang=rnd()*4.5-.65;
    const m=(rnd()-.54)*30;
    for(let k=0;k<l;k++){
      const j=(round(x+cos(ang)*k)&511)+((round(y+sin(ang)*k)&511)<<9);
      a[j]=a[j]*.63+m;
    }
  }
  return a
}
function noise(x,y){
  const i=floor(x),j=floor(y),u=x-i,v=y-j,k=i+181*j;
  const r=n=>{n=Math.imul(n^4477,214013);n=Math.imul(n^(n>>>11),1597334677);return (n>>>0)/4294967296-.5};
  return (1-v)*((1-u)*r(k)+u*r(k+1))+v*((1-u)*r(k+181)+u*r(k+182))
}
export const focalLength=(w,h)=>w/h<.84?min(.9*h,1.54*w):.98*h;
// Preserve ~100 samples of horizontal pixel travel on a full 24 cm
// stroke even in short landscape windows, without zooming the camera.
export const strokeScale=(w,h)=>max(focalLength(w,h)/1.325,min(.94*w,100/.24));
export function stance(w,h,photo,place,hole,ground,sun){
  const X=-.070,Y=0,Z=1.35+ground(0,0),L=hole.length;
  const slim=w/h<.84,compact=h<530,slab=place==='coast'?0:place==='alpine'?1:2;
  const f0=focalLength(w,h);
  const a0=Math.atan(min(.24,(slim?.055:.132)*w/f0)),a1=atan2(L-.19,Z-ground(0,L));
  const h0=(slim?.508:compact?.487:.50)*h+f0*.07/Z,r0=slim?.105:.028;
  const top=document.createElement('canvas'),tc=top.getContext('2d',{alpha:true});
  const plane=document.createElement('canvas'),ctx=plane.getContext('2d',{alpha:false});
  const border=Math.ceil(max(.045*max(w,h),slim?.155*w:0)+10);
  const dW=w+2*border,dH=h+2*border;
  const house=place==='houston';
  const key=house?null:grass(),nw=400,nh=395,grid=32;
  const zmap=new Float32Array(nw*nh),light=new Float32Array(nw*nh);
  if(!house)for(let i=0;i<nw*nh;i++){
    const x=(i%nw-nw/2)/grid,y=(floor(i/nw)-129)/grid;
    const x1=x+sun*y*.35,t=y-sun*x*.14;
    const a=noise(x1*.78+58,1.17*t+23),b=noise(2.7*x1-13,3.45*t-7);
    const m=noise(x*6,y*7),g=noise(x*16+1,y*16+8);
    const shade=ease(-.21,.12,a+b*.34+m*.13+.14);
    const gx=(ground(x+.024,y)-ground(x-.024,y))/.048;
    const gy=(ground(x,y+.024)-ground(x,y-.024))/.048;
    zmap[i]=ground(x,y);
    const direct=clamp(.27+.5*shade+.11*b+.09*m+.08*g-4.7*(gy+.62*gx*sun),.03,1.16);
    light[i]=direct
  }
  let last=-1,full=false,outline,scene;
  const mount=house?estatePhoto(w,h):null;
  const finishF=house?max(.65*h,.246*w):.574*h;
  const depth=Z-ground(0,L);
  const magnification=finishF/(depth*cos(a1)+L*sin(a1));
  const alignX=house?mount.pinX+X*magnification-w*.5:0;
  const alignY=house?mount.pinY-(depth*sin(a1)-L*cos(a1))*magnification-h*.477:0;
  function view(t){
    // Rotation around the golfer's eye from the feet to the flag.
    // Turn left while looking down, then lift the gaze. Keep the horizon
    // level once the distant landscape comes into view.
    const a=a0+(a1-a0)*t,b=r0+(Math.PI/2-r0)*ease(0,.685,t);
    const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),f=f0+(finishF-f0)*ease(.08,.95,t);
    const estate=place==='houston'?ease(.59,.97,t):0;
    const u0=w*.5+estate*alignX,v0=h0+(h*.477-h0)*t+estate*alignY;
    return {ca,sa,cb,sb,f,u0,v0}
  }
  function paint(v,quality){
    const {ca,sa,cb,sb,f,u0,v0}=v;

    const gpu=house&&graphics();
    const ratio=(gpu||quality)?min(devicePixelRatio,1.75,sqrt(2240000/(dW*dH))):min(house?1:.84,sqrt((house?570000:258000)/(dW*dH)));
    const W=round(dW*ratio),H=round(dH*ratio);
    if(plane.width!==W||plane.height!==H){
      plane.width=W;plane.height=H;
      if(!house){top.width=W;top.height=H}
    }
    if(house){
      if(!scene){
        scene=estateScene(photo,mount,view(1),ground,{X,Y,Z},hole);
        outline=groundEdge(scene.params,{X,Y});
      }
      if(!gpu||!gpu(scene.params,ctx,v,W,H,dW,dH,border))scene.paint(ctx,v,W,H,W/dW,border,border,H/dH);
      return
    }
    const data=tc.createImageData(W,H),out=data.data,limit=L+2.35;
    const turfStart=(ca*limit-sa*Z)/(sa*limit+ca*Z);
    ctx.save();ctx.scale(ratio,ratio);ctx.fillStyle='#938a54';ctx.fillRect(0,0,dW,dH);
    ctx.translate(u0+border,v0+border);ctx.rotate(Math.atan2(sb,cb)-Math.PI/2);
    const ph=f*turfStart;
    const scale=max(dW/2048,h*1.6/2048),crop=[695,755,668][slab];
    const sx=-clamp((slim?1140:1024)*scale,dW*.5,2048*scale-dW*.5);
    const sy=-ph-crop*scale;
    ctx.drawImage(photo,0,0,2048,1152,sx,sy,2048*scale,1152*scale);
    const xp=[1367,1491,1440][slab];
    ctx.drawImage(photo,xp-15,510,9,350,sx+(xp-4.5)*scale,sy+510*scale,9*scale,350*scale);
    ctx.restore();
    const inc=1/(ratio*f),ds=cb*inc,dt=sb*inc;
    const l=limit-.09,fringe=.047;
    let p=0;
    for(let j=0;j<H;j++){
      const dv=((j+.5)/ratio-border-v0)/f,du=(.5/ratio-border-u0)/f;
      let s=du*cb+dv*sb,r=du*sb-dv*cb;
      for(let i=0;i<W;i++,p+=4,s+=ds,r+=dt){
        const vz=ca+s*sa;
        if(vz<.04)continue;
        const dx=r/vz,dy=(sa-s*ca)/vz;
        let x=X+dx*Z,y=dy*Z;
        if(y>limit+.16)continue;
        const k=min(392,max(0,129+y*grid|0))*nw+min(398,max(0,200+x*grid|0));
        const z=zmap[k];x-=dx*z;y-=dy*z;
        const ix=min(398.99,max(.01,200+x*grid)),iy=min(393.99,max(.01,129+y*grid));
        const ii=ix|0,jj=iy|0,K=jj*nw+ii,fx=ix-ii,fy=iy-jj;
        const q=(1-fy)*((1-fx)*light[K]+fx*light[K+1])+fy*((1-fx)*light[K+nw]+fx*light[K+nw+1]);
        const g=key[((x*532+4096)&511)+(((y*532+4096)&511)<<9)];
        const dirt=key[((x*143+4096)&511)+(((y*143+4096)&511)<<9)];
        const span=x-.125,arc=max(0,y-limit+3.14);
        const oval=1-span*span/8.56-arc*arc/7.57+dirt*.00057;
        const rough=clamp((.075-oval)*75),collar=clamp((.24-oval)*85);
        const rim=1-.135*collar-.246*rough;
        const tone=clamp(1.1-.019*(x*x+y*y),.72,1)*rim;
        const fuzz=g*(.83+rough*.68)+dirt*(.31+collar*.28);
        const e=(l-y-.084*span*span+.0016*g)/fringe;
        out[p]=(43+128*q+fuzz)*tone;
        out[p+1]=(70+106*q+fuzz*.92+collar*9)*tone;
        out[p+2]=(23+40*q+fuzz*.51)*tone;
        out[p+3]=clamp(e)*255
      }
    }
    tc.putImageData(data,0,0);ctx.drawImage(top,0,0)
  }
  function draw(c,t,gaze,stable=false){
    t=clamp(t);
    const best=stable||t===0||t===1||(house&&last===t);
    const pose=view(t);
    if(last!==t||best&&!full){paint(pose,best);last=t;full=best}
    const {ca,sa,cb,sb,f,u0,v0}=pose;
    const roll=gaze.roll,cr=cos(roll),sr=sin(roll);
    const U=u0+gaze.x,V=v0+gaze.y;
    const c1=cr*cb-sr*sb,s1=cr*sb+sr*cb;
    c.save();c.translate(U,V);c.rotate(roll);
    c.drawImage(plane,-border-u0,-border-v0,dW,dH);c.restore();
    function P(x,y,z=0){
      const a=x-X,b=y-Y,d=Z-z,m=f/max(.05,d*ca+b*sa);
      const s=d*sa-b*ca;
      return [U+m*(s*c1+a*s1),V+m*(s*s1-a*c1),m]
    }
    if(outline){
      pinFrame(P,w,h,roll,ease(.54,.99,t));
      P.gridMask=outline(P);
      P.gridBounds=outline.bounds;
      P.openGrid=ease(.24,.72,t);
    }
    return P
  }
  return {draw}
}
