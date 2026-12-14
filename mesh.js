// Shared indexed height field. The GPU only needs new height samples when
// the chosen contour changes. Displacement, projection and lighting run on draw.
import { clamp, smooth } from './contours.js';

export function gpu(canvas, vertex, fragment, alpha = false) {
  const gl = canvas.getContext('webgl2', {alpha, antialias:alpha, powerPreference:'low-power'});
  if (!gl) throw new Error('WebGL 2 unavailable');
  const program = gl.createProgram();
  function attach(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,vertex);
  attach(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const locations = new Map();
  function uniform(name,...values) {
    if (!locations.has(name)) locations.set(name,gl.getUniformLocation(program,name));
    gl['uniform' + values.length + 'f'](locations.get(name),...values);
  }
  function resize(scale, maxPixels) {
    const {clientWidth:w,clientHeight:h} = canvas;
    if (!w || !h) return;
    const dpr = Math.min(scale, Math.sqrt(maxPixels / (w*h)));
    const width = Math.round(w*dpr), height = Math.round(h*dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0,0,width,height);
    }
  }
  return {gl,uniform,resize};
}

export const heightShader = `
  layout(location=0) in vec4 point;
  layout(location=1) in vec4 field;
  layout(location=2) in vec4 slope;
  uniform float phase;
  vec2 gradient(){
    float t = clamp((phase - field.z*.16)/.84,0.,1.);
    return slope.xy*(1.-smoothstep(.065,.47,t)) + slope.zw*smoothstep(.48,.91,t);
  }
  // A slight preload, lower to level, then let the new relief travel
  // out across the green and ease back from a small overshoot.
  float elevation() {
    float t = clamp((phase - field.z*.16)/.84,0.,1.);
    float drop = 1.-smoothstep(.065,.47,t);
    float rise = smoothstep(.48,.91,t);
    return field.x*drop + field.y*rise
      + .023*field.w*(smoothstep(.90,.94,t)-smoothstep(.94,1.,t))
      - .016*field.w*(smoothstep(0.,.08,t)-smoothstep(.08,.36,t));
  }`;

export function grid(gl, columns, rows, vertexAt) {
  const count = (columns+1)*(rows+1);
  const points = new Float32Array(count*4);
  const fields = new Float32Array(count*4);
  const slopes = new Float32Array(count*4);
  const coords = new Float32Array(count*2);
  const indices = new Uint16Array(columns*rows*6);
  let n=0, j=0;
  for (let row=0; row<=rows; row++) {
    for (let col=0; col<=columns; col++,n++) {
      const [s,t,x,y,weight] = vertexAt(col/columns,row/rows,col,row);
      points.set([s,t,x,y],4*n);
      coords.set([x,y],2*n);
      fields[4*n+2]=clamp(Math.hypot(x,y)*.16);
      fields[4*n+3]=weight;
      if (col && row) {
        const a=n-columns-2;
        indices.set([a,a+1,n, a,n,n-1],j);
        j+=6;
      }
    }
  }
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  function attribute(location,data) {
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,4,gl.FLOAT,false,0,0);
    return buffer;
  }
  const positions=attribute(0,points);
  const heights=attribute(1,fields);
  const gradients=attribute(2,slopes);
  const elements=gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  return {
    set(contour, phase=1) {
      for (let i=0;i<count;i++) {
        const k=4*i;
        const t=clamp((phase-fields[k+2]*.16)/.84);
        // Start interrupted transitions from their current relief.
        fields[k]=fields[k]*(1-smooth((t-.065)/.405)) + fields[k+1]*smooth((t-.48)/.43);
        fields[k+1]=contour.height(coords[i*2],coords[i*2+1])*fields[k+3];
      }
      // Central differences in the play plane yield a smooth normal at
      // each vertex, including on the perspective-projected garden mesh.
      const stride=columns+1;
      for (let i=0;i<count;i++) {
        const a=i%stride===0?i:i-1, b=i%stride===columns?i:i+1;
        const c=i<stride?i:i-stride, d=i>=count-stride?i:i+stride;
        const ux=coords[2*b]-coords[2*a], uy=coords[2*b+1]-coords[2*a+1];
        const vx=coords[2*d]-coords[2*c], vy=coords[2*d+1]-coords[2*c+1];
        const det=ux*vy-vx*uy;
        if(Math.abs(det)<1e-8) continue;
        for (let j=0;j<2;j++){
          const du=fields[4*b+j]-fields[4*a+j],dv=fields[4*d+j]-fields[4*c+j];
          slopes[4*i+2*j]=(du*vy-dv*uy)/det;
          slopes[4*i+2*j+1]=(dv*ux-du*vx)/det;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,gradients);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,slopes);
      gl.bindBuffer(gl.ARRAY_BUFFER,heights);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,fields);
    },
    draw() {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteVertexArray(vao);
      for (const buffer of [positions,heights,gradients,elements]) gl.deleteBuffer(buffer);
    }
  };
}
