import {limitRange} from './height.js';
import {createPutt,puttShader} from './putt.js';
import {elements} from './elements.js';
import {water} from './water.js';

// Measured points in each plate. A cross section is [x, far fringe, near
// fringe]. These are independent compositions, not crops of the same lens.
const views = {
  houston: {
    size:[1672,941], cloth:[1239,170,98,65], sun:[981,311],
    near:[638,805], cup:[1238.5,703], horizon:393, eye:3.25,
    ball:[939,759,7], bare:true, shadowX:2.1,
    fringe:[[48,744,744],[76,699,796],[157,664,864],[370,618,958],[497,592,1010],[527,540,1054],[665,525,1092],[833,541,1115],[966,571,1120],[1250,591,1100],[1463,608,1058],[1682,639,1000],[1860,810,810]]
  },
  coast: {
    size:[1672,941], cloth:[1280,337,84,56], sun:[1495,230],
    near:[673,736], cup:[1277,626], horizon:282, eye:3.7,
    ball:[1125.4,734.6,5.5],
    fringe:[[386,680,680],[450,637,722],[620,580,778],[788,553,833],[975,541,852],[1150,513,835],[1350,489,785],[1500,478,728],[1600,491,669],[1656,533,600],[1664,564,564]]
  },
  coastTall: {
    size:[887,1774], cloth:[624,1093,85,57], sun:[753,994],
    near:[256,1498], cup:[620,1375], horizon:1030, eye:3.6,
    ball:[504.4,1479,7],
    fringe:[[-116,1445,1445],[0,1352,1526],[153,1316,1582],[330,1296,1598],[537,1269,1571],[705,1249,1525],[837,1258,1469],[930,1300,1400],[960,1350,1350]]
  },
  alpine: {
    size:[1672,941], cloth:[1243,350,63,44], sun:[1107,126],
    near:[682,730], cup:[1241,577], horizon:162, eye:4.1,
    ball:[925,725,6.5], bare:true,
    fringe:[[313,685,685],[397,619,758],[576,567,816],[786,538,835],[1043,490,816],[1200,468,790],[1422,470,730],[1550,481,665],[1602,496,578],[1621,513,513]]
  },
  alpineTall: {
    size:[911,1727], cloth:[628,1011,55,37], sun:[576,826],
    near:[335,1358], cup:[626,1216], horizon:810, eye:4.1,
    ball:[387,1359,8.1], bare:true,
    fringe:[[15,1254,1254],[80,1185,1331],[200,1138,1403],[352,1111,1435],[590,1074,1427],[796,1075,1373],[875,1104,1300],[883,1181,1215],[884,1198,1198]]
  }
};

