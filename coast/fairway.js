// A separate eye-height camera. Metres, with x across the green, y up the
// putting line and z above the turf. The lens has room to look around before
// the edge of the sensor is reached. The sky plate has no near-field parallax.
import {estatePhoto,groundEdge,pinFrame} from './estate.js';
import {estateScene} from './estate-surface.js';
const pi=Math.PI, max=Math.max, min=Math.min, rad=pi/180;
export const clamp=(v,lo=0,hi=1)=>max(lo,min(hi,v));
export const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
function newLayer(w,h){
  const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
let noise;
function seed(){
  noise=new Float32Array(65536);
  let t=260610;
  for(let i=0;i<65536;i++){t^=t<<13;t^=t>>>17;t^=t<<5;noise[i]=(t>>>0)/4294967296-.5}
}
function field(x,y){
  let i=Math.floor(x),j=Math.floor(y),s=x-i,t=y-j;
  s*=s*(3-2*s);t*=t*(3-2*t);
  let a=(i&255)|((j&255)<<8),b=((i+1)&255)|((j&255)<<8);
  return (noise[a]*(1-s)+noise[b]*s)*(1-t)+(noise[(a+256)&65535]*(1-s)+noise[(b+256)&65535]*s)*t;
}
function mesh(hole,zero){
  const heights=new Float32Array(257*193);
  for(let i=0;i<257;i++)for(let j=0;j<193;j++)heights[i+j*257]=hole.height((i-128)/16,(j-64)/16)-zero;
  return (x,y)=>{
    let u=clamp(128+x*16,0,255.999),v=clamp(64+y*16,0,191.999);
    let i=u|0,j=v|0,id=i+j*257,p=u-i,q=v-j;
    return (1-q)*((1-p)*heights[id]+p*heights[id+1])+q*((1-p)*heights[id+257]+p*heights[id+258]);
  }
}
export function fairway(w,h,place,photo,hole,guest=false,address=false,overview=false){
  if(address)return {ground:mesh(hole,hole.height(0,0)),sun:place==='coast'?1:-1};
  if(!noise)seed();
  const slim=w/h<.9, coast=place==='coast',alpine=place==='alpine',sun=coast?1:-1;
  const estate=place==='houston'?estatePhoto(w,h):null;
  // Step back with a longer lens for editing. Even the back of the lobe
  // must be a finite, reachable piece of the playing surface.
  const spanToCup=2.4*hole.length;
  const wide=Math.max(.0,Math.min(1,(w/h-.7)/.8));
  const lateral=guest?(slim?.038:.26):.055+.127*wide;
  const eye=estate?[lateral*spanToCup,hole.length-spanToCup,.39*spanToCup]:
    overview?[.25,-1.41,1.37]:guest?[.86,-2.72,1.39]:[.21,-.98,1.32];
  const [X,Y,Z]=eye;
  const yaw=estate?0:overview?-.088:guest?-.306:-.105,pitch=estate?Math.atan(.39):(overview?19:guest?14:slim?28.6:27.6)*rad;
  const si=Math.sin(yaw),co=Math.cos(yaw),sn=Math.sin(pitch),cs=Math.cos(pitch);
  const f=estate?max((guest?1.05:slim?1.195:1.34)*h,min(.40*w,1.54*h)):
    (overview?(slim?.51:.624):guest?min(.85,w/h*.94+.17):slim?.558:.548)*h;
  let cx=.5*w+(guest?(slim?.059:.034):0)*h,cy=(overview?(slim?.451:.47):guest?.5:slim?.459:.489)*h;
  const original=hole.original||hole;
  const z0=original.height(0,0),ground=mesh(original,z0);
  const current=hole.original?(x,y)=>hole.height(x,y)-z0:ground;
  const base=(x,y,z=0)=>{
    const a=x-X,b=y-Y,d=a*si+b*co;
    const scale=f/max(.08,d*cs-(z-Z)*sn);
    return [cx+scale*(a*co-b*si),cy-scale*(d*sn+(z-Z)*cs),scale];
  };
  const cupZ=ground(0,hole.length);
  if(estate){
    const pin=base(0,hole.length,cupZ);
    cx+=estate.pinX-pin[0];cy+=estate.pinY-pin[1];
  }
  const horizon=cy-f*sn/cs;
  const padX=Math.ceil(max(54,w*.055)),padY=Math.ceil(max(60,h*.088));
  const W=w+2*padX,H=h+2*padY,ratio=min(1.9,devicePixelRatio,Math.sqrt(2860000/(W*H)));
  const turf=newLayer(Math.ceil(W*ratio),Math.ceil(H*ratio));
  const g=turf.getContext('2d',{alpha:true,willReadFrequently:true});
  const sw=turf.width,sh=turf.height;
  // Keep a stable, tiled microstructure in ground space as gaze moves.
  const limit=hole.length+2.42+(guest?.86:0),mid=base(0,limit,ground(0,limit))[1];
  let mask,footprint;
  const sky=newLayer(sw,estate?sh:Math.ceil((mid+padY+h*.18)*ratio));
  const k=sky.getContext('2d');
  if(estate){
    const ref={ca:sn,sa:cs,cb:0,sb:1,u0:cx,v0:cy,f};
    const origin={X,Y,Z,co,si,overview:true};
    const scene=estateScene(photo,estate,ref,ground,origin,original);
    footprint=groundEdge(scene.params,origin);mask=footprint(base);
    scene.paint(k,ref,sw,sh,ratio,padX,padY);
  }else{
  const grassTop=Math.floor((mid+padY-.012*h)*ratio);
  const surface=g.createImageData(sw,sh-grassTop),pixels=surface.data;
  let r=0,rand=32255;
  const align=coast?1:alpine?-.73:-.51;
  for(let j=grassTop;j<sh;j++){
    const py=j/ratio-padY,dy=(py-cy)/f;
    const y0=(cs-sn*dy)/(sn+dy*cs),dep=1/(sn+dy*cs);
    const softness=clamp((py-mid)/(.27*h));
    for(let i=0;i<sw;i++,r+=4){
      const px=i/ratio-padX;
      const dx=(px-cx)/f,dx0=dx*dep;
      const a=dx0*co+y0*si, b=y0*co-dx0*si;
      let x=X+a*Z,y=Y+b*Z;
      const z=ground(x,y);
      x-=a*z;y-=b*z;
      const u=(px-w*.503)/w;
      // The far collar rises gently around the edge of the green.
      const edge=py-mid-h*(.136*u*u+.004*Math.sin(8*u+.3)+.003*Math.sin(u*14));
      const trim=max(.65,1.5*ratio),dither=field(x*15,y*12)+field(x*59,y*47)*.8;
      if(edge< -trim*1.6)continue;
      const t=edge*ratio+dither*1.6;
      const span=2.74+.21*Math.sin(.92*y+1.6);
      const side=(x-.048*y)/span;
      const arc=Math.max(0,(y-limit+3.25)/2.74);
      const oval=1-side*side-arc*arc;
      const inside=(.022+.070*oval)*h+dither*.41;
      const fringe=1-ease(.009*h,.009*h+2,inside);
      const rough=1-ease(.022*h,.022*h+1,inside);
      const ax=x-align*y*.57,ay=.78*y+align*x*.18;
      const mottled=field(x*.72+91,y*.58+42);
      const clouds=field(ax*.82+(coast?33:alpine?64:22),ay*.47)+field(ax*1.73,ay*1.05+15)*.36+field(ax*3.6,ay*3.1)*.126+field(ax*7.5,ay*6.2)*.046;
      const shade=ease(-.21,.16,clouds-.11*mottled+.13+(coast?.082:0));
      const gx=(ground(x+.012,y)-ground(x-.012,y))/.024;
      const gy=(ground(x,y+.012)-ground(x,y-.012))/.024;
      const sunlight=clamp(.42+.54*shade+.19*mottled-3.6*(gy+.56*gx*sun)+.024*Math.sin((x-.42*y)*4.4),.06,1.24);
      const micro=field(5.1*x+13,6.1*y)*.92+field(13*x,17*y)*.78+field(35*x,37*y)*.6;
      rand^=rand<<13;rand^=rand>>>17;rand^=rand<<5;
      const grain=(rand>>>0)/4294967296;
      const speckle=field(158*x+34*y,244*y);
      const fine=(grain-.5)*(13+softness*18)+(softness+.12)*speckle*40;
      const fleck=field(83*x+32*y,123*y);
      const glitter=grain>.955?max(0,grain-.955)*830*softness*sunlight:0;
      const fuzz=micro*13+fine+fleck*14+glitter+(fringe*1.7+rough)*dither*20;
      const rim=1-.23*rough-.18*fringe;
      const near=1-.164*ease(.55*h,h,py)-.048*Math.abs(u);
      const light=rim*near;
      pixels[r]=(44+134*sunlight+fuzz)*light;
      pixels[r+1]=(65+108*sunlight+fuzz*.956+rough*11)*light;
      pixels[r+2]=(25+42*sunlight+fuzz*.64+5*mottled+glitter*.33)*light;
      pixels[r+3]=255*ease(-1,1.2,t);
    }
  }
  g.putImageData(surface,0,grassTop);
  const photoScale=max((W+32)/2048,h*(guest?2.02:1.57)/2048);
  const sy=coast?695:alpine?755:668;
  const photoH=min(photoScale,(mid+padY+7)/sy);
  const yStretch=max(.68*photoScale,photoH);
  const left=clamp(cx-(slim?(coast?1200:alpine?1105:1200):1024)*photoScale,w+padX-2048*photoScale+6,-padX-6);
  const top=mid-sy*yStretch;
  k.setTransform(ratio*photoScale,0,0,ratio*yStretch,(left+padX)*ratio,(top+padY)*ratio);
  k.drawImage(photo,0,0,2048,1152);
  const xp=coast?1367:alpine?1491:1440;
  k.drawImage(photo,xp-14,520,9,342,xp-4.5,520,9,342);
  // Sky above the original frame can be seen when watching the other player.
  if(top+padY>0)k.drawImage(photo,0,0,2048,1,0,-480,2048,481);
  }
  const center=base(0,0,.02);
  function ray(px,py,at=current){
    const dy=(py-cy)/f,dep=1/(sn+dy*cs),vy=(cs-sn*dy)*dep,vx=(px-cx)/f*dep;
    const a=vx*co+vy*si,b=vy*co-vx*si;
    let x=X+a*Z,y=Y+b*Z;
    for(let i=0;i<3;i++){
      const z=at(x,y);x=X+a*(Z-z);y=Y+b*(Z-z);
    }
    return [x,y];
  }
  // For live edits, recompute only the change in low-frequency lighting.
  // The turf keeps its microtexture. Mesh, ray hits and roll use one height field.
  let light,lg,map,sample,lit;
  function relight(){
    if(!hole.original)return;
    const scale=min(520/W,348/H);
    const ww=Math.ceil(W*scale),hh=Math.ceil(H*scale);
    if(!light){
      light=newLayer(ww,hh);lg=light.getContext('2d');
      lit=lg.createImageData(ww,hh);
      map=[];sample=new Float32Array(ww*hh);
      for(let j=1;j<hh-1;j++)for(let i=1;i<ww-1;i++){
        const [x,y]=ray((i+.5)/scale-padX,(j+.5)/scale-padY,ground);
        if(estate?(y< -5.75||y>13.75||Math.abs(x)>11.75):(y< -1.55||y>hole.length+2.1||Math.abs(x)>3.5))continue;
        const span=2.74+.21*Math.sin(.92*y+1.6);
        const oval=1-((x-.048*y)/span)**2-(max(0,(y-limit+3.25)/2.74))**2;
        if(!estate&&oval<-.13)continue;
        const [px,py]=base(x,y,ground(x,y)),[a,b]=base(x+.02*sun*.56,y+.02,ground(x,y));
        map.push(i+j*ww,x,y,original.height(x,y),(a-px)*scale*25,(b-py)*scale*25,estate?1:ease(-.03,.14,oval));
      }
    }
    const pix=lit.data;
    for(let i=0;i<map.length;i+=7)sample[map[i]]=hole.height(map[i+1],map[i+2])-map[i+3];
    for(let i=0;i<map.length;i+=7){
      const k=map[i],p=k*4;
      const diff=(sample[k+1]-sample[k-1])*map[i+4]+(sample[k+ww]-sample[k-ww])*map[i+5];
      const d=clamp(-diff*5.9+sample[k]*1.7,-.54,.55);
      pix[p]=d>0?255:6;pix[p+1]=d>0?240:30;pix[p+2]=d>0?142:18;pix[p+3]=Math.abs(d)*255*map[i+6];
    }
    lg.putImageData(lit,0,0);
  }
  if(hole.original)relight();
  function frame(ctx,head,follow,focus,amount=1){
    // The cup is the zero datum for the entire surface. This also holds
    // for a partially raised comparison or a brush stroke over the hole.
    const datum=estate?amount*current(0,hole.length)-cupZ:0;
    const zoom=1+follow*.37;
    const dx=head.x+follow*(cx-focus[0])*.54,dy=head.y+follow*(cy-focus[1])*.88;
    const roll=head.roll,cr=Math.cos(roll),sr=Math.sin(roll);
    function P(x,y,z=0){
      const [p,q,d]=base(x,y,z-datum);
      const a=(p-cx)*zoom,b=(q-cy)*zoom;
      return [cx+dx+a*cr-b*sr,cy+dy+a*sr+b*cr,d*zoom];
    }
    ctx.save();
    ctx.translate(cx+dx,cy+dy);
    ctx.rotate(roll);ctx.scale(zoom,zoom);
    ctx.translate(-cx,-cy);
    ctx.drawImage(sky,-padX-(estate?0:head.x*.085),-padY-(estate?0:head.y*.055),sw/ratio,sky.height/ratio);
    if(!estate)ctx.drawImage(turf,-padX,-padY,sw/ratio,sh/ratio);
    if(mask){
      pinFrame(P,w,h,roll);
      const transform=new DOMMatrix().translate(cx+dx,cy+dy).rotate(roll/rad).scale(zoom).translate(-cx,-cy);
      P.gridMask=new Path2D();P.gridMask.addPath(mask,transform);
      P.gridBounds=footprint.bounds;
      if(light)ctx.clip(mask);
    }
    if(light){ctx.globalAlpha*=amount;ctx.drawImage(light,-padX,-padY,W,H)}
    ctx.restore();
    P.pick=(u,v)=>{
      const p=(u-cx-dx)/zoom,q=(v-cy-dy)/zoom;
      const px=cx+p*cr+q*sr,py=cy+q*cr-p*sr;
      if(py<horizon+2||(mask&&!g.isPointInPath(mask,px,py)))return null;
      const [x,y]=ray(px,py,datum?(a,b)=>current(a,b)-datum:current);
      if(mask)return Math.abs(x)<11.75&&y> -5.75&&y<13.75?{x,y}:null;
      const span=2.74+.21*Math.sin(.92*y+1.6);
      const oval=1-((x-.048*y)/span)**2-(max(0,(y-limit+3.25)/2.74))**2;
      return y>=-.67&&y<=hole.length+1.92&&oval>=0?{x,y}:null;
    };
    return P;
  }
  return {base,ground:current,sun,horizon,frame,center,relight};
}
