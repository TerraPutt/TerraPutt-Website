import {limitRange} from './height.js';
import {createPutt,puttShader} from './putt.js';
import {elements} from './elements.js';
import {water} from './water.js';


// Closed cubic paths in the original 2048 × 1152 photo coordinates.
// Each segment gives the two control points followed by the next anchor.
export const views = {
  coast:{
    size:[2048,1152], cloth:[1368.2,565,88,56], sun:[1805,364],
    near:[751,1011], cup:[1366.8,838.5], cupWidth:21, horizon:497, eye:3.22, focal:1530,
    photoBall:[1445.8,858,5.6], ball:[1068,951,7], bare:true, shadowX:-5.1,
    border:[[285,1063],
      [285,1005,424,970,570,925],
      [716,880,767,836,886,800],
      [1005,764,1212,741,1385,741],
      [1660,741,1877,813,1877,862],
      [1877,921,1744,954,1490,983],
      [1236,1012,1149,1072,982,1152],
      [815,1232,673,1240,544,1210],
      [415,1180,285,1132,285,1063]]
  },
  alpine:{
    size:[2048,1152], cloth:[1493,579,96,62], sun:[712,353],
    near:[900,1048], cup:[1488.8,926.5], cupWidth:27, horizon:502, eye:3.13, focal:1530,
    ball:[1168,996,7.7], bare:true, shadowX:5.8,
    border:[[517,1007],
      [517,934,698,907,897,876],
      [1096,845,1287,814,1432,814],
      [1662,814,1948,881,1948,946],
      [1948,1006,1750,1051,1517,1080],
      [1284,1109,1146,1125,976,1125],
      [747,1125,517,1084,517,1007]]
  },
  houston:{
    size:[2048,1152], cloth:[1441,554,96,62], sun:[990,364],
    near:[783,1010], cup:[1439,887.5], cupWidth:28, horizon:490, eye:3.24, focal:1530,
    ball:[1125,968,7.5], bare:true, shadowX:3.45,
    border:[[355,933],
      [355,866,552,823,552,782],
      [552,737,395,769,395,736],
      [395,717,561,707,698,712],
      [870,719,1052,743,1280,769],
      [1508,795,1691,825,1787,875],
      [1835,900,1855,922,1855,940],
      [1855,1005,1444,1072,1121,1072],
      [798,1072,355,1026,355,933]]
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
uniform float practice;
uniform vec4 framing;
out vec2 uv;
out vec3 shape;
out vec3 local;
void main() {
  float p=phase;
  float lower=smoothstep(.06,.44,p);
  float lift=smoothstep(.45,.93,p);

  shape=start.xyz*(1.-lower)+finish.xyz*lift;
  // A practice shot starts from level ground in its own fixed camera.
  // The overlay receives exactly the same eased fraction on each frame.
  if(practice>.5) shape=finish.xyz*p;
  uv=position.xy;
  local=plane.xyz;
  float height=shape.x*position.z;
  vec2 projected=vec2(uv.x,uv.y-height);
  // A slow push over the near grass. Distant headlands remain still.
  float depth=smoothstep(.28,1.,uv.y);
  float travel=(1.-practice)*(1.-cos(.21*time))*.006;
  projected+=(projected-vec2(.69,.61))*(.18+.82*depth)*travel;
  projected=projected*framing.xy+framing.zw;
  gl_Position=vec4(2.*projected.x-1.,1.-2.*projected.y,uv.y*-.7,1.);
}`;

const fragment = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec2 size, sun, cup;
uniform float time, trace, ocean;
uniform float practice;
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
    float energy=tanh((3.65+practice*1.52)*slope);
    float turf=smoothstep(.005,.58,local.z)*smoothstep(3.,8.,abs(p.x-cup.x)+max(p.y-cup.y,0.));
    vec3 tint=mix(vec3(.54,.48,.31),vec3(.37,.38,.23),step(0.,energy));
    // Preserve the white ball's diffuse highlight.
    turf*=1.-smoothstep(.39,.67,c.b);
    // Passing wind breaks up the soft edges of the tree shadows.
    float fleck=sin(dot(p,vec2(.021,.053))+.82*time+.88*sin(.018*p.x-.63*time));
    float dappling=.018*fleck*sin(.76*time+.021*p.x+.005*p.y);
    c*=1.+turf*(energy*tint+.13*turfFiber(p,footprint)+dappling);
    c+=vec3(.08,.065,.012)*turf*max(energy,0.);
    if(practice>.5) {
      // Warm raised turf and cool the low side as it settles. All shading
      // vanishes smoothly into the original photograph at the collar.
      float grade=tanh(shape.x*39.);
      float lightAmount=grade*turf*(.10+.18*trace);
      c*=1.+lightAmount*vec3(1.,.92,.65);
      c+=max(0.,lightAmount)*vec3(.15,.105,.012);
    }
    if(trace>.001) {
      float h=shape.x*31.;
      float w=max(.001,fwidth(h));
      float iso=1.-smoothstep(0.,w*1.28,abs(fract(h+.5)-.5));
      vec2 m=local.xy*1.64;
      vec2 grid=abs(fract(m+.5)-.5)/max(fwidth(m),vec2(.001));
      float line=1.-smoothstep(.03,1.13,min(grid.x,grid.y));
      float strength=trace*turf*(mix(.245,.54,practice)*line+.52*iso*smoothstep(.005,.034,w));
      c=mix(c,vec3(1.,.98,.79),strength);
    }
  }
  // Subtle veiling glare at the source, two dim internal lens reflections.
  vec2 axis=sun-.5*size;
  c+=vec3(.033,.020,.007)*spot((p-sun)/123.)*(.91+.09*cos(time*.58));
  c+=vec3(.010,.006,.002)*spot((p-sun+axis*1.43)/36.);
  c+=vec3(.005,.008,.005)*spot((p-sun+axis*1.59)/16.);
  if(practice<.5)c=playPutt(photo,p,size,c);
  outColor=vec4(c,1.);
}`;

const smooth = v => (v = Math.min(1,Math.max(0,v)), v*v*(3-2*v));
// Concentrate vertices on the grass. Keep the full mesh below WebGL's
// 16-bit primitive restart index, including the last row and column.
const cols=448, rows=144, stride=cols+1, count=stride*(rows+1);
const upperRows=12, turfTop=672;
const rowStep=height=>(height-turfTop)/(rows-upperRows);
const rowY=(row,height)=>row<upperRows ? turfTop*row/upperRows :
  turfTop+(row-upperRows)*rowStep(height);

const collarCache=new WeakMap();
function collar(view) {
  if(collarCache.has(view))return collarCache.get(view);
  const {size:[width,height],border}=view;
  // Shorten horizontal distances to account for the oblique camera.
  // Pad the field below the frame where the Pacific green continues.
  const aspect=.48, dx=width/cols*aspect, dy=rowStep(height);
  const radius=63, padding=Math.ceil(radius/dy), reach=164;
  const lines=rows-upperRows+1+2*padding, top=turfTop-padding*dy;
  const distance=new Float32Array(stride*lines).fill(reach*reach);
  const crossings=new Uint8Array(distance.length);

  // Project onto each short arc in a narrow band. Use scanline parity
  // for the sign so the inside of a concave turn stays well defined.
  function segment(x0,y0,x1,y1) {
    const ax=x0*aspect, bx=x1*aspect, vx=bx-ax, vy=y1-y0;
    const inv=1/(vx*vx+vy*vy || 1);
    const left=Math.max(0,Math.ceil((Math.min(ax,bx)-reach)/dx));
    const right=Math.min(cols,Math.floor((Math.max(ax,bx)+reach)/dx));
    const first=Math.max(0,Math.ceil((Math.min(y0,y1)-reach-top)/dy));
    const last=Math.min(lines-1,Math.floor((Math.max(y0,y1)+reach-top)/dy));
    for(let row=first;row<=last;row++) {
      const y=top+row*dy, sy=y-y0, start=row*stride;
      if((y0>y)!==(y1>y))crossings[start+Math.ceil((ax+vx*sy/vy)/dx)]^=1;
      for(let col=left;col<=right;col++) {
        const sx=col*dx-ax, dot=(sx*vx+sy*vy)*inv;
        const t=dot<0?0:dot>1?1:dot;
        const ex=sx-t*vx, ey=sy-t*vy, d=ex*ex+ey*ey;
        if(d<distance[start+col])distance[start+col]=d;
      }
    }
  }
  let [x,y]=border[0];
  for(const [u,v,s,t,ex,ey] of border.slice(1)) {
    const ox=x,oy=y;
    const n=Math.ceil((Math.hypot(u-x,v-y)+Math.hypot(s-u,t-v)+Math.hypot(ex-s,ey-t))/6);
    for(let j=1;j<=n;j++) {
      const b=j/n,a=1-b;
      const nx=a*a*a*ox+3*a*b*(a*u+b*s)+b*b*b*ex;
      const ny=a*a*a*oy+3*a*b*(a*v+b*t)+b*b*b*ey;
      segment(x,y,nx,ny);
      x=nx; y=ny;
    }
  }
  for(let row=0;row<lines;row++) {
    let inside=0;
    for(let i=row*stride;i<(row+1)*stride;i++) {
      inside^=crossings[i];
      distance[i]=(inside?1:-1)*Math.sqrt(distance[i]);
    }
  }
  // A raw closest-point distance has a ridge where two sides are equally
  // close. Smooth the distance itself before deriving either lift or light.
  function filter(input,step,spacing) {
    const out=new Float32Array(input.length);
    const r=Math.floor(radius/spacing);
    let sum=0;
    for(let k=-r;k<=r;k++) {
      const w=(1-(k*spacing/radius)**2)**3;
      sum+=w;
      // Clamp a horizontal tap to its row at the image edge. The vertical
      // pass already has a full kernel of padding above and below the turf.
      const shift=k*step, horizontal=step===1;
      const first=horizontal?0:padding, last=horizontal?lines:lines-padding;
      for(let row=first;row<last;row++) {
        const start=row*stride, end=start+cols;
        const lo=horizontal ? Math.max(start,start-shift) : start;
        const hi=horizontal ? Math.min(end,end-shift) : end;
        for(let i=start;i<lo;i++)out[i]+=input[start]*w;
        for(let i=lo;i<=hi;i++)out[i]+=input[i+shift]*w;
        for(let i=hi+1;i<=end;i++)out[i]+=input[end]*w;
      }
    }
    for(let i=0;i<out.length;i++)out[i]/=sum;
    return out;
  }
  const soft=filter(filter(distance,1,dx),stride,dy);
  const weights=new Float32Array(count);
  for(let i=upperRows*stride;i<count;i++) {
    const j=i+(padding-upperRows)*stride;
    if(distance[j]<=0)continue;
    // Quintic ease gives zero first and second derivatives at both ends.
    const w=Math.max(0,Math.min(1,(soft[j]-5)/88));
    weights[i]=smooth(distance[j]/16)*w*w*w*(10+w*(6*w-15));
  }
  collarCache.set(view,weights);
  return weights;
}

function terrain(view) {
  const {size:[width,height],cup,horizon,eye}=view;
  const positions=new Float32Array(4*count);
  const planes=new Float32Array(4*count);
  const triangles=new Uint16Array(cols*rows*6);
  const mask=collar(view);
  // Back-project onto the ground, then align the playing axis to the pin.
  const ground=(x,y)=>[(x-width*.5)*eye/(y-horizon),view.focal*eye/(y-horizon)];
  const [nx,nz]=ground(...view.near);
  const [ax,az]=ground(...cup);
  const length=Math.hypot(ax-nx,az-nz);
  const co=(ax-nx)/length, si=(az-nz)/length;
  let element=0;
  for(let row=0;row<=rows;row++) {
    const py=rowY(row,height);
    // Keep the photo covering the viewport even for positive lift at the crop.
    const projection=Math.max(0,py-horizon)/(eye*height)*smooth((height-py)/64);
    for(let col=0;col<=cols;col++) {
      const index=row*stride+col, k=index*4, u=col/cols;
      positions[k]=u;
      positions[k+1]=py/height;
      positions[k+2]=projection;
      if(row>=upperRows) {
        const [gx,gz]=ground(u*width,py);
        planes[k]=((gx-ax)*si-(gz-az)*co)*.86;
        planes[k+1]=3.3+((gx-ax)*co+(gz-az)*si)*6.9/length;
        planes[k+2]=mask[index];
      }
      if(col && row) {
        const i=index-stride-1;
        triangles[element++]=i; triangles[element++]=i+1; triangles[element++]=index;
        triangles[element++]=i; triangles[element++]=index; triangles[element++]=index-1;
      }
    }
  }
  return {positions,planes,triangles};
}

function makeField(data,contour,view,planes) {
  const [width,height]=view.size;
  for(let k=0;k<data.length;k+=4) {
    const elevation=planes[k+2] ? contour.height(planes[k]/3.5,planes[k+1]/5.5) : 0;
    data[k]=Math.max(-.36,Math.min(.36,elevation))*planes[k+2];
  }
  limitRange(data,4);
  for(let row=upperRows;row<=rows;row++) {
    const m=(rowY(row,height)-view.horizon)/view.eye;
    const next=row<rows ? 4*stride : 0;
    const sx=m*cols/(2*width), sy=-m*2.45/((next?2:1)*rowStep(height));
    for(let k=4*row*stride;k<4*(row+1)*stride;k+=4) {
      const w=planes[k+2];
      if(!w)continue;
      // Keep full light on the breaks, but soften the part of the slope
      // introduced solely by blending back down to the photographed turf.
      const rim=.64*data[k];
      data[k+1]=sx*(w*(data[k+4]-data[k-4])-rim*(planes[k+6]-planes[k-2]));
      data[k+2]=sy*(w*(data[k+next]-data[k-4*stride])-rim*(planes[k+next+2]-planes[k-4*stride+2]));
    }
  }
}

// Project one triangle of the demo mesh, including the smooth collar.
function sampleLift(view,positions,b) {
  const [w,h]=view.size;
  const dy=rowStep(h);
  return (x,y)=>{
    if(x<=0||x>=w||y<=turfTop||y>=h)return 0;
    const u=cols*x/w,v=upperRows+(y-turfTop)/dy;
    const col=Math.floor(u),row=Math.floor(v),i=4*(row*stride+col);
    const s=u-col,t=v-row;
    const z=k=>b[k]*positions[k+2]*h;
    return (1-Math.max(s,t))*z(i)+Math.min(s,t)*z(i+4*stride+4)
      +Math.abs(s-t)*z(i+(s>t?4:4*stride));
  };
}

// In an embedded viewer without WebGL the same field can be rasterised
// in software. Precompute displacement, shading and mesh lines for just
// the rows containing playable turf. Leave the rest of the photo alone.
export function softwareGreen(ctx,view,shape,scale,left,top){
  const {positions,planes}=terrain(view),b=new Float32Array(4*count);
  makeField(b,shape,view,planes);
  const lift=sampleLift(view,positions,b);
  const [width,height]=view.size,w=ctx.canvas.width;
  const y0=Math.max(0,Math.floor((turfTop-top)*scale));
  const h=ctx.canvas.height-y0;
  const base=ctx.getImageData(0,y0,w,h),src=base.data;
  const frame=ctx.createImageData(w,h),dst=frame.data;
  dst.set(src);
  const dz=new Float32Array(w*h),sun=new Float32Array(w*h),mesh=new Float32Array(w*h);
  const dy=rowStep(height),gx=cols/(width*scale),gy=1/(dy*scale);
  const lightX=view.sun[0]>1500?.49:-.26;
  for(let y=0;y<h;y++){
    const v=upperRows+((y0+y+.5)/scale+top-turfTop)/dy;
    if(v<upperRows||v>=rows)continue;
    const row=Math.floor(v),fy=v-row;
    for(let x=0;x<w;x++){
      const u=(left+(x+.5)/scale)*cols/width;
      const col=Math.floor(u),fx=u-col,k=4*(row*stride+col);
      if(col<0||col>=cols)continue;
      const p=k+4*stride;
      const at=(buf,off)=>((1-fx)*buf[k+off]+fx*buf[k+off+4])*(1-fy)
        +((1-fx)*buf[p+off]+fx*buf[p+off+4])*fy;
      const mask=smooth((at(planes,2)-.005)/.575);
      if(mask<.001)continue;
      const i=y*w+x,z=at(b,0);
      dz[i]=z*at(positions,2)*height*scale;
      const slope=-lightX*at(b,1)-.87*at(b,2);
      sun[i]=mask*(.49*Math.tanh(slope*5.17)+.105*Math.tanh(z*39));
      let d=1000;
      for(let a=0;a<2;a++){
        const m=at(planes,a);
        const fwidth=gx*Math.abs(planes[k+a+4]-planes[k+a])+gy*Math.abs(planes[p+a]-planes[k+a]);
        d=Math.min(d,Math.abs(m-Math.round(m*1.64)/1.64)/(fwidth+.000001));
      }
      mesh[i]=.55*mask*(1-smooth((d-.03)/1.1));
    }
  }
  return {lift,draw(amount,ink) {
    for(let i=0;i<w*h;i++){
      if(!sun[i]&&!dz[i]&&!mesh[i])continue;
      const f=amount*dz[i],off=Math.floor(f),t=f-off;
      const a=Math.min(src.length-4,Math.max(0,4*(i+w*off)));
      const c=Math.min(src.length-4,a+4*w);
      const bright=1+amount*sun[i]*(1+ink*.74),wire=ink*mesh[i];
      for(let ch=0;ch<3;ch++){
        const value=src[a+ch]+(src[c+ch]-src[a+ch])*t;
        dst[4*i+ch]=value*bright*(1-wire)+wire*(ch===2?201:250);
      }
    }
    ctx.putImageData(frame,0,y0);
  }};
}

export function createScene(camera,img,place,initial,practice=false) {
  const view=views[place];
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
  uniform('practice',Number(practice));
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
    // Sample the exact projected triangle under a practice ball or line.
    // Both ends of the putt follow the smoothly tapered edge of the green.
    lift:sampleLift(view,positions,b),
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
      drawFlag(view,time,...cameraFrame,!practice);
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
    gl.uniform1f(travel,push?(1-Math.cos(.21*seconds))*.006:0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(landscape);
  };
}
