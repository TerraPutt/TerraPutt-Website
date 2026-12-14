import {elements} from './coast/elements.js';
import {water} from './coast/water.js';

import { gpu, grid, heightShader } from './mesh.js';
import { smooth } from './contours.js';
import { createFlag } from './coast/scene.js';

// Each view has its own ground-plane camera, trim curve, cup and waterline.
// Coordinates below refer to pixels in the two unscaled photographic plates.
const wide = {
  width:1672, height:941, focal:1300, horizon:120, eye:3.65,
  cup:[1241,577], front:[770,742], sun:[1107,126],
  size:[1672,941], cloth:[1243,350,63,44],
  bounds:[300,455,1645,852],
  path:'M309 696 C308 590 577 556 772 532 Q898 521 950 498 C1032 450 1310 458 1476 466 Q1674 483 1631 529 Q1596 554 1612 583 C1679 763 1111 875 686 838 Q310 810 309 696Z'
};
const tall = {
  width:911, height:1727, focal:1100, horizon:805, eye:3.45,
  cup:[626,1216], front:[261,1367], sun:[576,826],
  size:[911,1727], cloth:[628,1011,55,37],
  bounds:[0,1058,909,1460],
  path:'M11 1261 C13 1130 278 1124 416 1099 C540 1046 948 1058 882 1138 Q865 1163 889 1199 C956 1409 566 1484 286 1439 C92 1406 8 1325 11 1261Z'
};

const vertex = heightShader + `
uniform vec4 camera;
uniform vec2 imageSize;
uniform vec2 projection;
uniform float horizon;
out vec2 tilt;
uniform float pass;
out vec2 uv;
out vec3 local;
out float edge;

void main(){
  tilt=gradient();
  if (pass < .5) {
    uv=vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
    gl_Position=vec4(uv*2.-1.,.999,1.);
    local=vec3(0.);
    edge=0.;
  } else {
    // Re-project the 3D surface from its true depth. A fixed collar keeps
    // the stone edge flush with the garden throughout the transition.
    uv=point.xy/imageSize;
    edge=field.w;
    float z=elevation();
    float depth=projection.x*projection.y/(point.y-horizon);
    local=vec3(point.zw,z);
    vec2 projected=uv-vec2(0.,projection.x*z/(depth*imageSize.y));
    gl_Position=vec4((projected*camera.xy+camera.zw)*2.-1.,.01*depth,1.);
  }
  gl_Position.y=-gl_Position.y;
}`;

const fragment = `
uniform sampler2D plate;
uniform vec4 camera;
uniform vec2 imageSize;
uniform vec2 sun;
uniform float pass,time,detail,portrait;
in vec2 uv;
in vec3 local;
in vec2 tilt;
in float edge;
out vec4 color;

float bell(vec2 p) { return exp(-dot(p,p)); }
${water}
${elements}

vec3 landscape(vec2 p){
  vec3 c=texture(plate,p/imageSize,-.42).rgb;
  c=rustle(plate,p,imageSize,0.,time,c);
  c=movingWater(plate,p,imageSize,0.,time,c);
  c=firelight(c,p,1.-portrait,time);
  // A small amount of veiling glare and internal reflections, along
  // the optical axis between the projected sun and the lens center.
  vec2 axis=(.5-camera.zw)*imageSize/camera.xy;
  vec2 ghost=p-mix(sun,axis,1.54);
  float flare=bell((p-sun)/128.)*(.82+.18*cos(time*.83));
  c+=vec3(.13,.061,.018)*flare;
  c+=vec3(.055,.042,.02)*bell(ghost/35.)+vec3(.031,.025,.01)*bell((ghost+(axis-sun)*.14)/12.);
  return c;
}

void main(){
  if(pass<.5){
    color=vec4(landscape((uv-camera.zw)*imageSize/camera.xy),1.);
    return;
  }
  vec3 n=normalize(vec3(-tilt,1.));
  // Low direct sun, skylight and warm grass-fiber backscatter.
  vec3 light=normalize(vec3(-.59,.8,.22));
  float incidence=dot(n,light);
  float shade=smoothstep(-.045,.24,incidence);
  vec3 c=texture(plate,uv).rgb;
  c*=mix(vec3(.42,.53,.72),vec3(.87,1.,1.),shade);
  c+=vec3(.84,.69,.26)*max(incidence-.216,0.);
  c+=vec3(.011,.024,.02);
  // Survey lines follow equal elevations, with a fainter distance grid.
  float height=local.z*46.;
  float width=max(.005,fwidth(height));
  float iso=1.-smoothstep(.0,width*1.13,abs(fract(height+.5)-.5));
  vec2 measure=2.*local.xy;
  vec2 line=abs(fract(measure+.5)-.5)/max(fwidth(measure),vec2(.0001));
  float gridLine=1.-smoothstep(.0,1.1,min(line.x,line.y));
  float alpha=detail*(.34*gridLine+.62*iso*smoothstep(.003,.017,width));
  c=mix(c,vec3(1.,.989,.8),alpha);
  // The cup and staff share a vertical generator on the ground mesh.
  vec2 foot=uv*imageSize-mix(vec2(1241.,577.),vec2(626.,1216.),portrait);
  float pole=(1.-smoothstep(1.4,3.,abs(foot.x)))*step(foot.y,0.);
  float cup=1.-smoothstep(.84,1.08,length(foot/vec2(13.,3.5)));
  c=mix(c,texture(plate,uv).rgb,max(pole,cup));
  // Small analytic sphere at the front of the green. Its contact point
  // travels with the turf and the low sun throws a long, soft shadow.
  vec2 ball=uv*imageSize-mix(vec2(835.,726.),vec2(330.,1354.),portrait);
  float radius=mix(7.3,7.1,portrait);
  if (abs(ball.x)<37. && abs(ball.y)<28.) {
    vec2 d=ball/radius;
    vec2 along=normalize(vec2(-.87,.52));
    vec2 shadow=vec2(dot(d,along),dot(d,vec2(-along.y,along.x)));
    c*=1.-.5*bell(d/vec2(.98,.4))-.42*bell((shadow-vec2(1.8,0.))/vec2(2.16,.48));
    vec2 xy=d+vec2(0.,.91);
    float r=length(xy);
    if(r<1.18) {
      vec3 normal=vec3(xy,sqrt(max(0.,1.-r*r)));
      float direct=max(dot(normal,normalize(vec3(.49,-.83,-.26))),0.);
      float dimples=.025*sin(xy.x*22.+sin(xy.y*17.))*sin(xy.y*19.);
      vec3 white=vec3(.75,.762,.725)+dimples-normal.y*.18-normal.z*.10;
      white+=vec3(.93,.62,.29)*direct;
      white+=vec3(.02,.04,-.036)*max(normal.y,0.);
      c=mix(c,white,1.-smoothstep(.87,1.11,r));
    }
  }
  if(edge<.002) discard;
  color=vec4(c,smoothstep(.12,.78,edge));
}`;

