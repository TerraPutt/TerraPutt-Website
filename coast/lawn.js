import {views,createScene,softwareGreen} from './scene.js';
import {lies} from './lies.js';
import {sample} from './stroke.js';

const tau=Math.PI*2;
const ease=(a,b,x)=>{const q=Math.max(0,Math.min(1,(x-a)/(b-a)));return q*q*(3-2*q)};

// Invert the camera on the ground plane. Convert the simulator's local
// metres to the photographed lie, and use the inverse rotation to supply
// the same height field to the demo's light and displacement shader.
function layout(view,hole,lie) {
  const {cup,near,horizon,eye,focal,size:[width]}=view;
  const ground=(x,y)=>[(x-width*.5)*eye/(y-horizon),focal*eye/(y-horizon)];
  const [cx,cz]=ground(...cup),[nx,nz]=ground(...near),[bx,bz]=ground(...lie);
  const span=Math.hypot(cx-nx,cz-nz),co=(cx-nx)/span,si=(cz-nz)/span;
  const distance=Math.hypot(cx-bx,cz-bz),f=distance/hole.length;
  const dx=(cx-bx)/distance,dz=(cz-bz)/distance;
  return {
    height(x,y) {
      const a=x*3.5/.86,b=(y*5.5-3.3)*span/6.9;
      const gx=(a*si+b*co)/f,gz=(b*si-a*co)/f;
      return hole.height(gx*dz-gz*dx,hole.length+gx*dx+gz*dz);
    },
    screen(x,y) {
      const gx=bx+f*(x*dz+y*dx),gz=bz+f*(y*dz-x*dx);
      // At cup depth a 1.68 inch ball spans 1.68/4.25 of the measured
      // opening. The same pinhole projection scales it along its roll.
      const radius=view.cupWidth*.5*(1.68/4.25)*(cz/gz);
      return [width*.5+focal*gx/gz,horizon+focal*eye/gz,radius];
    }
  };
}

// A still plate for devices with WebGL disabled or a lost graphics context.
// Cover the photograph's ball and cast shadow just like the demo's puttPlate.
function stillPhoto(mount,img,view,w,h,scale,left,top,shape) {
  const layer=document.createElement('canvas');
  layer.width=w;layer.height=h;
  const ctx=layer.getContext('2d');
  ctx.setTransform(scale,0,0,scale,-left*scale,-top*scale);
  ctx.drawImage(img,0,0);
  if(view.photoBall) {
    const [x,y,r]=view.photoBall;
    ctx.save();
    ctx.beginPath();
    // Match the cast shadow's winding so the two cutouts form a union.
    ctx.arc(x,y,1.55*r,0,-tau,true);
    ctx.moveTo(x,y-.4*r);ctx.lineTo(x-6.3*r,y+2.65*r);
    ctx.lineTo(x-5.7*r,y+4.1*r);ctx.lineTo(x+1.1*r,y+.9*r);
    ctx.closePath();ctx.clip('nonzero');
    ctx.drawImage(img,1.7*r,3.1*r);ctx.restore();
  }
  const [x,y,fw,fh]=view.cloth;
  ctx.translate(x,y);ctx.scale(fw,fh);
  const flag=ctx.createLinearGradient(0,0,1,.18);
  for(const [a,color] of [[0,'#dad2bc'],[.27,'#fff5e0'],[.57,'#b8ac97'],[.86,'#fff5dc'],[1,'#e8d6af']])flag.addColorStop(a,color);
  ctx.fillStyle=flag;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(.38,-.08,.56,.35,.93,.23);
  ctx.lineTo(.95,1.07);ctx.bezierCurveTo(.59,1.22,.46,.83,0,.91);ctx.closePath();ctx.fill();
  layer.className='still-photo';
  mount.replaceChildren(layer);
  try{return softwareGreen(ctx,view,shape,scale,left,top)}
  catch{return null}
}

function ellipse(ctx,x,y,rx,ry,color,turn=0){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx,ry,turn,0,tau);ctx.fill();
}

