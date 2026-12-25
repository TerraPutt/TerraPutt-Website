// Same start, launch velocity and rolling resistance on three simulated
// greens. The camera is only used for projection, never to steer a putt.
const run = 3.8; // metres
const crossfall = x => .0505 * Math.tanh(.74*x);
const reversal = (x, s) => .05 * Math.tanh(1.65*x) * Math.tanh(2.02*(s-2.02));
const profiles = [() => 0, crossfall, reversal];
const labels = [
  ['putt-flat', 'Flat', 'On level ground, the ball rolls straight into the cup.'],
  ['putt-side', 'Sidehill Break', 'The same stroke now falls away to the left.'],
  ['putt-double', 'Double Break', 'The ball moves right before the second slope draws it back.']
];
export const putts = labels.map(([id, name, description], i) => ({
  id, name, group:'Same stroke', description,
  height:(x,y) => profiles[i](x*3.5, run+y*5.5-3.3)
}));

function roll(height) {
  const dt=1/120, drag=.62, eps=.0005;
  let x=0, s=0, vx=0, vs=Math.sqrt(2*drag*run+.53**2), distance=0;
  const track=[[x,s,distance]];
  // For a rolling sphere the down-slope acceleration is 5g/7.
  const acceleration=-(5/7)*9.81/(2*eps);
  for(let step=0;step<6/dt;step++) {
    vx+=dt*acceleration*(height(x+eps,s)-height(x-eps,s));
    vs+=dt*acceleration*(height(x,s+eps)-height(x,s-eps));
    const loss=Math.max(0,1-drag*dt/Math.hypot(vx,vs));
    if(!loss) break;
    vx*=loss;
    vs*=loss;
    x+=dt*vx;
    s+=dt*vs;
    distance+=dt*Math.hypot(vx,vs);
    if(Math.hypot(x,run-s)<.042 && Math.hypot(vx,vs)<1.1) {
      track.push([0,run,distance]);
      break;
    }
    track.push([x,s,distance]);
  }
  return track;
}

const segments=20;
const tracks=profiles.map(roll);
const duration=Math.max(...tracks.map(t=>t.length-1));

function interpolate(samples,f) {
  const i=Math.min(Math.floor(f),samples.length-1), j=Math.min(i+1,samples.length-1);
  const a=samples[i], b=samples[j];
  return a.map((v,k)=>v+(b[k]-v)*(f-i));
}