function buildSurface(gl,view) {
  const {width,eye,horizon,focal,cup,front,bounds} = view;
  function ground(x,y) {
    const z = eye * focal / (y-horizon);
    return [(x-width*.5)*z/focal,z];
  }
  const [cx,cz] = ground(...cup);
  const [bx,bz] = ground(...front);
  const length = Math.hypot(cx-bx,cz-bz);
  const dx=(cx-bx)/length, dz=(cz-bz)/length;
  const [left,top,right,bottom]=bounds;
  const columns=224, rows=96;
  // A feathered, inset trim mask evaluated just once, at mesh resolution.
  const mask=document.createElement('canvas');
  mask.width=columns+1;
  mask.height=rows+1;
  const ctx=mask.getContext('2d');
  ctx.scale(columns/(right-left),rows/(bottom-top));
  ctx.translate(-left,-top);
  ctx.filter='blur(5px)';
  ctx.fill(new Path2D(view.path));
  const pixels=ctx.getImageData(0,0,mask.width,mask.height).data;
  return grid(gl,columns,rows,(s,t,col,row)=>{
    const u=left+(right-left)*s, v=top+(bottom-top)*t;
    const [x,z]=ground(u,v);
    const cross=((x-cx)*dz-(z-cz)*dx)*1.26;
    const along=((x-cx)*dx+(z-cz)*dz)*7.6/length+3.4;
    const trim=smooth((pixels[4*(row*mask.width+col)+3]-144)/111);
    return [u,v,cross,along,trim];
  });
}

export function garden(canvas,img) {
  const {gl,uniform,resize}=gpu(canvas,vertex,fragment);
  const drawFlag=createFlag(gl,gl.getParameter(gl.CURRENT_PROGRAM));
  const texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);

  let view, mesh;
  function upload(image) {
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function load(contour) {
    view=img.naturalWidth<img.naturalHeight ? tall : wide;
    mesh?.dispose();
    mesh=buildSurface(gl,view);
    mesh.set(contour);
    upload(img);
    uniform('imageSize',view.width,view.height);
    uniform('sun',...view.sun);
    uniform('portrait',Number(view===tall));
    uniform('projection',view.focal,view.eye);
    uniform('horizon',view.horizon);
  }
  function draw({time,phase,focus,detail,lookX,lookY}) {
    const mobile=view===tall;
    const aspect=canvas.width/canvas.height;
    const ratio=view.width/view.height/aspect;
    const dolly=.009*(1-Math.cos(time*.18));
    const zoom=1.008+dolly+focus*(mobile ? .13 : .24);
    const sx=zoom*Math.max(1,ratio);
    const sy=zoom*Math.max(1,Math.min(1/ratio,mobile ? 1.53 : 1.32));
    const offX=(1-sx)*(mobile ? .5 : .55)-.04*focus+lookX*.0036;
    const offY=(1-sy)*(mobile ? .57 : .36)-focus*(mobile ? .10 : .16)+lookY*.0036;
    uniform('camera',sx,sy,offX,offY);
    uniform('time',time);
    uniform('detail',detail);
    uniform('phase',phase);
    uniform('pass',0);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.BLEND);
    uniform('pass',1);
    mesh.draw();
    drawFlag(view,time,sx,sy,offX,offY,false);
  }
  return {
    load, draw, upgrade:upload,
    select: (contour,phase)=>mesh.set(contour,phase),
    fit: (budget)=>resize(Math.max(1.35,devicePixelRatio),budget),
  };
}
