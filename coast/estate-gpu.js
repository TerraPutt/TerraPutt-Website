// A single texture cache shared by all Houston shots. The same three maps
// are sampled by the canvas fallback when hardware acceleration is off.
let device;
export function graphics(){
  if(device===undefined){
    try{device=create()}catch{device=null}
  }
  return device
}
function create(){
  const surface=document.createElement('canvas');
  const gl=surface.getContext('webgl2',{alpha:false,depth:false,antialias:false,stencil:false,failIfMajorPerformanceCaveat:true});
  if(!gl)return null;
  const prog=gl.createProgram();
  function shader(kind,text){
    const s=gl.createShader(kind);
    gl.shaderSource(s,'#version 300 es\n'+text);gl.compileShader(s);
    gl.attachShader(prog,s);gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER,`
    void main(){
      vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(v,0.,1.);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    precision highp sampler2D;
    uniform sampler2D plate,grass,detail;
    uniform vec4 axis,viewport,reference,origin;
    uniform vec2 tilt;
    out vec4 color;
    void main(){
      vec2 p=vec2(gl_FragCoord.x,viewport.w-gl_FragCoord.y);
      vec2 clip=(p*viewport.xy-origin.xy)/viewport.z;
      float along=dot(clip,axis.zw);
      vec3 r=vec3(dot(clip,vec2(axis.w,-axis.z)),axis.y-axis.x*along,axis.x+axis.y*along);
      // Keep projection derivatives continuous across the two texture lookups.
      vec2 uv=reference.xy+reference.z*vec2(r.x,tilt.y*r.z-tilt.x*r.y)/max(.02,dot(tilt.yx,r.yz));
      uv.x=1342.-abs(uv.x-1342.);
      vec2 world=r.xy*reference.w/max(.02,r.z);
      vec2 groundUV=(vec2(512.,0.)+vec2(world.x,origin.z-world.y)*110.+.5)/vec2(1024.,644.);
      vec3 photograph=texture(plate,(uv+.5)/vec2(1344.,756.)).rgb;
      vec4 turf=texture(grass,groundUV);
      float fibers=texture(detail,world*(537./512.)).r-128./255.;
      float grain=texture(detail,world*(188./512.)).r-128./255.;
      vec3 closeUp=turf.rgb+(fibers+grain*.58)*turf.a*vec3(1.,1.,.65);
      color=vec4(r.y*reference.w>=origin.z*r.z?photograph:closeUp,1.);
    }`);
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return null;
  gl.useProgram(prog);
  const loc=name=>gl.getUniformLocation(prog,name);
  const axis=loc('axis'),viewport=loc('viewport'),reference=loc('reference'),origin=loc('origin'),tilt=loc('tilt');
  const maps=['plate','grass','detail'].map((name,i)=>{
    const repeat=i===2;
    gl.uniform1i(loc(name),i);
    gl.activeTexture(gl.TEXTURE0+i);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const mode of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,mode,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    return (bytes,w,h)=>{
      gl.activeTexture(gl.TEXTURE0+i);
      gl.texImage2D(gl.TEXTURE_2D,0,repeat?gl.R8:gl.RGBA8,w,h,0,repeat?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(bytes.buffer));
      gl.generateMipmap(gl.TEXTURE_2D);
    }
  });
  let prior=null;
  surface.addEventListener('webglcontextlost',()=>{device=null;prior=null});
  return (params,ctx,pose,w,h,dW,dH,border)=>{
    if(gl.isContextLost())return false;
    if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;gl.viewport(0,0,w,h)}
    if(prior!==params){
      maps[0](params.image,1344,756);maps[1](params.turf,1024,644);maps[2](params.grain,512,512);
      gl.uniform4f(reference,params.cx,params.cy,params.fx,params.Z);
      gl.uniform2f(tilt,params.ca,params.sa);
      prior=params;
    }
    gl.uniform4f(axis,pose.ca,pose.sa,pose.cb,pose.sb);
    gl.uniform4f(viewport,dW/w,dH/h,pose.f,h);
    gl.uniform4f(origin,pose.u0+border,pose.v0+border,params.Q,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(gl.isContextLost())return false;
    ctx.drawImage(surface,0,0,w,h);
    return true
  }
}