export function createPutt(gl,program,view) {
  // The photographed ball can be independent of the simulated starting lie.
  const {size:[width],horizon,eye,ball:[bx,by,r],bare:clean=false}=view;
  // The staff gives an observed shadow direction in each composition.
  const castAtCup=view.shadowX ?? (clean ? 4.6 : -5.9);
  // Match scene.terrain's plane frame, then rotate it into the line of
  // play for this camera. Both hole and ball stay fixed on the turf.
  const focal=view.focal??1530;
  const ground=(x,y)=>[(x-width*.5)*eye/(y-horizon),focal*eye/(y-horizon)];
  const [cx,cz]=ground(...view.cup), [nx,nz]=ground(...view.near);
  const [ux,uz]=ground(bx,by+r*.9), distance=Math.hypot(cx-ux,cz-uz);
  const length=Math.hypot(cx-nx,cz-nz), co=(cx-nx)/length, si=(cz-nz)/length;
  const forwardX=(cx-ux)/distance, forwardZ=(cz-uz)/distance;
  const factor=distance/run;
  const contours=putts.map((p,index)=>({...p,height(x,y){
    const a=x*3.5/.86, b=(y*5.5-3.3)*length/6.9;
    const gx=(a*si+b*co)/factor, gz=(b*si-a*co)/factor;
    return profiles[index](gx*forwardZ-gz*forwardX,run+gx*forwardX+gz*forwardZ);
  }}));
  function project([x,s,d]) {
    const gx=ux+factor*(x*forwardZ+s*forwardX);
    const gz=uz+factor*(s*forwardZ-x*forwardX);
    // p in the fragment shader already rides the height field, including
    // edge taper, camera push, tour zoom and framing under object-fit.
    return [width*.5+focal*gx/gz, horizon+focal*eye/gz,r*uz/gz,d/.02135];
  }
  const samples=tracks.map(track=>track.map(project));
  const uniform=name=>gl.getUniformLocation(program,name);
  const ball=uniform('puttBall'), state=uniform('puttState'), cast=uniform('puttCast');
  gl.uniform4f(uniform('puttOrigin'),bx,by,r,clean?1:-1);
  gl.uniform3fv(uniform('photoBall'),view.photoBall??[0,0,0]);
  const paths=[], points=[];
  samples.forEach(track=>{
    for(let i=0;i<=segments;i++){
      const t=(track.length-1)*i/segments;
      const [x,y]=interpolate(track,t);
      paths.push(x,y,t/duration);
      points.push([x,y]);
    }
  });
  gl.uniform3fv(uniform('puttPath[0]'),paths);
  const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
  gl.uniform4f(uniform('puttBounds'),Math.min(...xs)-10*r, Math.min(...ys)-4*r,
    Math.max(...xs)+10*r, Math.max(...ys)+5*r);

  let previousIndex, previousTime, previousCompare;
  function update(shot) {
    const {index=0,progress=0,compare=0}=shot||{};
    const stateIndex=shot?index:clean?-1:-2;
    if(stateIndex===previousIndex && progress===previousTime && compare===previousCompare) return;
    previousIndex=stateIndex;
    previousTime=progress;
    previousCompare=compare;
    const t=Math.max(0,Math.min(1,progress))*duration;
    const drop=index===0?Math.min(1,Math.max(0,(t-samples[0].length+1)/14)):0;
    gl.uniform4f(state,stateIndex,progress,compare,drop);
    const point=interpolate(samples[index],t);
    gl.uniform4fv(ball,point);
    // Small changes in perspective across the green keep the shadow
    // aligned with the pole's cast direction throughout the roll.
    gl.uniform2f(cast,castAtCup+.002*(point[0]-view.cup[0]),2.5);
  }
  update.contour=shape=>contours[putts.indexOf(shape)]||shape;
  return update;
}

