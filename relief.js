import { profile, smooth } from './contours.js';
import { gpu, grid, heightShader } from './mesh.js';

// A second camera, with an independent orbit around the same height field.
// Relief is intentionally exaggerated here to make slight breaks readable.
const vertex=heightShader+`
uniform vec2 rotation;
uniform float part, poleHeight;
out vec3 world;
out vec2 tilt;
out vec2 polar;
out float fold;

void main() {
  tilt=gradient();
  polar=point.xy;
  fold=0.;
  world=vec3(point.zw,2.25*elevation());
  if(part==0.) {
    // Shadow receiver
    world=vec3((gl_VertexID%2==0?-10.:10.), (gl_VertexID<2?-10.:10.),-.71);
  } else if(part==1.){
    if(polar.y>1.) world.z=-(polar.y-1.)*.69;
  } else {
    // Staff and a curved fabric pennant, attached to the current green.
    float side=float(gl_VertexID%2);
    float u=float(gl_VertexID/2);
    world=vec3(0.,3.4,poleHeight);
    if(part==2.) {
      world.xy+=vec2(rotation.x,-rotation.y)*(side-.5)*.052;
      world.z+=2.36*u;
    } else {
      u/=28.;
      fold=sin(9.*u-.45*side);
      world.xy+=u*vec2(.99,.25)+vec2(0.,.088)*fold;
      world.z+=2.31-.56*side-.10*u+.04*fold;
    }
  }
  vec2 p=vec2(dot(world.xy,vec2(rotation.x,-rotation.y)),dot(world.xy,rotation.yx));
  float v=p.y*.50+world.z*.866;
  gl_Position=vec4(p.x/6.87,(v-.27)/4.77,-(world.z*.50-p.y*.866)/20.,1.);
}`;

const fragment=`
uniform float part, viewportWidth;
in vec3 world;
in vec2 polar,tilt;
in float fold;
out vec4 color;

float grain(vec2 c){
  vec3 p=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
void main(){
  if(part==0.){
    vec2 p=world.xy-vec2(.22,-.35);
    float a=atan(p.y,p.x);
    float r=length(p/vec2(3.78,5.67))/(1.+.094*sin(2.*a-.6)+.056*sin(3.*a+1.8));
    float shadow=.21*(1.-smoothstep(.73,1.16,r))+.19*(1.-smoothstep(.68,1.39,r));
    shadow*=1.-smoothstep(.835,1.,abs(gl_FragCoord.x/viewportWidth*2.-1.));
    color=vec4(vec3(.073,.109,.06)*shadow,shadow);
    return;
  }
  if(part==2.){ color=vec4(.098,.121,.088,1.); return; }
  if(part==3.){ color=vec4(vec3(.91,.872,.73)*(.895+.105*fold),1.); return; }
  float noise=grain(floor(world.xy*122.))-.5;
  if(polar.y>1.) {
    float depth=polar.y-1.;
    float s=.57+.43*cos(polar.x-2.35);
    vec3 metal=mix(vec3(.095,.11,.082),vec3(.35,.37,.282),s);
    metal*=.89+.11*cos(depth*145.)+noise*.08;
    if(depth<.14 || abs(depth-.77)<.023) metal=vec3(.84,.733,.50)*(.44+.56*s);
    color=vec4(metal*(1.-.44*depth),1.);
    return;
  }
  vec3 n=normalize(vec3(-tilt*2.25,1.));
  vec3 light=normalize(vec3(-.85,.48,.44));
  float diffuse=smoothstep(-.18,1.,dot(n,light));
  float stripe=tanh(3.8*cos(world.x*5.3+world.y*.65));
  float fringe=smoothstep(.915,.92,polar.y);
  vec3 grass=mix(vec3(.073,.183,.1),vec3(.525,.702,.322),diffuse);
  grass*=1.+.041*stripe+noise*.18+.03*sin(world.x*33.-world.y*14.);
  grass*=1.-.32*fringe;
  if(polar.y>.987) grass=vec3(.85,.787,.605);
  // Fine evenly spaced elevation curves
  float h=world.z*10.;
  float w=fwidth(h);
  float contour=(1.-smoothstep(0.,w+.001,abs(fract(h+.5)-.5)))*smoothstep(.001,.013,w);
  grass=mix(grass,vec3(.935,.99,.728),contour*.59*(1.-fringe));
  vec2 delta=world.xy-vec2(0.,3.4);
  float d=length(delta);
  float along=dot(delta,vec2(.756,-.655));
  float distance=abs(dot(delta,vec2(.655,.756)));
  float shadow=(1.-smoothstep(0.,.045+.02*max(0.,along),distance))*step(0.,along)*(1.-smoothstep(2.4,3.,along));
  grass*=1.-.49*shadow;
  if(d<.155) grass=d>.125?vec3(.92,.91,.73):vec3(.046,.069,.028);
  color=vec4(grass,1.);
}`;

