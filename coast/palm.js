// An articulated right hand, modelled in millimetres. The local X axis
// points towards the thumb, Y along the fingers and Z out of the palm.
// Wrist roll exposes either the palm or the knuckles to the eye.
const {sin,cos,PI,min,max,hypot,sqrt}=Math;
const clamp=(v,a=0,b=1)=>min(b,max(a,v));
const smooth=t=>(t=clamp(t),t*t*(3-2*t));
const mix=(a,b,t)=>a+(b-a)*t;
const normalize=a=>{const m=hypot(...a)||1;return a.map(x=>x/m)};
const cache=new Map();
const cx=152,cy=213,width=268,height=305,L=176;

function hand(turn,sun,scale) {
  const image=document.createElement('canvas'), W=image.width=width*scale,H=image.height=height*scale;
  const ctx=image.getContext('2d'),pixels=ctx.createImageData(W,H);
  const depth=new Float32Array(W*H).fill(-500);
  const u=max(turn,0),d=max(-turn,0),neutral=1-u-d;
  const roll=turn*1.52+.032,tilt=.27-.11*u+.09*d,yaw=.25+.04*u-.055*d;
  const st=sin(tilt),ct=cos(tilt),sr=sin(roll),cr=cos(roll),sy=sin(yaw),ky=cos(yaw);
  const project=([x,y,z])=>{
    const X=x*sr-z*cr,D=x*cr+z*sr,Y=y*ct+D*st,Z=D*ct-y*st,f=1080/(1080-Z);
    return [(cx+(X*ky-Y*sy)*f)*scale,(cy-(X*sy+Y*ky)*f)*scale,Z*scale];
  };
  // Project the visible shell into a small depth buffer. Deriving the
  // normal from this field blends the thumb pad, web and palm where they meet.
  function tri(a,b,c){
    const x=a[0],y=a[1],z=a[2],dx=b[0]-x,dy=b[1]-y,ex=c[0]-x,ey=c[1]-y;
    const area=dx*ey-dy*ex;
    if(Math.abs(area)<.00005)return;
    const minX=max(0,Math.ceil(min(x,b[0],c[0]))),maxX=min(W-1,Math.floor(max(x,b[0],c[0])));
    const minY=max(0,Math.ceil(min(y,b[1],c[1]))),maxY=min(H-1,Math.floor(max(y,b[1],c[1])));
    const ix=ey/area,iy=-ex/area,jx=-dy/area,jy=dx/area;
    for(let j=minY;j<=maxY;j++){
      let p=(minX-x)*ix+(j-y)*iy,q=(minX-x)*jx+(j-y)*jy;
      for(let i=minX,k=j*W+minX;i<=maxX;i++,k++,p+=ix,q+=jx){
        if(p<-.0003||q<-.0003||p+q>1.0003)continue;
        const value=z+p*(b[2]-z)+q*(c[2]-z);
        if(depth[k]<value)depth[k]=value;
      }
    }
  }
  // Sweep elliptical cross-sections perpendicular to the bone. The palm
  // instead uses transverse rings so its radial side can taper independently.
  function shell(rings,flat=false) {
    let last;
    const sides=flat?72:40;
    for(let j=0;j<rings.length;j++){
      const [x,y,z,a,b]=rings[j],next=rings[min(j+1,rings.length-1)],prev=rings[max(j-1,0)];
      const [vx,vy,vz]=flat?[0,1,0]:normalize([next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]]);
      const [rx,ry]=normalize([vy,-vx]);
      const nx=ry*vz,ny=-rx*vz,nz=rx*vy-ry*vx;
      const row=[];
      for(let i=0;i<sides;i++){
        const angle=i*PI*2/sides,S=a*cos(angle),T=b*sin(angle);
        row.push(project([x+rx*S+nx*T,y+ry*S+ny*T,z+nz*T]));
      }
      if(last)for(let i=0;i<sides;i++){
        const n=(i+1)%sides;
        tri(last[i],last[n],row[i]);tri(row[i],last[n],row[n]);
      }
      last=row;
    }
  }
  shell([[0,-80,-3,39,27],[0,-52,-2,34,22],[0,-24,-1,29,18],[0,-8,0,27,16.8],
    [0,0,0,27.7,16],[.3,11,.7,30,16.4],[1,24,1.2,34,16.7],[1.2,42,0,37,16.4],
    [.5,56,-1,38,15.6],[0,68,-.7,39,14.3],[0,77,0,39,13.2],
    [.4,82,0,38.6,12.7],[3,88,.1,35.2,11.9],[5.5,93,.1,31,9.6],
    [5,96,.1,28,7.3],[5,99,0,21,4.5],[5,100,0,16,.1]],true);
  shell([[13,3,7,2,.1],[14,12,8,13,11],[14,26,8.6,20,14.6],[16,39,8.7,20,14],
    [20,50,7,16,11],[23,58,6,10,6],[25,64,5,2,.2]],true);
  shell([[-16,4,6,1,.2],[-17,12,6,10,8],[-21,36,6,14,11.5],[-23,58,6,13,10],[-25,75,5,8,7],[-25,83,4,3,.2]],true);
  const nails=[],creases=[];
  function digit(origin,links,spread,bends,rad,isThumb=false){
    let p=origin;const rings=[[...p,rad*1.06,rad*1.01]];
    for(let j=0;j<links.length;j++){
      const len=links[j],bend=bends[j],az=spread*(1-j*.09),ca=cos(az),sa=sin(az);
      const forward=[sa*cos(bend),ca*cos(bend),sin(bend)];
      const side=[ca,-sa,0],pad=[-sa*sin(bend),-ca*sin(bend),cos(bend)];
      const pt=(l,w=0,h=0)=>p.map((a,i)=>a+l*forward[i]+w*side[i]+h*pad[i]);
      const tip=j===links.length-1,R=rad*(1-j*.09);
      if(j)creases.push([pt(0),side,pad,R]);
      if(tip){
        const r=R*.89;
        nails.push([pt(len-r-3),side,pad,forward,r,isThumb]);
        for(const [offset,m] of [[0,.96],[.25,.91],[.46,.93],[.68,.9],[.84,.79],[.94,.57],[.985,.3],[1,.025]])
          rings.push([...pt(len*offset,0,.9*offset),R*m,R*m*1.03]);
      }else{
        for(const [offset,m] of [[.1,1.04],[.26,1],[.64,.939],[.87,.946],[1,.98]])
          rings.push([...pt(len*offset),R*m,R*m*.98]);
      }
      p=pt(len);
    }
    shell(rings)
  }
  // The little and ring fingers curl first as the hand relaxes into neutral.
  for(const [x,y,z,a,b,c,spread,r,k] of [
    [-28.2,75,4,36,18,22,-.20,8.45,1],[-10.1,84,0,41,23,24,-.081,9.4,.66],
    [9,87,-.65,44,24,25,.044,9.84,.3],[27.4,82,1.6,41,22,24,.159,9.59,0]
  ]){
    const curl=.23*neutral+.12*u+.013*d;
    digit([x,y,z],[a,b,c],spread*(.80+.57*u+.27*d),[
      -.044+.075*k+curl*.48,.02+.086*k+curl*(1.33+k),.074+.14*k+curl*(1.82+1.42*k)],r)
  }
  digit([20,22,9],[28,24,24],.68+.21*u+.14*d,[.31+.13*neutral,.21+.22*neutral,.02+.13*neutral],12.3,true);
  // Smooth small depth variations around knuckles while preserving gaps between fingers.
  const tmp=depth.slice();
  const spread=1;
  for(const axis of [1,W]){
    const read=axis===1?depth:tmp,write=axis===1?tmp:depth;
    for(let i=0;i<depth.length;i++){
      const z=read[i];if(z<=-499)continue;
      let total=z*5,n=5;
      for(let j=-2;j<=2;j++)if(j){
        const k=i+axis*spread*j,h=read[k];if(Math.abs(h-z)>8*scale)continue;
        const w=5-2*Math.abs(j);total+=h*w;n+=w;
      }
      write[i]=total/n;
    }
  }
  const out=pixels.data;
  for(let i=0;i<depth.length;i++){
    const z=depth[i];if(z<=-499)continue;
    const x=i%W/scale-cx,y=cy-Math.floor(i/W)/scale,idx=4*i;
    const l=depth[i-1],r=depth[i+1],t=depth[i-W],b=depth[i+W];
    const border=min(l,r,t,b)<-499;
    const dx=clamp((l-r)*.5,-5,5),dy=clamp((t-b)*.5,-5,5),nz=1/sqrt(1+dx*dx+dy*dy);
    const lit=clamp((dx*.44*sun-dy*.49+.72)*nz,.01,1);
    const outline=min(depth[i-2*scale],depth[i+2*scale],depth[i-2*scale*W],depth[i+2*scale*W])<-499;
    const rim=border?1:max(outline?.4:0,(1-nz)**1.35);
    const ao=clamp((l+r+t+b-4*z)*.39);
    const sparkle=lit**9;
    const tip=smooth((y-44)/111);
    const sheen=.4*lit+.245*sparkle-.32*ao+.192*tip+.033*u;
    out[idx]=46+201*sheen+164*rim;out[idx+1]=154+142*sheen+111*rim;out[idx+2]=147+131*sheen+82*rim;
    out[idx+3]=(180+58*sheen+81*rim)*smooth((y+64)/59);
  }
  ctx.putImageData(pixels,0,0);
  ctx.save();ctx.scale(scale,scale);ctx.globalCompositeOperation='source-atop';
  function trace(points,color,line=1,fill=false){
    ctx.beginPath();
    let prev;
    for(const p of points){
      const [x,y]=project(p).map(i=>i/scale);
      if(prev)ctx.quadraticCurveTo(prev[0],prev[1],(prev[0]+x)/2,(prev[1]+y)/2);
      else ctx.moveTo(x,y);
      prev=[x,y]
    }
    ctx.lineTo(...prev);
    ctx.lineWidth=line;ctx.strokeStyle=color;ctx.lineJoin=ctx.lineCap='round';
    if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    ctx.stroke()
  }
  const alpha=smooth((Math.abs(turn)-.33)/.47);
  ctx.globalAlpha=alpha;
  if(turn<0){
    for(const [p,s,n,f,r,thumb] of nails){
      const outline=[];
      for(let j=0;j<=20;j++){
        const a=j*PI/10,X=cos(a),Y=sin(a);
        const w=Math.sign(X)*Math.abs(X)**.7*r*.7,h=Math.sign(Y)*Math.abs(Y)**.7*r*.86;
        outline.push(p.map((x,i)=>x+s[i]*w+h*f[i]-n[i]*r*(.91-.16*X*X)));
      }
      trace(outline,'#d7fff0a0',.68,'#eafff353');
      trace(outline.slice(2,9),'#f3fff2ae',1.2);
    }
    for(const [x,y] of [[-26,78],[-10,85],[9,89],[27,82]]){
      trace([[x*.4,15,-14],[x*.65,34,-14],[x*.88,56,-14],[x,y-8,-12]],'#dbffee51',1.1);
      trace([[x-4,y-1,-11],[x,y-2,-11],[x+4,y,-11]],'#11635668',.85);
    }
  }else{
    for(const p of [
      [[27,70,12],[13,67,14],[4,59,15],[-.3,48,16],[-3,36,16],[-3,23,16],[0,11,16]],
      [[24,68,12],[11,64,13],[-2,59,14],[-13,57,15],[-28,56,14]],
      [[-32,68,12],[-22,71,13],[-11,73,13],[1,75,13],[13,80,13]],
      [[-20,3,10],[-5,2,16],[9,3,15],[20,4,12]]]){
      trace(p,'#0a5d5163',1.04);trace(p.map(([x,y,z])=>[x,y+1,z]),'#e1fff27b',.7);
    }
  }
  for(const [p,s,n,r] of creases){
    const pts=[-.54,-.2,.12,.56].map(t=>p.map((x,i)=>x+r*t*s[i]+Math.sign(turn)*n[i]*r*(1-t*t*.5)));
    trace(pts,'#0c5c514f',.9);
  }
  ctx.restore();
  return image;
}

export function drawPalm(ctx,{x,y,size,turn=0,time=0,opacity=1,sun=1}) {
  if(!(size>0)||opacity<=0)return;
  const key=Math.round(clamp(turn,-1,1)*24),side=sun<0?-1:1,hi=key===0||Math.abs(key)===24;
  const id=side+':'+key;
  let sprite=cache.get(id);
  if(!sprite){
    sprite=hand(key/24,side,hi?2:1);
    if(cache.size>20)for(const k of cache.keys()){
      if(!['0','24','-24'].includes(k.split(':')[1])){cache.delete(k);break}
    }
    cache.set(id,sprite)
  }
  const unit=size/L;
  ctx.save();ctx.translate(x,y);ctx.globalAlpha*=clamp(opacity);
  ctx.shadowColor='#7bfbe834';ctx.shadowBlur=min(16,size*.085);
  ctx.drawImage(sprite,-cx*unit,-cy*unit,width*unit,height*unit);
  ctx.restore();
}
