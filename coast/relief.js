import {limitRange} from './height.js';
import { contours } from './contours.js';

// A scale model of the selected surface. Two height fields stay resident while
// the green moves, so rotating it or changing the light never resamples the turf.
const grid = 160;
const segments = 192;
const rings = 80;
const tau = Math.PI * 2;
const ease = t => t*t*(3 - 2*t);

function edge(a) {
  const r = 1 + .085*Math.sin(2*a+.9) + .055*Math.sin(3*a+2.1) + .035*Math.sin(5*a+4.2);
  return [3.5*r*Math.cos(a), 5.5*r*Math.sin(a)];
}

function field(index) {
  const { height } = typeof index === 'number' ? contours[index] : index;
  const values = new Float32Array(grid*grid);
  for (let i = 0; i < values.length; i++) {
    values[i] = height((i%grid+.5)*2.4/grid-1.2, (Math.floor(i/grid)+.5)*2.4/grid-1.2);
  }

  // The editor already clamps the complete field, including its perimeter.
  if (index?.id === 'custom') return values;
  const mask=new Float32Array(values.length);
  for(let i=0;i<values.length;i++) {
    const x=((i%grid)+.5)*2.4/grid-1.2, y=(Math.floor(i/grid)+.5)*2.4/grid-1.2;
    const [ex,ey]=edge(Math.atan2(y,x));
    if(Math.hypot(x,y)<=Math.hypot(ex/3.5,ey/5.5)) mask[i]=values[i];
  }
  const {low,high,gain}=limitRange(mask);
  for(let i=0;i<values.length;i++)
    values[i]=Math.min(high,Math.max(low,values[i]))*gain;
  return values;
}