export const puttShader=`
uniform vec4 puttOrigin, puttBall, puttState, puttBounds;
uniform vec3 photoBall;
uniform vec3 puttPath[${(segments+1)*3}];
uniform vec2 puttCast;

float puttSegment(vec2 p, vec2 a, vec2 b){
  vec2 axis=b-a;
  return length(p-a-axis*clamp(dot(p-a,axis)/max(.00001,dot(axis,axis)),0.,1.));
}

// Distances are measured in reference pixels. Use screen derivatives to
// hold the fine trace width as the viewer zooms in and on portrait devices.
vec3 puttTrace(vec2 p, vec3 c, int index, float progress, float opacity, float aa) {
  int offset=index*${segments+1};
  float nearest=1e3;
  vec3 a=puttPath[offset];
  for(int i=1;i<=${segments};i++){
    vec3 b=puttPath[offset+i];
    float w=clamp((progress-a.z)/(b.z-a.z),0.,1.);
    nearest=min(nearest,puttSegment(p,a.xy,mix(a.xy,b.xy,w)));
    if(w<1.) break;
    a=b;
  }
  float width=max(.72,.89*aa);
  float line=1.-smoothstep(width-.74*aa,width+.74*aa,nearest);
  float shade=1.-smoothstep(width,width+1.7*aa,nearest);
  vec3 ink=index==0?vec3(1.,.99,.93):index==1?vec3(1.,.83,.49):vec3(.83,1.,.92);
  return mix(c*(1.-.39*shade*opacity), ink, .87*line*opacity);
}

vec3 puttPlate(sampler2D plate, vec2 p, vec2 resolution, vec3 c) {
  float aa=max(.01,length(fwidth(p))*.7071);
  // Cover the Pacific photograph's short tap-in even when the tour
  // is idle. Sample adjacent turf in the same light before applying
  // the animated surface normals, so the repair follows the green.
  vec3 src=photoBall;
  if(src.z<=0. && puttOrigin.w<0. && puttState.x>=0.)src=puttOrigin.xyz;
  if(src.z>0.) {
    vec2 v=(p-src.xy)/src.z;
    if(abs(v.x)>8. || abs(v.y)>5.5) return c;
    float m=min(length(v),puttSegment(v,vec2(.0,.76),vec2(-5.15,3.07)));
    if(m<2.) {
      vec2 delta=vec2(-1.7,-3.1)*src.z;
      float lod=max(0.,log2(aa*float(textureSize(plate,0).x)/resolution.x)-.42);
      vec3 turf=textureLod(plate,(p+delta)/resolution,lod).rgb;
      c=mix(turf,c,smoothstep(1.29,2.,m));
    }
  }
  return c;
}

vec3 playPutt(sampler2D plate, vec2 p, vec2 resolution, vec3 c) {
  vec2 dx=dFdx(p), dy=dFdy(p);
  float aa=max(.01,length(fwidth(p))*.7071);
  if(puttState.x< -1.5 || any(lessThan(p,puttBounds.xy)) || any(greaterThan(p,puttBounds.zw)))return c;
  int current=int(puttState.x);
  if(current>=0 && puttState.y>0.) {
    float fade=smoothstep(0.,.042,puttState.y);
    for(int i=0;i<3;i++) {
      if(i==current) c=puttTrace(p,c,i,puttState.y,fade,aa);
      else if(puttState.z>0.) c=puttTrace(p,c,i,1.,puttState.z*.92,aa);
    }
  }
  float drop=puttState.w;
  if(drop>=1.) return c;
  float radius=puttBall.z;
  vec2 q=(p-puttBall.xy)/radius;
  if(abs(q.x)>9. || abs(q.y)>5.) return c;
  // A flattened penumbra pointing away from the key light and a denser
  // occlusion directly below the ball. Both shrink as it drops into the cup.
  float occ=length(q*vec2(.79,1.96));
  vec2 v=q*vec2(1.,2.52);
  vec2 reach=puttCast*vec2(1.,2.52);
  vec2 axis=normalize(reach);
  float pen=length(vec2(6.*(dot(v,axis)/length(reach)-.5),3.5*dot(v,vec2(axis.y,-axis.x))));
  float shadow=.49*(1.-smoothstep(2.25,3.95,pen))+.59*exp(-1.54*occ*occ);
  c*=1.-(1.-drop)*min(.79,shadow);
  // Anchor the sphere on the lifted mesh without letting the slope shear
  // or squash the silhouette. Screen y runs opposite to the image's y.
  q.y=(q.y*dx.x-q.x*dx.y)/max(.001,-dy.y);
  q.y+=.90-1.9*drop*drop;
  float edge=length(q);
  float footprint=aa/radius;
  if(edge>1.+footprint) return c;
  vec3 n=vec3(q,sqrt(max(0.,1.-dot(q,q))));
  // Roll an inset dimple field around a transverse axis. Fade unresolved
  // dimples to white at smaller projected sizes to prevent alias flicker.
  float cs=cos(puttBall.w), sn=sin(puttBall.w);
  vec3 spin=n;
  spin.yz=mat2(cs,-sn,sn,cs)*n.yz;
  vec2 tile=vec2(atan(spin.z,spin.y),asin(clamp(spin.x,-1.,1.)))*5.09;
  tile.x+=.5*mod(floor(tile.y),2.);
  float pit=length(fract(tile)-.5);
  float dimple=(.035-.16*(1.-smoothstep(.04,.38,pit)))*(1.-smoothstep(.055,.23,footprint));
  float direct=dot(n,normalize(vec3(-.14*puttCast.x,-.83,-.58)));
  vec3 white=mix(vec3(.49,.448,.352),vec3(.945,.93,.907),smoothstep(-.85,.82,-q.y));
  white+=vec3(.31,.234,.145)*smoothstep(-.10,.71,direct);
  white+=.085*pow(1.-n.z,3.)+dimple;
  float alpha=1.-smoothstep(1.-.66*footprint,1.+.66*footprint,edge);
  alpha*=1.-smoothstep(.04,.38,(p.y-puttBall.y)/radius)*smoothstep(0.,.23,drop);
  return mix(c,white,alpha);
}
`;