function ball(ctx,x,y,r,travel,drop,castX,z=0){
  if(drop>=1)return;
  ctx.save();ctx.translate(x,y);
  ctx.scale(r,r);ctx.globalAlpha=1-drop;
  // Change the ball's height in projected radii. Its contact shadow stays
  // on the green while the cast shadow separates from an airborne ball.
  const lift=z/.02135,air=Math.max(0,lift),dip=Math.max(0,-lift);
  const length=Math.hypot(castX,2.5);
  ctx.save();
  ctx.globalAlpha*=Math.max(0,1-dip)/(1+air*.55);
  ctx.translate(castX*air*.45,2.5*air*.45);
  ctx.rotate(Math.atan2(2.5,castX));ctx.scale(length*.62,.76);
  const pen=ctx.createRadialGradient(.8,0,0,.8,0,1.07);
  pen.addColorStop(0,'#1219009c');pen.addColorStop(.7,'#1b22077f');pen.addColorStop(1,'#1b240800');
  ellipse(ctx,.8,0,1.08,1.08,pen);ctx.restore();
  ctx.save();ctx.globalAlpha*=Math.max(0,1-air*2-dip);
  ellipse(ctx,0,0,.94,.38,'#0b1600ae');ctx.restore();
  if(dip>0||drop>0){
    ctx.beginPath();ctx.rect(-2,-3,4,3.3);ctx.clip();
  }
  ctx.translate(0,-.88*(1+lift)+drop*1.1);
  const sun=castX>0?-1:1;
  const white=ctx.createRadialGradient(.44*sun,-.64,.05,.15*sun,-.22,1.24);
  white.addColorStop(0,'white');white.addColorStop(.4,'#fffdf1');white.addColorStop(.78,'#c9cabe');white.addColorStop(1,'#747865');
  ctx.shadowColor='#182108ae';ctx.shadowBlur=.35*r;
  ellipse(ctx,0,0,1,1,white);ctx.shadowBlur=0;ctx.clip();
  if(r>8)for(let k=-4;k<5;k++)for(let j=0;j<24;j++){
    const u=k*.205,s=Math.sqrt(1-u*u),a=j*tau/24+travel+k*.12;
    if(Math.cos(a)<0)continue;
    const v=s*Math.sin(a);ellipse(ctx,u,v,.072*s,.057*Math.cos(a),'#3d515620');ellipse(ctx,u,v+.052,.051*s,.024,'#ffffff55');
  }
  ctx.restore();
}