const vertex = `#version 300 es
in vec3 point;
uniform sampler2D previous, selected;
uniform float blend;
uniform vec4 view;
uniform vec2 fit;
uniform float lift;
uniform highp int layer;
out vec3 world, normal;
out vec2 uv;
out float radius, inset;

float sampleAt(highp sampler2D h, vec2 at) {
  vec2 a = at * vec2(textureSize(h,0)) - .5;
  ivec2 ij=ivec2(floor(a));
  vec2 f=fract(a);
  return mix(mix(texelFetch(h,ij,0).r, texelFetch(h,ij+ivec2(1,0),0).r,f.x),
             mix(texelFetch(h,ij+ivec2(0,1),0).r, texelFetch(h,ij+ivec2(1,1),0).r,f.x),f.y);
}
float elevation(vec2 p) {
  vec2 at = .5 + p / vec2(8.4, 13.2);
  return mix(sampleAt(previous,at),sampleAt(selected,at),blend);
}

void main() {
  vec2 p = point.xy;
  radius = point.z;
  uv = vec2(0.);
  float z = -.59;
  if (layer == 1) {
    float top = elevation(p);
    z = mix(top, -.58, max(radius - 1., 0.));
    inset = top-z;
    vec2 v = vec2(.045, 0.);
    normal = normalize(vec3(elevation(p-v)-elevation(p+v),
      elevation(p-v.yx)-elevation(p+v.yx), .09));
  } else if (layer >= 2) {
    // The pin and ball face the camera. Their feet always follow the surface.
    p = vec2(0., layer == 2 ? 3.30 : -3.74);
    z = elevation(p);
    vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1);
    uv = layer == 2 ? mix(vec2(-.07,-.02), vec2(1.,2.04),corner)
                    : mix(vec2(-.10,-.02), vec2(.10,.20),corner);
  }
  world = vec3(p,z);
  float x = dot(p,view.xy);
  float y = dot(p,vec2(-view.y,view.x));
  vec2 screen = vec2(x, y*view.z + z*view.w + lift) + uv;
  float depth = y*view.w - z*view.z - uv.y * view.z / view.w;
  gl_Position = vec4(screen*fit, (depth - (layer >= 2 ? .12 : 0.))*.09, 1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 world, normal;
in vec2 uv;
in float radius, inset;
uniform highp int layer;
uniform vec4 view;
uniform float time;
uniform sampler2D grain;
out vec4 color;

vec3 lawn() {
  vec2 p = world.xy;
  vec3 n = normalize(normal);
  float sun = dot(n, normalize(vec3(-.24, .85, .51)));
  float light = smoothstep(-.09, .95, sun);
  float mow = sin(7.2 * p.x + 1.15 * p.y);
  float stripe = smoothstep(-.25,.25,mow) - .5;
  vec2 fibre = texture(grain,p * .14).rg - .5;
  float noise = fibre.x + .20 * (texture(grain,p*.031).g - .5);
  float pool = smoothstep(-5.,4.,dot(p,vec2(-.39,1.)));
  vec3 grass = mix(vec3(.026,.148,.093),vec3(.575,.74,.30), light*light);
  grass *= mix(vec3(.80,.89,1.),vec3(1.32,1.18,.96),pool);
  grass += .033*stripe + .19*noise;
  // Trimmed fringe, fine edge and altitude lines at 3 cm intervals.
  float fringe = smoothstep(.931,.937,radius);
  grass = mix(grass,grass * vec3(.60,.77,.78) + fibre.y*.095,fringe);
  grass += .065 * smoothstep(.985,.997,radius);
  float h = world.z/.03;
  float dx = max(.0001,fwidth(h));
  float line = 1. - smoothstep(.04,.86,abs(fract(h)-.5)/dx);
  grass = mix(grass,vec3(.99,.96,.8),.27*line*(1.-fringe)*(1.-smoothstep(.42,1.,dx)));

  // Directional shadows track the lens-facing flag and ball.
  vec2 toCup = p - vec2(0.,3.30);
  vec2 axis = normalize(vec2(.24,-.85));
  float along = dot(toCup,axis);
  float across = length(toCup - axis*along);
  float shade = (1. - smoothstep(.006, .028+.028*abs(along),across))
             * (1. - smoothstep(2.88,3.05,along)) * step(0.,along);
  vec2 cloth = toCup - axis*2.66;
  mat2 basis = mat2(view.xy,axis);
  float det = determinant(basis);
  vec2 local = abs(det) < .05 ? vec2(2.) : inverse(basis)*cloth;
  vec2 flag = abs(local - vec2(.405,-.05))-vec2(.37,.33);
  shade += .55 * (1.-smoothstep(-.10,.14,max(flag.x,flag.y))) * smoothstep(.05,.24,abs(det));
  vec2 toBall = p - vec2(0.,-3.74);
  shade += 1. - smoothstep(.02,.105,length(toBall));
  shade += .84 * (1.-smoothstep(.045,.117,length(toBall-axis*.113)));
  grass *= 1. - min(1.,shade)*.48;
  float cup = length(toCup);
  grass = mix(grass,vec3(.90,.88,.73),1.-smoothstep(.099,.116,cup));
  return mix(grass,vec3(.025,.056,.026),1.-smoothstep(.070,.087,cup));
}

vec3 plinth() {
  vec3 n = normalize(cross(dFdx(world),dFdy(world)));
  float bounce = dot(n,vec3(-.35,.48,.0))+.55;
  float foot = smoothstep(-.58,-.43,world.z);
  vec3 body = mix(vec3(.043,.08,.064),vec3(.195,.25,.212),bounce) * (.57+.43*foot);
  float glint = pow(max(0., dot(n,vec3(-.56,-.83,0.))),12.);
  body *= .64 + .36*smoothstep(.01,.08,inset);
  body += .052*glint;
  float seam = 1.-smoothstep(.004,.014+fwidth(inset)*.4,abs(inset-.052));
  return mix(body,vec3(.89,.77,.48)*(.48+.5*bounce+.4*glint),seam*.81);
}

vec3 pin() {
  float x = uv.x, y = uv.y;
  float ripple = sin(10.*x - time*2.45);
  float hem = y + .11*x - x*(.058*ripple+.035*sin(4.*x-time*3.6));
  if (x >= .0 && x <= .79+.037*sin(8.*y+time*3.) && hem > 1.355 && hem < 1.84) {
    float weave = .86 + (.13+.06*x)*cos(10.*x-time*2.45) + .045*sin(x*19.-time*4.);
    float trim = smoothstep(.0,.023,min(hem-1.355,1.84-hem));
    return vec3(1.,.986,.913)*weave*(.87+.13*trim);
  }
  if (abs(x) > .018 || y > 1.88) discard;
  return vec3(.12,.16,.134) + .22*exp(-pow(abs(x+.009)*135.,2.));
}

void main() {
  if (layer == 0) {
    float d = max(0.,radius-.975);
    color = vec4(.084,.106,.06,.30*exp(-40.*d) + .21*exp(-10.*d));
  } else if (layer == 1) {
    color = vec4(radius <= 1. ? lawn() : plinth(),1.);
  } else if (layer == 2) {
    color = vec4(pin(),1.);
  } else {
    vec2 d = (uv - vec2(.0,.071))/.079;
    if (dot(d,d) > 1.) discard;
    vec3 n = vec3(d, sqrt(1.-dot(d,d)));
    float v = dot(n,normalize(vec3(.36,.88,.38)));
    color = vec4(vec3(1.,.99,.98)*(.68+.35*smoothstep(-.75,.58,v)),1.);
  }
}`;

