import {stroke} from './stroke.js';

// Metres. The zero-height plane is halfway through the four-inch travel.
const cap=.05079,rim=.017,grid=16,nx=385,ny=321,ox=192,oy=96;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Ease into each end stop. A held gesture has the same effect as a series
// of short gestures with the same total travel, including near the limit.
function raise(z,delta){
  const threshold=cap-rim;
  if(z+delta<=threshold)return z+delta;
  if(z<threshold){delta-=threshold-z;z=threshold}
  return cap-(cap-z)*Math.exp(-delta/rim);
}

export function createShape(baseHole){
  const origin=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)
    origin[j*nx+i]=baseHole.height((i-ox)/grid,(j-oy)/grid);
  // Interpolate only the changes so the ground outside the brush stays
  // exactly as it was. Cubic B-splines keep the joins between dabs smooth.
  const values=new Float32Array(origin.length),history=[];
  let dirty=false;
  const row=(i,a,b,c,d)=>a*values[i]+b*values[i+1]+c*values[i+2]+d*values[i+3];
  function height(x,y){
    const u=x*grid+ox,v=y*grid+oy,start=baseHole.height(x,y);
    if(!dirty||u<1||u>=nx-2||v<1||v>=ny-2)return start;
    const i=u|0,j=v|0,s=u-i,t=v-j,m=(j-1)*nx+i-1;
    const a=(1-s)**3,b=4+s*s*(3*s-6),c=1+s*(3+s*(3-3*s)),d=s*s*s;
    const delta=((1-t)**3*row(m,a,b,c,d)+(4+t*t*(3*t-6))*row(m+nx,a,b,c,d)
      +(1+t*(3+t*(3-3*t)))*row(m+2*nx,a,b,c,d)+t*t*t*row(m+3*nx,a,b,c,d))/36;
    return clamp(start+delta,-cap,cap);
  }
  const hole={...baseHole,label:'Custom break',height,targetPace:1,unsolved:false};
  function checkpoint(){
    if(history.length>=32)history.shift();
    history.push({snapshot:values.slice(),dirty});
  }
  function dab(x,y,metres=.0127){
    if(!Number.isFinite(x+y+metres)||!metres)return 0;
    const before=height(x,y),sx=x*grid+ox,sy=y*grid+oy;
    const left=Math.max(2,Math.ceil(sx-grid)),right=Math.min(nx-3,Math.floor(sx+grid));
    const front=Math.max(2,Math.ceil(sy-grid)),back=Math.min(ny-3,Math.floor(sy+grid));
    const dir=Math.sign(metres),size=Math.abs(metres);
    for(let j=front;j<=back;j++)for(let i=left;i<=right;i++){
      const r=1-((sx-i)**2+(sy-j)**2)/(grid*grid);
      if(r<=0)continue;
      const k=j*nx+i;
      values[k]=dir*raise(dir*(origin[k]+values[k]),size*r*r*r)-origin[k];
      dirty=true;
    }
    return height(x,y)-before;
  }
  function undo(){
    const state=history.pop();if(!state)return false;
    values.set(state.snapshot);dirty=state.dirty;return true;
  }
  function reset(){
    if(!dirty)return false;
    checkpoint();values.fill(0);dirty=false;return true;
  }
  function solve(){
    if(!dirty){hole.ideal=baseHole.ideal;hole.targetPace=1;hole.unsolved=false}
    else fitGuide(hole);
    return hole;
  }
  return {hole,dab,checkpoint,undo,reset,canUndo:()=>!!history.length,changed:()=>dirty,solve};
}

// Use the actual stroke integrator for every trial. The final resting
// position is useful for feedback but a ball can break again past the cup,
// so aim corrections use the lateral error as it crosses the hole instead.
function fitGuide(hole){
  const length=hole.length;
  let best=Infinity,choice=hole.ideal,target=1;
  function test(a,p){
    const trial=stroke(hole,a,p);
    if(trial.miss<best){best=trial.miss;choice=a;target=p}
    if(trial.made)return 0;
    // A lip-out can finish on the opposite side. Solve from the incoming
    // line, before the rim turns the ball or a skip changes the direction.
    if(trial.contact)return trial.contact.offset||1e-10;
    const pts=trial.points;
    let q=pts[0];
    for(let i=1;i<pts.length;i++){
      const b=pts[i];
      if(b.y>=length){
        const x=q.x+(b.x-q.x)*(length-q.y)/(b.y-q.y);
        return x||1e-10;
      }
      if(b.y>q.y)q=b;
    }
    return q.x||1e-10;
  }
  function search(p){
    let lo=-22,hi=22;
    let a=p===1||Math.abs(choice)<14?clamp(choice,lo,hi):0;
    for(let i=0;i<12;i++){
      const error=test(a,p);
      if(error===0)return true;
      if(error<0)lo=a;else hi=a;
      if(hi-lo<.018){
        if(hi===22||lo===-22)return test(hi===22?hi:lo,p)===0;
        break;
      }
      const corrected=a-error*(180/Math.PI)/length;
      a=i<2&&corrected>lo+.04&&corrected<hi-.04?corrected:(lo+hi)*.5;
    }
    return false;
  }
  // Start with the nominal speed. A big side slope can increase rolling
  // distance enough to need a little more pace to reach the far side.
  for(const p of [1,1.015,.985,1.03,.97,1.05,1.07,1.08,1.09,1.1,1.12,1.16,1.2]){
    if(!search(p))continue;
    const mid=choice;
    // Centre the recommended line in the makeable interval so a tiny
    // variation of mouse speed doesn't turn a lip-in into a miss.
    const span=clamp(4.2/length,.7,2.3);
    function edge(sign){
      let low=0,high=span;
      for(let j=0;j<4;j++){
        const d=(low+high)*.5;
        if(stroke(hole,clamp(mid+sign*d,-22,22),p).made)low=d;
        else high=d;
      }
      return clamp(mid+sign*low,-22,22);
    }
    const center=Math.round((edge(-1)+edge(1))*50)/100;
    if(stroke(hole,center,p).made)choice=center;
    break;
  }
  hole.ideal=choice;hole.targetPace=target;hole.unsolved=best>0;
}
