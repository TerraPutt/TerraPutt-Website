import {stroke} from './stroke.js';

// SI units. +y runs from the ball toward the cup and +x is the player's right.
const gravity=9.80665*5/7; // a solid ball rolling without slip
const drag=.60, cupSpeed=.54, step=1/100, halfRange=.05079;
// Strengthen the break before limiting elevation. The solver, the
// animated mesh, and the shot all use the same bounded surface.
const gradeGain=1.20;

// The aim solver needs a continuous signed error across the centreline.
// Ignore the cup in this calculation only, before actual contact is simulated.
function trace(hole,angle) {
  const {length:L,height}=hole;
  const v=Math.sqrt(cupSpeed**2+2*(L*drag+gravity*(height(0,L)-height(0,0))));
  const radians=angle*Math.PI/180;
  let x=0,y=0,vx=v*Math.sin(radians),vy=v*Math.cos(radians);
  const eps=.001, scale=gravity*step/(2*eps);
  for(let n=1;n<=500;n++) {
    const u=x+vx*step/2,w=y+vy*step/2;
    // Sample the same surface the player sees. Drag opposes the velocity,
    // including the transverse component as the ball turns downhill.
    const ax=vx-scale*(height(u+eps,w)-height(u-eps,w));
    const ay=vy-scale*(height(u,w+eps)-height(u,w-eps));
    const speed=Math.sqrt(ax*ax+ay*ay);
    const k=speed>drag*step ? 1-drag*step/speed : 0;
    const nx=u+ax*k*step/2,ny=w+ay*k*step/2;
    if(ny>=L)return x+(L-y)/(ny-y)*(nx-x);
    x=nx; y=ny; vx=ax*k; vy=ay*k;
    if(!k)break;
  }
  return (x<0?-1:1)*Math.hypot(x,L-y);
}

export function roll(hole,degrees) {
  // Use the same path as the headset's review of this putt. The photo
  // scorecard retains its signed miss convention.
  const path=stroke(hole,Math.min(12,Math.max(-12,Number(degrees)||0)),hole.targetPace||1);
  return {...path,miss:path.made?0:(path.side<0?-1:1)*path.miss};
}

// Solve on the same tenth-degree increments as the aim control.
function aim(hole) {
  let lo=-120,hi=120;
  while(hi-lo>1) {
    const mid=Math.floor((lo+hi)/2);
    if(trace(hole,mid/10)<0)lo=mid;
    else hi=mid;
  }
  return (Math.abs(trace(hole,lo/10))<Math.abs(trace(hole,hi/10))?lo:hi)/10;
}

export function makeNine(seed) {
  let state=2166136261;
  for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619);
  const random=()=>{
    state^=state<<13;state^=state>>>17;state^=state<<5;
    return (state>>>0)/4294967296;
  };
  const lead=random()<.5?1:-1;
  // Minimum length, break direction, crossfall, longitudinal grade, reversal.
  return [
    [2.35, 1,.006, 0],     [2.55,-1,.011, 0],     [2.80, 1,.013, .010],
    [2.95,-1,.015,-.007],  [3.20, 1,.018, 0],     [3.25,-1,.030, 0,true],
    [3.45,-1,.020, .009],  [3.60, 1,.019,-.006],  [3.85, 1,.034, 0,true]
  ].map(([base,side,tilt,rise,reverse])=>{
    const length=Math.round((base+.35*random())*100)/100;
    const fall=lead*side*tilt*(.89+.22*random());
    const turn=.58+.09*random(),bend=1.96+.32*random();
    const direction=fall>0?'right':'left';
    const label=reverse ? (fall>0?'Right then left':'Left then right') :
      (rise>0?'Uphill ':rise<0?'Downhill ':tilt<.014?'Gentle ':'Sweeping ')+direction;
    function height(x,y) {
      const across=reverse ? fall*(1-bend*.5*(1+Math.tanh((y/length-turn)/.115))) : fall;
      const z=rise*(y-length/2)-across*1.15*Math.tanh(x/1.15);
      return halfRange*Math.tanh(gradeGain*z/halfRange);
    }
    const hole={length,label,height,category:reverse?'double':direction};
    hole.ideal=aim(hole);
    return hole;
  });
}

// Build a follow-up from fresh variants of the most frequently missed
// break. Four other putts keep some variety in the session.
export function targetedSet(seed,focus) {
  const mixed=makeNine(seed);
  const drills=[];
  for(let i=0;drills.length<5;i++){
    const candidates=makeNine(seed+'-drill-'+i).filter(h=>h.category===focus);
    drills.push(...candidates);
  }
  const others=mixed.filter(h=>h.category!==focus);
  return mixed.map((_,i)=>i%2?others.shift():drills.shift());
}