function renderer(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const uniform = name => gl.getUniformLocation(program,name);
  const layer = uniform('layer'), view = uniform('view'), fit = uniform('fit');
  const lift = uniform('lift'), blend = uniform('blend'), time = uniform('time');

  // Within a ring, corresponding sample points trace the same polar ray.
  // Duplicate the outer ring for the vertical return and the soft contact shadow.
  const vertices = [], indices = [];
  const outline = Array.from({length:segments}, (_,i) => edge(i*tau/segments));
  function ring(size, value, connect) {
    const start = vertices.length/3;
    outline.forEach(([x,y],i) => {
      vertices.push(x*size,y*size,value);
      if (connect) {
        const a = start+i, b = start+(i+1)%segments;
        indices.push(a,b,a-segments,b,b-segments,a-segments);
      }
    });
  }
  for (let i=0;i<=rings;i++) ring(i/rings,i/rings,i>0);
  ring(1,2,true);
  const bodyCount = indices.length;
  ring(.96,.96,false);
  for (let i=1;i<=24;i++) ring(.96+i*.024,.96+i*.024,true);
  const points = gl.getAttribLocation(program,'point');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(points);
  gl.vertexAttribPointer(points,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
  for (const [unit,name] of ['previous','selected','grain'].entries()) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.uniform1i(uniform(name),unit);
  }
  const texels = Uint8Array.from({length:512*512*2},()=>Math.random()*256);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,512,512,0,gl.RG,gl.UNSIGNED_BYTE,texels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return {
    upload(unit,values) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,grid,grid,0,gl.RED,gl.FLOAT,values);
    },
    draw(yaw,amount,seconds) {
      const w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
      const cos=Math.cos(yaw), sin=Math.sin(yaw);
      const tilt = .55;
      let width=0, top=3.3*cos*Math.sin(tilt)+2.32, bottom=0;
      for (const [x,y] of outline) {
        const v = (y*cos - x*sin)*Math.sin(tilt);
        width = Math.max(width,Math.abs(x*cos+y*sin));
        top = Math.max(top,v+.45);
        bottom = Math.min(bottom,v-.90);
      }
      const scale = Math.min(.92*w/(2*width),.94*h/(top-bottom));
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(view,cos,sin,Math.sin(tilt),Math.cos(tilt));
      gl.uniform2f(fit,2*scale/w,2*scale/h);
      gl.uniform1f(lift,-(top+bottom)/2);
      gl.uniform1f(blend,amount);
      gl.uniform1f(time,seconds);
      gl.uniform1i(layer,0);
      gl.drawElements(gl.TRIANGLES,indices.length-bodyCount,gl.UNSIGNED_SHORT,2*bodyCount);
      gl.uniform1i(layer,1);
      gl.drawElements(gl.TRIANGLES,bodyCount,gl.UNSIGNED_SHORT,0);
      for(let i=2;i<=3;i++) {
        gl.uniform1i(layer,i);
        gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      }
    },
  };
}