function model(canvas) {
  const {gl,uniform,resize}=gpu(canvas,vertex,fragment,true);
  const surface=grid(gl,240,129,(s,t,i,j)=>{
    const a=s*Math.PI*2;
    const r=Math.min(j/128,1);
    const shape=r*(1+.094*Math.sin(2*a-.6)+.056*Math.sin(3*a+1.8));
    return [a,j===129 ? 2 : r,3.78*shape*Math.cos(a),5.67*shape*Math.sin(a),smooth((1-r)*5.5)];
  });
  gl.enable(gl.DEPTH_TEST);
  return {
    resize:()=>resize(Math.min(2.4,devicePixelRatio*1.48),1800000),
    select:surface.set,
    draw(angle,phase,contour,last){
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      uniform('rotation',Math.cos(angle),Math.sin(angle));
      uniform('phase',phase);
      uniform('viewportWidth',canvas.width);
      uniform('part',0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      uniform('part',1);
      surface.draw();
      const t=(phase-.16*3.4*.16)/.84;
      const h=last.height(0,3.4)*(1-smooth((t-.065)/.405))+contour.height(0,3.4)*smooth((t-.48)/.43);
      uniform('poleHeight',h*2.25-.03);
      uniform('part',2);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      uniform('part',3);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,58);
    }
  };
}

export function relief(canvas,initial,reduce) {
  let renderer;
  try {
    renderer=model(canvas);
  } catch {
    // Use the same mathematical drawing when hardware rendering is unavailable.
    const alt=canvas.cloneNode();
    canvas.replaceWith(alt);
    canvas=alt;
    canvas.width=1200;
    canvas.height=832;
    renderer={
      resize(){},select(){},
      draw:(angle,phase,contour,last)=>profile(canvas,contour,'#35513a',-angle-1.12,last,smooth(phase))
    };
  }
  let angle=-1, target=angle, phase=1, contour=initial, last=initial;
  let startX, startAngle, pending, previous=0;
  renderer.select(contour);
  function requestDraw(){
    if (!pending) pending=requestAnimationFrame(frame);
  }
  function frame(timestamp){
    pending=0;
    const dt=previous?Math.min(.09,(timestamp-previous)*.001):0;
    previous=timestamp;
    phase=reduce.matches?1:Math.min(1,phase+dt*.72);
    angle+=reduce.matches || Math.abs(target-angle)<.0005 ? target-angle : (target-angle)*(1-Math.exp(-dt*17));
    renderer.draw(angle,phase,contour,last);
    if (phase<1 || angle!==target) requestDraw();
    else previous=0;
  }
  canvas.onpointerdown=e=>{
    startX=e.clientX;
    startAngle=target;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId)) return;
    target=startAngle+(e.clientX-startX)*5/canvas.clientWidth;
    requestDraw();
  };
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    target+=e.key==='ArrowLeft'?-.35:.35;
    requestDraw();
  };
  new ResizeObserver(()=>{
    renderer.resize();
    requestDraw();
  }).observe(canvas);
  return {
    select(value){
      last=contour;
      contour=value;
      renderer.select(contour,phase);
      phase=0;
      requestDraw();
    }
  };
}
