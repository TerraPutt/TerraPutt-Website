// An elevated camera near the cup. Orthographic metres in the
// tangent plane keep the rim and the ball at the same relative scale.
import {golfBall} from './objects.js';
import {stroke,sample} from './stroke.js';
import {clamp,ease} from './fairway.js';
const plates=new Map();
const tau=Math.PI*2, pitch=.62, rise=Math.sqrt(1-pitch*pitch);
const width=900,height=540,unit=width/.388;
const rx=.054*unit,ry=rx*pitch;
function makePlate(sun){
  const plate=document.createElement('canvas');
  plate.width=width;plate.height=height;
  const c=plate.getContext('2d');
  const data=c.createImageData(width,height);
  let seed=37593;
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  // Short, mottled grain with a slight nap. Seed it once per light direction.
  let idx=0;
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=i/width,v=j/height;
    const g=(rand()+rand()-1)*30+6*Math.sin(19*v+6*u)+4*Math.cos(27*u+21*v)+5*Math.cos(39*v-12*u);
    const q=1-.3*(u-.5)**2-.34*(v-.51)**2+.13*sun*(u-.5);
    data.data[idx++]=(104+g)*q;
    data.data[idx++]=(131+g*.96)*q;
    data.data[idx++]=(42+g*.61)*q;
    data.data[idx++]=255
  }
  c.putImageData(data,0,0);
  for(const tone of ['#39490e73','#e2de787a','#abbd5c66','#61712a63']){
    c.beginPath();
    for(let j=0;j<19500;j++){
      const x=rand()*width,y=rand()*height;
      c.moveTo(x,y);c.lineTo(x-2+rand()*5,y-rand()*5)
    }
    c.lineWidth=1.24;c.strokeStyle=tone;c.stroke()
  }
  const grass=document.createElement('canvas');
  grass.width=width;grass.height=height;
  grass.getContext('2d').drawImage(plate,0,0);
  c.translate(width*.5,height*.56);
  function oval(x,y,a,b,col){
    c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fillStyle=col;c.fill()
  }
  const wall=c.createLinearGradient(0,-ry,0,ry);
  ['#8b9275','#f1efdc','#dad8bb','#9d9d79','#575939'].forEach((s,i)=>wall.addColorStop(i/4,s));
  c.save();c.shadowColor='#2c321798';c.shadowBlur=12;c.shadowOffsetY=3;
  oval(0,0,rx+5,ry+6,'#52441d');c.restore();
  oval(0,0,rx+1,ry+1,'#fff6de');
  oval(0,1,rx-3,ry-3,wall);
  c.clip();
  const inside=c.createLinearGradient(0,-ry,0,ry);
  inside.addColorStop(0,'#181f10');inside.addColorStop(.22,'#362d1d');inside.addColorStop(.64,'#100f08');inside.addColorStop(1,'#020402');
  oval(0,7,rx-3,ry-1,inside);
  for(let j=0;j<9600;j++){
    const x=rand()*2*rx-rx,y=rand()*ry-ry;
    c.fillStyle=rand()<.5?'#a7a26526':'#14130254';c.fillRect(x,y,1.8,2.2)
  }
  oval(0,58,rx-6,ry,wall);oval(0,67,rx-6,ry,'#3e4034');
  oval(0,79,rx-6,ry,'#13160f');oval(0,98,rx-6,ry,'#050902');
  return {grass,plate}
}
export function drawCupCam(c,s,ball,drop,slow){
  const {path,elapsed:t,w,h,sun}=s;
  const f=path.contact,L=s.hole.length;
  if(!f||t<f.t-.50||t>f.end+.43)return;
  const fade=s.example?1:ease(f.t-.50,f.t-.24,t)*(1-ease(f.end+.21,f.end+.43,t));
  if(fade<=0)return;
  const tall=w/h<.93;
  const W=s.example?w:Math.round(tall?Math.min(.65*w,.315*h):Math.min(.292*w,.34*h,365));
  const H=W*.60,X=s.example?0:tall?(w-W)*.5:Math.max(16,.041*w),Y=s.example?0:tall?h*.625-H*.34:h*.52-H*.5;
  const scale=W/width;
  const key=sun<0?-1:1;
  if(!plates.has(key))plates.set(key,makePlate(key));
  const frame=()=>{c.beginPath();c.roundRect(X,Y,W,H,Math.min(21,W*.061))};
  c.save();c.globalAlpha*=fade;
  c.save();c.shadowColor='#031e17a1';c.shadowBlur=25;c.shadowOffsetY=6;
  frame();c.fillStyle='#153726';c.fill();c.restore();
  frame();c.clip();
  // Aim along the actual approach instead of the original line of play.
  // Follow the skip on the ground plane, retaining true vertical lift.
  const V=.235,U=Math.sqrt(1-V*V),k=unit;
  const P=(x,y,z=0)=>{
    const dx=x*f.uy-(y-L)*f.ux,dy=x*f.ux+(y-L)*f.uy;
    return [(U*dy+V*dx)*k,(U*dx-V*dy)*k*pitch-z*k*rise,k]
  };
  const [dx,dy]=P(ball.x,ball.y);
  const pan=f.kind==='skip'?ease(f.t,f.t+.044,t):0;
  const panX=pan*(dx-248*Math.tanh(dx/248)),panY=pan*(dy-70*Math.tanh(dy/70));
  const {grass,plate}=plates.get(key);
  c.save();c.translate(X,Y);c.scale(scale,scale);c.translate(-panX,-panY);
  // Mirrored tiles meet pixel-for-pixel even when a long first hop
  // pans the lip out of frame. Only the central tile contains a cup.
  const ix=Math.floor(panX/width),iy=Math.floor(panY/height);
  for(let j=iy;j<=iy+1;j++)for(let i=ix;i<=ix+1;i++){
    if(i*width>=panX+width||j*height>=panY+height)continue;
    c.save();c.translate((i+(i&1))*width,(j+(j&1))*height);
    c.scale(i&1?-1:1,j&1?-1:1);
    c.drawImage(i===0&&j===0?plate:grass,-.45,-.45,width+.9,height+.9);c.restore()
  }
  c.translate(width*.5,height*.56);
  const under=ball.z-.041*drop;
  if(under<-.021){
    c.beginPath();c.ellipse(0,0,rx,ry,0,0,Math.PI);
    c.lineTo(-rx,-height);c.lineTo(rx,-height);c.closePath();c.clip()
  }
  golfBall(c,P,{sun,ground:()=>0},ball,drop);
  c.restore();
  const top=c.createLinearGradient(0,Y,0,Y+H*.29);
  top.addColorStop(0,'#041e15d9');top.addColorStop(1,'#051c1300');
  c.fillStyle=top;c.fillRect(X,Y,W,H*.4);
  const fs=clamp(W*.042,9,12),pad=fs*1.25,y=Y+fs*1.69;
  c.font='650 '+fs+'px system-ui,sans-serif';c.textBaseline='middle';
  c.beginPath();c.arc(X+pad,y,.29*fs,0,tau);c.fillStyle='#afffea';c.fill();
  c.letterSpacing='.8px';c.fillStyle='#fffbe9';c.textAlign='left';
  c.fillText('CUP CAM',X+pad+fs*.84,y);
  c.textAlign='right';c.fillText(slow?'0.2×':s.review?'REPLAY':'LIVE',X+W-pad,y);
  frame();c.strokeStyle='#faffd99e';c.lineWidth=2.1;c.stroke();
  c.restore()
}