// On devices with WebGL turned off the same heights are still explorable as
// an architectural section drawing, with identical camera and interaction.
function drawing(canvas) {
  const ctx = canvas.getContext('2d');
  const fields = [];
  const curve = Array.from({length:segments}, (_,i)=>edge(tau*i/segments));
  return {
    upload(unit, values) { fields[unit]=values; },
    draw(yaw, amount) {
      const {width:w,height:h} = canvas;
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const scale = Math.min(w/11.6,h/7.35);
      const project = (x,y) => {
        const u = grid*(x/8.4+.5)-.5, v = grid*(y/13.2+.5)-.5;
        const i = Math.floor(u)+grid*Math.floor(v);
        const dx = u%1, dy = v%1;
        const value = j=>fields[0][j]*(1-amount)+fields[1][j]*amount;
        const z = (value(i)*(1-dx)+value(i+1)*dx)*(1-dy)
                + (value(i+grid)*(1-dx)+value(i+grid+1)*dx)*dy;
        return [w/2+scale*(x*c+y*s), h*.54-scale*((y*c-x*s)*.52+z*Math.sqrt(1-.52*.52))];
      };
      ctx.clearRect(0,0,w,h);
      const fill=ctx.createLinearGradient(0,h,w,0);
      fill.addColorStop(0,'#102e23');
      fill.addColorStop(1,'#54753b');
      ctx.strokeStyle='rgba(255,245,203,.55)';
      ctx.lineWidth=scale*.014;
      for(let j=0;j<28;j++) {
        ctx.beginPath();
        for(const [x,y] of curve) {
          ctx.lineTo(...project(x*(1-j/28),y*(1-j/28)));
        }
        ctx.closePath();
        if (!j) {
          ctx.save();
          ctx.shadowBlur=scale*.35;
          ctx.shadowOffsetY=scale*.32;
          ctx.shadowColor='rgba(0,16,7,.36)';
          ctx.fillStyle=fill;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
      }
      const [x,y]=project(0,3.3);
      ctx.fillStyle='#172b1e';
      ctx.fillRect(x,y-1.7*scale,.04*scale,1.7*scale);
      ctx.save();
      ctx.translate(x,y-1.7*scale);
      ctx.scale(scale,scale);
      ctx.beginPath();
      ctx.moveTo(.04,0);
      ctx.bezierCurveTo(.37,-.12,.51,.18,.81,.07);
      ctx.lineTo(.81,.52);
      ctx.bezierCurveTo(.51,.63,.37,.33,.04,.45);
      ctx.fillStyle='#c4a06a';
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(...project(0,-3.74),.085*scale,0,tau);
      ctx.fillStyle='#fff';
      ctx.fill();
    },
  };
}

export function createRelief(canvas, initialIndex = 0) {
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false});
  let model = gl ? renderer(gl) : drawing(canvas);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let yaw = .98, desired = yaw, pointer = null, index = initialIndex;
  let from = field(index), to = from, amount = 1;
  let started = -Infinity, last = 0, visible = false, frame = 0, breezeUntil = 0;

  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!visible || document.hidden || gl?.isContextLost()) return;
    const dt = Math.min(64,now-last);
    last = now;
    const turns = desired-yaw;
    yaw += reduced.matches || Math.abs(turns)<.0002 ? turns : turns*(1-Math.exp(-dt/52));
    amount = reduced.matches ? 1 : ease(Math.max(0,Math.min(1,(now-started)/1250)));
    const breeze = gl && !reduced.matches && now<breezeUntil;
    model.draw(yaw,amount,reduced.matches ? 0 : now*.001);
    if (breeze || amount<1 || yaw!==desired) schedule();
  }
  function refresh() {
    model.upload(0,from);
    model.upload(1,to);
    schedule();
  }
  function turn(radians) {
    desired += radians;
    breezeUntil = performance.now()+1200;
    schedule();
  }
  new ResizeObserver(([entry])=>{
    const { width, height } = entry.contentRect;
    const ratio = Math.min(2,Math.max(1.5,devicePixelRatio),1800/width);
    canvas.width = Math.round(width*ratio);
    canvas.height = Math.round(height*ratio);
    schedule();
  }).observe(canvas);
  new IntersectionObserver(([entry])=>{
    visible = entry.isIntersecting;
    if (visible) turn(0);
  }).observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
  canvas.addEventListener('webglcontextrestored',()=>{
    model = renderer(gl);
    refresh();
  });
  document.addEventListener('visibilitychange',schedule);
  reduced.addEventListener('change',schedule);
  canvas.style.touchAction='pan-y';
  canvas.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = { id:e.pointerId, x:e.clientX };
  });
  canvas.addEventListener('pointermove',e=>{
    if (e.pointerId!==pointer?.id) return;
    turn((e.clientX-pointer.x)*tau/canvas.clientWidth);
    pointer.x=e.clientX;
  });
  canvas.addEventListener('lostpointercapture',()=>{ pointer=null; });
  canvas.addEventListener('keydown',e=>{
    if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    turn((e.key==='ArrowLeft'?-1:1)*tau/12);
  });
  refresh();
  return function select(next, immediate = false) {
    if (next===index && !immediate) return;
    from = amount===1 ? to : from.map((h,i)=>h+(to[i]-h)*amount);
    to = field(next);
    index = next;
    amount = immediate || reduced.matches ? 1 : 0;
    started = amount ? -Infinity : performance.now();
    breezeUntil = started+2300;
    refresh();
  };
}