export async function green(canvas,photos,headset=false) {
  const ctx=canvas.getContext('2d'),mount=canvas.parentElement.querySelector('.nine-photo');
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  const images={};
  await Promise.all(Object.keys(photos).map(async place=>{
    const img=new Image();
    img.src=photos[place];
    await img.decode();
    images[place]=img;
  }));
  let hole,w=0,h=0,project,unit,view,scene,place,frame,lastInputs,software;
  let visible=false,seconds=0,previous=0,request=0;
  let amount=1,ink=0,motion=null,stamp=0,profileScale=0;
  const modal=document.querySelector('dialog');
  const panel=canvas.parentElement,repeat=panel.querySelector('[data-role=slope]');
  const graph=repeat?.querySelector('canvas'),pen=graph?.getContext('2d');
  const replayText=repeat?.querySelector('span');
  const lens=document.getElementById('lens');
  function slopeLabel(state){
    if(panel.dataset.surface===state)return;
    panel.dataset.surface=state;
    replayText.textContent=state==='settled'?'Replay slope':state==='flat'?'Flat':state==='lowering'?'Leveling…':'Shaping…';
    repeat.setAttribute('aria-label',state==='settled'?'Replay slope':'Skip slope preview');
  }
  // An enlarged profile gives subtle breaks a readable silhouette even on
  // a phone. It samples the shot's surface, including changes of direction.
  function profile(){
    if(headset)return;
    pen.clearRect(0,0,216,112);
    pen.strokeStyle='#ffedc6';pen.lineWidth=2.45;pen.lineJoin='round';
    pen.beginPath();
    for(let i=0;i<=18;i++){
      for(let j=0;j<=32;j++){
        const x=i<8?j/16-1:(i-8)/5-1;
        const y=i<8?i/3.5-1:j/16-1;
        const z=hole.height(x*1.42,hole.length*(y+1)*.5);
        const a=108+y*65+x*34,b=56-y*23+x*16-z*amount*profileScale;
        if(!j)pen.moveTo(a,b);else pen.lineTo(a,b);
      }
    }
    pen.stroke();
  }
  function paintSurface(){
    const lines=headset?guideMesh:ink;
    if(scene)scene.draw(seconds,amount,lines);
    else software?.draw(amount,lines);
  }
  function sync(){
    paintSurface();
    profile();
    if(lastInputs)draw(...lastInputs);
  }
  function settle(){
    if(!motion)return;
    motion=null;amount=1;ink=0;
    slopeLabel('settled');
    sync();
  }
  function begin(replay=false){
    stamp=0;
    if(still.matches&&!replay){
      motion=null;amount=1;ink=0;
      slopeLabel('settled');
    }else{
      motion={ms:0,rewind:replay?420:0};
      amount=replay?1:0;ink=0;
      slopeLabel(replay?'lowering':'flat');
    }
  }
  function tick(now) {
    if(stamp)motion.ms+=Math.min(220,now-stamp);
    stamp=now;
    const t=motion.ms-motion.rewind;
    if(t>=2630){settle();return;}
    // Keep the first few frames flat, lift in one motion, and hold the
    // reading briefly before fading back to the clean photographic green.
    amount=t<0?1-ease(-420,0,t):ease(380,1780,t);
    ink=ease(motion.rewind?-420:0,300,t)*(1-ease(2090,2630,t));
    slopeLabel(t<0?'lowering':t<380?'flat':'lifting');
    sync();
  }
  function active(){
    return visible&&!document.hidden&&!modal.open&&(headset?lens.open:!lens.open);
  }
  let previewStart=0;
  const showing=()=>lastInputs?.[1]&&!lastInputs[2]&&!headset;
  function schedule() {
    if(!request && active() && (motion || ((scene||showing())&&!still.matches)))
      request=requestAnimationFrame(animate);
  }
  function animate(now) {
    request=0;
    if(!active()){stamp=0;return;}
    if(now-previous>=(motion?15:40)) {
      if(!still.matches)seconds+=Math.min(.1,(now-previous)/1000);
      if(motion)tick(now);
      else if(!still.matches){
        if(scene)paintSurface();
        if(showing())draw(...lastInputs);
      }
      previous=now;
    }
    schedule();
  }
  // Wait for the playing surface to scroll into view. Preloading the
  // module or moving past the heading shouldn't consume the transition.
  const puttingArea=document.createElement('span');
  puttingArea.setAttribute('aria-hidden','true');
  puttingArea.style.cssText='position:absolute;inset:69% 0 6%;pointer-events:none';
  panel.append(puttingArea);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting&&entry.intersectionRatio>=.69;
    stamp=0;schedule();
  },{threshold:[0,.69]}).observe(puttingArea);
  still.addEventListener('change',()=>{if(still.matches)settle();else schedule()});
  document.addEventListener('visibilitychange',()=>{stamp=0;schedule()});
  modal.addEventListener('close',()=>{stamp=0;schedule()});
  lens.addEventListener('close',()=>{stamp=0;schedule()});
  function replay(){
    begin(true);sync();schedule();
  }
  function fallback(){
    scene=null;
    software=stillPhoto(mount,images[place],view,w,h,...frame);
    sync();schedule();
  }
  function prepare(current,index,next) {
    const box=canvas.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const dpr=Math.min(Math.max(1.65,window.devicePixelRatio),2.5,1580/box.width);
    const width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
    const changed=w!==width||h!==height;
    if(!changed && hole===current&&next===place)return;
    const moved=hole!==current||next!==place;
    hole=current;
    if(moved&&!headset){
      // Limit the miniature's vertical excursion so the steepest break
      // never turns the wireframe edge-on. The actual mesh stays in metres.
      let peak=.009;
      for(let j=0;j<=12;j++)for(const x of [-1.42,1.42]){
        peak=Math.max(peak,Math.abs(hole.height(x,hole.length*j/12)));
      }
      profileScale=14.5/peak;
      begin();
    }
    w=width;h=height;unit=w/box.width;
    if(changed){canvas.width=w;canvas.height=h;}
    const lie=lies[next][index];
    view=views[next];
    const shape=layout(view,hole,lie);
    // Frame a three-quarter view with room beyond the hole for the widest
    // playable miss. Never crop the top of the flag or stretch the WebP.
    const [sx,sy]=lie, [px]=view.cup,[iw,ih]=view.size;
    const clamp=(a,b,v)=>Math.max(a,Math.min(b,v));
    const toLeft=view.shadowX<0;
    const room=toLeft?366:354;
    const crop=headset?Math.min(lie[2],715):lie[2];
    const fw=Math.min(iw,Math.max(crop*w/h,(px-sx+room)/(toLeft?.805:.89)));
    const fh=Math.min(ih,fw*h/w),scale=h/fh;
    const left=clamp(0,iw-w/scale, Math.max(px+room-w/scale,(px+sx)*.5-w/scale*(toLeft?.516:.47)));
    const clearance=Math.max((headset?.165:.234)*fh,(headset?60:96)*unit/scale);
    const top=clamp(0,ih-fh,Math.min(sy-(headset?.815:.888)*fh,view.cloth[1]-clearance));
    frame=[scale,left,top,shape];
    lastInputs=null;
    if(next!==place) {
      place=next;
      const prior=scene;
      const holder=document.createElement('div');
      holder.dataset.place=place;
      scene=null;
      try {
        scene=createScene(holder,images[place],place,shape,true);
      } catch { /* The still version keeps the round playable. */ }
      if(scene) {
        holder.addEventListener('lost',()=>{if(holder.isConnected)fallback()},{once:true});
        mount.replaceChildren(holder);
      }
      prior?.destroy();
    } else if(moved)scene?.select(shape,1);
    if(scene) {
      scene.viewport(w,h,1690000);
      scene.camera(iw*scale/w,ih*scale/h,-left*scale/w,-top*scale/h);
      software=null;
      sync();
      schedule();
    } else fallback();
    project=(x,y)=>{
      const [u,v,radius]=shape.screen(x,y);
      const z=amount*(scene?.lift(u,v)??software?.lift(u,v)??0);
      return [(u-left)*scale,(v-top-z)*scale,radius*scale,u];
    };
  }
  // Sample the local fall line at a few points between the ball and the
  // cup. A reversing break changes direction naturally along the route.
  function downhill(){
    const opacity=ink*ease(.08,.52,amount);
    if(opacity<.01)return;
    const t=(motion.ms-motion.rewind)/1000;
    const start=project(0,0),end=project(0,hole.length);
    const span=Math.hypot(end[0]-start[0],end[1]-start[1]);
    const n=span/unit>190?4:3;
    const size=unit*Math.min(1.5,Math.max(.77,w/unit/630));
    for(let i=0;i<n;i++){
      const f=.18+.65*i/(n-1),y=hole.length*f;
      const dx=hole.height(-.01,y)-hole.height(.01,y);
      const dy=hole.height(0,y-.01)-hole.height(0,y+.01);
      const g=Math.hypot(dx,dy);
      if(g<.00004)continue;
      const a=project(0,y),b=project(.18*dx/g,y+.18*dy/g);
      const rotation=Math.atan2(b[1]-a[1],b[0]-a[0]);
      const u=ease(.58,2.42,t);
      ctx.save();
      ctx.translate(a[0],a[1]);ctx.rotate(rotation);ctx.scale(size,size);
      ctx.translate((u-.5)*15,0);
      ctx.globalAlpha=opacity*.95*ease(.00004,.00019,g);
      ctx.beginPath();ctx.moveTo(-10,0);ctx.lineTo(10,0);
      ctx.moveTo(4,-4.5);ctx.lineTo(10,0);ctx.lineTo(4,4.5);
      ctx.lineWidth=3.9;ctx.strokeStyle='#0f210d85';ctx.stroke();
      ctx.lineWidth=1.85;ctx.strokeStyle='#fff8dc';ctx.stroke();
      ctx.restore();
    }
  }
  // Sample by simulation time, never distance along the line. The marker
  // naturally accelerates and slows with the contour and ground friction.
  function readPace(point,ghost){
    const {x:gx,y:gy,z=0,v}=point;
    const [px,base,r]=project(gx,gy);
    const py=base-.88*r*z/.02135;
    const mint=ghost?'#aaffde':'#fff3c5';
    const font=Math.max(11,Math.min(18,w/unit/51));
    const size=font*unit,half=size*2.66;
    const x=Math.max(half+7*unit,Math.min(w-half-7*unit,px-size*1.38));
    const y=py-r-size*2.62;
    ctx.save();
    ctx.beginPath();ctx.moveTo(px,py-r*2.3);ctx.lineTo(x,y+size*.86);
    ctx.strokeStyle=mint;ctx.lineWidth=1.12*unit;ctx.stroke();
    if(ghost){
      const radius=Math.max(r,unit*3.1);
      ellipse(ctx,px,py-r,radius*1.82,radius*1.82,'#09291fb8');
      ellipse(ctx,px,py-r,radius*1.3,radius*1.3,mint);
    }
    ctx.beginPath();ctx.roundRect(x-half,y-size*.88,2*half,size*1.76,size);
    ctx.fillStyle='#10251df0';ctx.fill();ctx.strokeStyle=mint+'b0';ctx.lineWidth=unit*.91;ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='550 '+size+'px system-ui,sans-serif';
    ctx.fillStyle=mint;ctx.fillText(v.toFixed(2)+' m/s',x,y+size*.03);ctx.restore();
  }
  function draw(angle,guide,path,elapsed,done) {
    if(!project)return;
    const L=hole.length;
    if(guide&&!showing())previewStart=seconds;
    lastInputs=[angle,guide,path,elapsed,done];
    ctx.clearRect(0,0,w,h);
    ctx.lineCap='round';ctx.lineJoin='round';
    if(motion)downhill();
    const thin=Math.min(1,Math.max(.67,w/unit/660));
    function stroke(points,color,weight,dash=[],tail=null) {
      ctx.save();ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=unit*weight;
      ctx.lineWidth*=thin;
      ctx.setLineDash(dash.map(v=>v*unit*thin));
      for(const v of points){
        if(tail&&v.t>=tail.t)break;
        const [x,y]=project(v.x,v.y);ctx.lineTo(x,y)
      }
      if(tail){const [x,y]=project(tail.x,tail.y);ctx.lineTo(x,y)}
      ctx.shadowColor='#18280cde';ctx.shadowBlur=1.6*unit;ctx.shadowOffsetY=.65*unit;ctx.stroke();
      ctx.restore();
    }
    function target(deg,color) {
      const a=Math.tan(deg*Math.PI/180);
      const q=project(a*L,L);
      ctx.beginPath();ctx.arc(q[0],q[1],unit*5.6*thin,0,tau);
      ctx.lineWidth=unit*3*thin;ctx.strokeStyle='#1b220d85';ctx.stroke();
      ctx.lineWidth=unit*1.45*thin;ctx.strokeStyle=color;ctx.stroke();
    }
    ctx.globalAlpha=motion?Math.max(0,1-ink*1.4)*amount:1;
    if(guide){
      stroke(guide.points,'#16301166',4.3);
      stroke(guide.points,'#aaffde',3.25);
      target(hole.ideal,'#aaffde');
    }
    let pt={x:0,y:0},drop=0;
    if(path) {
      pt=sample(path,elapsed);
      stroke(path.points,path.made?'#fffcde':'#ffffffcd',1.65,[],pt);
      if(path.made)drop=done?1:ease(path.duration,path.duration+.18,elapsed);
    } else {
      const a=Math.tan(angle*Math.PI/180);
      const dots=Array.from({length:33},(_,i)=>({x:a*L*i/32,y:L*i/32}));
      stroke(dots,'#18270878',3.3,[.85,5.2]);
      stroke(dots,'#fffef0',2.05,[.85,5.2]);
      target(angle,'#fffef0');
    }
    ctx.globalAlpha=1;
    const [x,y,r,px]=project(pt.x,pt.y);
    ball(ctx,x,y,r,pt.y/.02135,drop,view.shadowX+.002*(px-view.cup[0]),pt.z);
    if(!motion&&showing()){
      const duration=guide.contact?.t??guide.duration;
      const t=still.matches?.41*duration:(seconds-previewStart)%(duration+.72)-.31;
      readPace(sample(guide,Math.min(duration,t)),true);
      schedule();
    }else if(!headset&&path&&!done&&elapsed<path.duration)readPace(pt,false);
  }
  let guideMesh=0;
  function overlay(renderer,mesh) {
    if(!project)return;
    if(guideMesh!==mesh){guideMesh=mesh;paintSurface()}
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.scale(unit,unit);
    const locate=(x,y)=>project(x,y).slice(0,3).map(a=>a/unit);
    const renderBall=(p,drop=0)=>{
      const [x,y,r,u]=project(p.x,p.y);
      ball(ctx,x/unit,y/unit,r/unit,p.y/.02135,drop,view.shadowX+.002*(u-view.cup[0]),p.z);
    };
    renderer(ctx,locate,renderBall,w/unit,h/unit);
    ctx.restore();
  }
  return {prepare,draw,settle,replay,playing:()=>!!motion,overlay};
}