// Isolated examples for the help panel. Real trajectories, never injected
// into a player's active shot, practice history or pace calibration.
export function cupExamples(help){
  const box=document.createElement('details');
  box.style.cssText='margin:.25em 0 1em;border:1px solid #eaffef38;border-radius:17px;background:#ffffff06';
  const head=document.createElement('summary');
  head.textContent='Cup cam examples';
  head.style.cssText='cursor:pointer;color:#afffe3;font-weight:550;padding:.78em 1em';
  box.append(head);
  const holder=document.createElement('section');
  holder.style.cssText='padding:0 .72em .8em';
  const screen=document.createElement('canvas');
  screen.width=720;screen.height=432;screen.style.cssText='display:block;width:100%;height:auto;border-radius:13px';
  const ctx=screen.getContext('2d');
  ctx.scale(2,2);
  const choices=document.createElement('section');
  choices.style.cssText='display:flex;gap:5px;margin:.62em 0';
  const caption=document.createElement('output');
  caption.style.cssText='display:block;font-size:.85em;line-height:1.35;color:#f6f1de;margin:0 .4em .16em';
  holder.append(screen,choices,caption);
  box.append(holder);
  help.querySelector('h2').after(box);
  const hole={length:2.55,height:()=>0};
  const game=[
    ['Lip-out',1,1.02,'The ball catches the right edge and curls back out.'],
    ['Skip',0,1.4,'The ball strikes the far lip and bounces clear.'],
    ['Rattle in',0,1.24,'The far wall takes just enough speed off the ball for it to drop.']
  ];
  let id=0,frame;
  const controls=game.map(([label],i)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=label;
    b.style.cssText='flex:1;min-height:2.5em;border:1px solid #dbffe056;border-radius:99px;font-size:.86em;font-weight:540;white-space:nowrap;justify-content:center';
    b.setAttribute('aria-label','Replay '+label.toLowerCase());
    choices.append(b);
    b.onclick=()=>play(i);
    return b
  });
  function play(i){
    cancelAnimationFrame(frame);id=i;
    controls.forEach((button,j)=>{
      button.setAttribute('aria-pressed',String(j===i));
      button.style.background=i===j?'#b2ffe4':'transparent';
      button.style.color=i===j?'#10251e':'#fffbe7'
    });
    const [label,angle,pace,explain]=game[i],path=stroke(hole,angle,pace),f=path.contact;
    caption.textContent=f.speed.toFixed(2)+' m/s at the rim. '+explain;
    screen.setAttribute('aria-label',label+'. '+explain);
    const start=performance.now(),from=f.t-.145/Math.max(.7,f.speed);
    const to=f.end+(path.made?.19:.12);
    function draw(ts){
      if(!box.open||help.hidden||!help.closest('dialog')?.open)return;
      const t=Math.min(to,from+(ts-start)*.0002);
      const s={w:360,h:216,sun:1,example:true,hole,path,elapsed:t};
      ctx.clearRect(0,0,360,216);
      drawCupCam(ctx,s,sample(path,t),path.made?ease(path.duration,path.duration+.15,t):0,true);
      if(t<to)frame=requestAnimationFrame(draw)
    }
    draw(start)
  }
  box.ontoggle=()=>{if(box.open)play(id);else cancelAnimationFrame(frame)};
  new MutationObserver(()=>{if(help.hidden)box.open=false}).observe(help,{attributes:true,attributeFilter:['hidden']})
}