// Project a triangulated height field through the camera that framed the
// lawn. Compute gradients in metres, before perspective foreshortening.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 position;
layout(location=1) in vec4 start;
layout(location=2) in vec4 finish;
layout(location=3) in vec4 plane;
uniform float phase;
uniform float time;
uniform vec4 framing;
out vec2 uv;
out vec3 shape;
out vec3 local;
void main() {
  float p=phase;
  float lower=smoothstep(.06,.44,p);
  float lift=smoothstep(.45,.93,p);

  shape=start.xyz*(1.-lower)+finish.xyz*lift;
  uv=position.xy;
  local=plane.xyz;
  float height=shape.x*position.z;
  vec2 projected=vec2(uv.x,uv.y-height);
  // A slow push over the near grass. Distant headlands remain still.
  float depth=smoothstep(.28,1.,uv.y);
  float travel=(1.-cos(.21*time))*.010;
  projected+=(projected-vec2(.69,.61))*(.18+.82*depth)*travel;
  projected=projected*framing.xy+framing.zw;
  gl_Position=vec4(2.*projected.x-1.,1.-2.*projected.y,uv.y*-.7,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec2 size, sun, cup;
uniform float time, trace, ocean;
in vec2 uv;
in vec3 shape;
in vec3 local;
out vec4 outColor;

${water}
${elements}
${puttShader}

float spot(vec2 p) {return exp(-dot(p,p));}

void main() {
  vec2 p=uv*size;
  vec2 footprint=fwidth(p);
  vec3 c=texture(photo,uv,-.42).rgb;
  c=puttPlate(photo,p,size,c);
  c=rustle(photo,p,size,ocean,time,c);
  c=movingWater(photo,p,size,ocean,time,c);
  if(ocean==0.) c=firelight(c,p,step(1000.,size.x),time);
  // Warm direct sunlight on the changing slopes, cooler fill in shadow.
  // The base image already includes direct light for the level plane.
  if(local.z>.001) {
    vec3 normal=normalize(vec3(-shape.yz,1.));
    vec3 light=normalize(vec3(ocean>.5?.49:-.26,.87,.22));
    float slope=dot(normal,light)-light.z;
    float energy=tanh(3.65*slope);
    float turf=smoothstep(.005,.58,local.z)*smoothstep(3.,8.,abs(p.x-cup.x)+max(p.y-cup.y,0.));
    vec3 tint=mix(vec3(.54,.48,.31),vec3(.37,.38,.23),step(0.,energy));
    // Preserve the white ball's diffuse highlight.
    turf*=1.-smoothstep(.39,.67,c.b);
    // Passing wind breaks up the soft edges of the tree shadows.
    float fleck=sin(dot(p,vec2(.021,.053))+.82*time+.88*sin(.018*p.x-.63*time));
    float dappling=.018*fleck*sin(.76*time+.021*p.x+.005*p.y);
    c*=1.+turf*(energy*tint+.13*turfFiber(p,footprint)+dappling);
    c+=vec3(.08,.065,.012)*turf*max(energy,0.);
    if(trace>.001) {
      float h=shape.x*31.;
      float w=max(.001,fwidth(h));
      float iso=1.-smoothstep(0.,w*1.28,abs(fract(h+.5)-.5));
      vec2 m=local.xy*1.64;
      vec2 grid=abs(fract(m+.5)-.5)/max(fwidth(m),vec2(.001));
      float line=1.-smoothstep(.03,1.13,min(grid.x,grid.y));
      float strength=trace*turf*(.245*line+.52*iso*smoothstep(.005,.034,w));
      c=mix(c,vec3(1.,.98,.79),strength);
    }
  }
  // Subtle veiling glare at the source, two dim internal lens reflections.
  vec2 axis=sun-.5*size;
  c+=vec3(.106,.061,.021)*spot((p-sun)/123.)*(.91+.09*cos(time*.58));
  c+=vec3(.042,.024,.007)*spot((p-sun+axis*1.43)/36.);
  c+=vec3(.016,.026,.018)*spot((p-sun+axis*1.59)/16.);
  c=playPutt(photo,p,size,c);
  outColor=vec4(c,1.);
}`;

const smooth = v => (v = Math.min(1,Math.max(0,v)), v*v*(3-2*v));
const cols = 232, rows = 174, stride = cols+1, count = stride*(rows+1);

function terrain(view) {
  const { size:[width,height], cup, fringe, horizon, eye } = view;
  const positions = new Float32Array(4*count);
  const planes = new Float32Array(4*count);
  const triangles = new Uint16Array(cols*rows*6);
  const mix = (a,b,t) => a+(b-a)*t;
  const cx = (fringe[0][0]+fringe.at(-1)[0])/2;
  const radius = fringe.at(-1)[0]-cx;
  // Back-project pixel coordinates onto the level ground, then align the
  // surface's long axis with the line from the near apron to the pin.
  const focal=width>1000?1250:1020;
  const ground=(x,y)=>[(x-width*.5)*eye/(y-horizon),focal*eye/(y-horizon)];
  const [nx,nz]=ground(...view.near);
  const [ax,az]=ground(...cup);
  const length=Math.hypot(ax-nx,az-nz);
  const co=(ax-nx)/length, si=(az-nz)/length;
  let index=0, element=0, column=0;
  for(let col=0; col<=cols; col++) {
    const u=col/cols, px=u*width;
    while(column<fringe.length-2 && fringe[column+1][0]<px) column++;
    const a=fringe[column], b=fringe[column+1], t=(px-a[0])/(b[0]-a[0]);
    const far=mix(a[1],b[1],t), near=mix(a[2],b[2],t);
    const y=(px-cx)/radius;
    for(let row=0; row<=rows; row++) {
      const v=row/rows, py=v*height;
      index=row*stride+col;
      const k=index*4;
      positions[k]=u;
      positions[k+1]=v;
      positions[k+2]=Math.max(0,py-horizon)/(eye*height);
      if (t>=0 && t<=1 && py>=far && py<=near) {
        const [gx,gz]=ground(px,py);
        const edge=Math.min(near-py,py-far,(1-Math.abs(y))*radius);
        planes[k]=((gx-ax)*si-(gz-az)*co)*.86;
        planes[k+1]=3.3+((gx-ax)*co+(gz-az)*si)*6.9/length;
        planes[k+2]=smooth(edge/80);
        planes[k+3]=Math.min(1,Math.hypot(planes[k],planes[k+1])*.17);
      }
      if(col && row) {
        const i=index-stride-1;
        triangles.set([i,i+1,index, i,index,index-1],element);
        element+=6;
      }
    }
  }
  return { positions, planes, triangles };
}

function makeField(data, contour, view, planes) {
  const [width,height]=view.size;
  for(let k=0;k<data.length;k+=4) {
    const elevation=planes[k+2] ? contour.height(planes[k]/3.5,planes[k+1]/5.5) : 0;
    data[k]=Math.max(-.36,Math.min(.36,elevation))*planes[k+2];
  }
  if(!contour.original) limitRange(data,4);
  for(let i=stride; i<count-stride; i++) {
    const k=i*4;
    if(!planes[k+2]) continue;
    const m=(Math.floor(i/stride)*height/rows-view.horizon)/view.eye;
    const dx=data[k+4]-data[k-4], dy=data[k+4*stride]-data[k-4*stride];
    // Fade the lighting change into the collar independently of the lift.
    data[k+1]=dx*m*cols/(2*width)*planes[k+2];
    data[k+2]=-dy*m*rows/(2*height)*2.45*planes[k+2];
  }
}

export function createScene(camera,img,place,initial) {
  const tall=img.naturalHeight>img.naturalWidth;
  const view=views[place+(tall?'Tall':'')];
  const canvas=document.createElement('canvas');
  canvas.width=img.naturalWidth;
  canvas.height=img.naturalHeight;
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'});
  if(!gl) return null;
  const program=compile(gl,vertex,fragment);
  const drawFlag=createFlag(gl,program);
  gl.useProgram(program);
  const updatePutt=createPutt(gl,program,view);
  function uniform(key,...v) {
    gl['uniform'+v.length+'f'](gl.getUniformLocation(program,key),...v);
  }
  uniform('cup',...view.cup);
  uniform('size',...view.size);
  uniform('sun',...view.sun);
  uniform('ocean',place==='houston' ? -1 : Number(place==='coast'));
  const framing=gl.getUniformLocation(program,'framing');
  const cameraFrame=new Float32Array([1,1,0,0]);
  gl.uniform4fv(framing,cameraFrame);
  const maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  let sourceWidth=img.naturalWidth, sourceHeight=img.naturalHeight;
  function upload(image) {
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.generateMipmap(gl.TEXTURE_2D);
    sourceWidth=image.naturalWidth;
    sourceHeight=image.naturalHeight;
  }
  upload(img);

  const {positions,planes,triangles}=terrain(view);
  const a=new Float32Array(4*count);
  const b=new Float32Array(4*count);
  makeField(b,updatePutt.contour(initial),view,planes);
  const buffers=[positions,a,b,planes].map((data,loc)=>{
    const buf=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);
    return buf;
  });
  const element=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,element);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,triangles,gl.STATIC_DRAW);
  const phase=gl.getUniformLocation(program,'phase');
  const trace=gl.getUniformLocation(program,'trace');
  const clock=gl.getUniformLocation(program,'time');
  canvas.setAttribute('aria-hidden','true');
  canvas.addEventListener('webglcontextlost',()=>{
    canvas.remove();
    if(camera.isConnected) camera.dispatchEvent(new Event('lost'));
  });
  camera.append(canvas);
  return {
    maxTexture,
    camera(sx,sy,ox,oy) {
      cameraFrame[0]=sx; cameraFrame[1]=sy;
      cameraFrame[2]=ox; cameraFrame[3]=oy;
      gl.uniform4fv(framing,cameraFrame);
    },
    // Rasterize only visible pixels, even as the lens zooms into the scene.
    viewport(width,height,budget) {
      const scale=Math.min(1,Math.sqrt(budget/(width*height)),maxTexture/Math.max(width,height));
      const w=Math.round(width*scale),h=Math.round(height*scale);
      if(!w || !h || (w===canvas.width && h===canvas.height)) return;
      canvas.width=w;
      canvas.height=h;
      gl.viewport(0,0,w,h);
    },
    upgrade(image) {
      if(gl.isContextLost() || image.naturalWidth<=sourceWidth) return;
      if(Math.max(image.naturalWidth,image.naturalHeight)>maxTexture) return;
      upload(image);
    },
    fit(width,height,budget) {
      const scale=Math.min(1,Math.max(width/sourceWidth,height/sourceHeight),
        Math.sqrt(budget/(sourceWidth*sourceHeight)));
      const w=Math.round(sourceWidth*scale), h=Math.round(sourceHeight*scale);
      if(!w || !h || (w===canvas.width && h===canvas.height)) return;
      canvas.width=w;
      canvas.height=h;
      gl.viewport(0,0,w,h);
    },
    select(contour,progress) {
      // Rapid clicks start at the currently visible state.
      if(progress>=1) a.set(b);
      else for(let k=0;k<a.length;k+=4) {
        const p=progress;
        const s=1-smooth((p-.06)/.38), f=smooth((p-.45)/.48);
        for(let j=k;j<k+3;j++) a[j]=a[j]*s+b[j]*f;
      }
      makeField(b,updatePutt.contour(contour),view,planes);
      for(const [i,data] of [[1,a],[2,b]]) {
        gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
      }
    },
    draw(time,progress,detail,shot=null) {
      if(gl.isContextLost()) return;
      gl.uniform1f(phase,progress);
      gl.uniform1f(trace,detail);
      gl.uniform1f(clock,time);
      updatePutt(shot);
      gl.drawElements(gl.TRIANGLES,triangles.length,gl.UNSIGNED_SHORT,0);
      drawFlag(view,time,...cameraFrame);
      if(!canvas.classList.contains('ready')) canvas.classList.add('ready');
    },
    destroy() {
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

function compile(gl, vs, fs) {
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  return program;
}

// The landscape contains only a bare staff. Draw the flag in a separate
// pass with no sampler or access to the landscape. The first column of
// vertices is fixed to the hoist and every row has a fixed fabric length.
const fabricVertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 st;
uniform vec2 size;
uniform vec4 hoist, camera;
uniform float clock, travel;
out vec2 uv;
out vec3 normal;
out float fold;

void main() {
  uv=st;
  float u=st.x, v=st.y;
  float t=clock;
  float gust=.5+.27*sin(t*1.13)+.16*sin(1.89*t-.52)+.07*cos(.67*t);
  float phase=3.95*t+.53*sin(t*1.13)+.32*sin(1.89*t-.52);
  float breeze=.62+.43*gust;
  // Integrate unit tangents along the warp. As a fold grows in depth
  // its projected length shortens without stretching the material.
  vec3 span=vec3(0.);
  vec3 tangent=vec3(1.,0.,0.);
  float vertical=0.;
  for(int i=0;i<12;i++) {
    float x=u*(float(i)+.5)/12.;
    float slack=smoothstep(0.,.64,x);
    float roll=8.9*x - phase - .87*v + .86*(v-.5)*x;
    float flutter=16.2*x - phase*1.55 + 1.65*v;
    float bias=3.85*v - 6.7*x + .43*sin(phase*.67);
    float theta=.08+.11*sin(1.37*t)+breeze*(
      (.23+.42*slack)*sin(roll)+.24*slack*sin(flutter)
      +.45*cos(bias)*(1.-.56*slack));
    float pitch=(.25-.16*gust)+.14*(.52-v)
      +(.06+.22*slack)*sin(roll+2.26)
      +.10*slack*cos(flutter)-.055*cos(bias);
    tangent=vec3(cos(theta)*cos(pitch),sin(pitch),sin(theta)*cos(pitch));
    span+=tangent;
    vertical+=breeze*(-.60*cos(roll)+.35*slack*cos(flutter)-1.45*sin(bias)*(1.-.56*slack));
  }
  float lengthFactor=u*hoist.z/12.;
  vec3 p=span*lengthFactor;
  p.y+=v*hoist.w;
  normal=normalize(cross(tangent,vec3(0.,hoist.w,vertical*lengthFactor)));
  fold=sin(6.7*u-3.85*v-.43*sin(phase*.67))*u;
  // Perspective and foreshortening caused by cloth curling toward the lens.
  vec2 screen=hoist.xy+p.xy/(1.-p.z*.00078);
  vec2 projected=screen/size;
  float depth=smoothstep(.28,1.,projected.y);
  projected+=(projected-vec2(.69,.61))*(.18+.82*depth)*travel;
  projected=projected*camera.xy+camera.zw;
  gl_Position=vec4(2.*projected.x-1.,1.-2.*projected.y,0.,1.);
}`;

const fabricFragment = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 normal;
in float fold;
uniform float coast;
out vec4 outColor;

void main(){
  vec2 edge=min(uv,1.-uv);
  vec2 pixel=edge/max(fwidth(uv),vec2(.0001));
  float alpha=smoothstep(.0,1.05,min(pixel.x,pixel.y));
  vec3 n=normalize(normal);
  vec3 sun=normalize(vec3(mix(-.7,.74,coast),-.49,-.94));
  float back=clamp(dot(-n,sun),0.,1.);
  float sky=.5+.5*dot(n,normalize(vec3(-.48,-.78,.42)));
  float glow=smoothstep(.04,.98,back);
  // Fine diagonal tension lines spread out from the ties at the pole.
  float gather=exp(-3.8*uv.x);
  float pleat=sin(uv.y*16.+uv.x*8.+fold)*gather;
  float shade=clamp(.10+.65*glow+.20*sky+.075*fold+.07*pleat,0.,1.);
  vec3 shadow=mix(vec3(.49,.418,.37),vec3(.57,.411,.31),coast);
  vec3 sunlit=mix(vec3(1.,.964,.87),vec3(1.,.909,.764),coast);
  vec3 color=mix(shadow,sunlit,shade);
  color+=vec3(.078,.038,.014)*glow;
  color*=.97+.03*uv.x-.035*uv.y;
  // A folded hem is less translucent than the single-ply center.
  float hem=min(edge.y,.68*edge.x);
  color*=.915+.085*smoothstep(.012,.036,hem);
  color+=.06*exp(-pow(abs(hem-.009)*121.,2.));
  color*=1.-.07*exp(-pow(abs(hem-.027)*190.,2.));
  color+=.05*pow(1.-max(n.z,0.),2.);
  outColor=vec4(color,alpha*.972);
}`;

export function createFlag(gl, landscape) {
  const fabric=compile(gl,fabricVertex,fabricFragment);
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  const columns=48, rows=22;
  const vertices=[], indices=[];
  for(let j=0;j<=rows;j++) for(let i=0;i<=columns;i++){
    vertices.push(i/columns,j/rows);
    if(!i || !j) continue;
    const a=(j-1)*(columns+1)+i-1, b=a+columns+1;
    indices.push(a,b,a+1,a+1,b,b+1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const get=name=>gl.getUniformLocation(fabric,name);
  const clock=get('clock'), travel=get('travel'), camera=get('camera');
  const size=get('size'), hoist=get('hoist'), coast=get('coast');
  return function drawFlag(view, seconds, sx=1, sy=1, ox=0, oy=0, push=true) {
    gl.useProgram(fabric);
    gl.bindVertexArray(vao);
    gl.uniform2fv(size,view.size);
    gl.uniform4fv(hoist,view.cloth);
    gl.uniform1f(coast,view.sun[0]/view.size[0]>.75?1:0);
    gl.uniform4f(camera,sx,sy,ox,oy);
    gl.uniform1f(clock,seconds);
    gl.uniform1f(travel,push?(1-Math.cos(.21*seconds))*.010:0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(landscape);
  };
}
