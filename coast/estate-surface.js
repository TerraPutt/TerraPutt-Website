// Houston is one fixed environment seen by rotating about the golfer's eye.
// The long shot defines the camera intrinsics for the photograph. All views
// (including replay) sample the same rays as the ball and the guidance grid.
import {apron} from './estate.js';
const {min,max,floor,abs}=Math;
const W=1344,H=756,cut=679,sz=1024,rows=644;
const sat=x=>max(0,min(1,x));
function smooth(x){x=sat(x);return x*x*(3-2*x)}
const sources=new WeakMap();
function source(photo){
  if(sources.has(photo))return sources.get(photo);
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(photo,0,0,W,H);
  const rgb=ctx.getImageData(0,0,W,H).data;
  const rng=new Float32Array(65536);
  let seed=90213;
  const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296-.5};
  for(let i=0;i<65536;i++)rng[i]=rand();
  // Fine fibres on top of the original grass. Use a high-pass sample taken
  // inside the collar to preserve the photographed grain without its shadows.
  const grain=new Uint8Array(512*512);
  for(let j=0;j<512;j++)for(let i=0;i<512;i++){
    const k=4*((605+(j%136))*W+455+(i%512))+1;
    const detail=rgb[k]-.25*(rgb[k-4]+rgb[k+4]+rgb[k-W*4]+rgb[k+W*4]);
    grain[j*512+i]=max(55,min(200,128+rand()*24+detail*1.85));
  }
  for(let j=0;j<118000;j++){
    const i=(rand()+.5)*512|0,y=(rand()+.5)*512|0,step=rand()*2.4;
    const a=rand()*21;
    for(let k=0;k<3;k++){
      const p=(((y+k)&511)<<9)+((i+Math.round(step*k))&511);
      grain[p]=max(64,min(195,grain[p]+a));
    }
  }
  const s={rgb,rng,grain};sources.set(photo,s);return s
}
function field(a,x,y){
  let i=floor(x),j=floor(y),s=x-i,t=y-j;
  s=s*s*(3-2*s);t=t*t*(3-2*t);
  const n=(i+256*j)&65535;
  return (1-t)*(a[n]*(1-s)+a[(n+1)&65535]*s)+t*(a[(n+256)&65535]*(1-s)+a[(n+257)&65535]*s)
}
// Convert the two outermost edge tangents into metres at the bottom of the
// reference. Continue their curves through the apron instead of fading them out.
export function estateScene(photo,mount,ref,ground,eye,hole){
  const {ca,sa}=ref,{X,Y,Z,co=1,si=0}=eye;
  const res=eye.overview?48:110;
  const fx=ref.f/mount.scale,cx=(ref.u0-mount.x)/mount.scale,cy=(ref.v0-mount.y)/mount.scale;
  const {rgb,rng,grain}=source(photo);
  const depth=v=>Z/(ca+sa*(v-cy)/fx);
  const yAt=v=>depth(v)*(sa-ca*(v-cy)/fx);
  const Q=yAt(cut),end=yAt(751);
  const right=apron(fx,cx,ca,sa,Z,end),left=(-142-cx)*depth(751)/fx;
  // Only relief changes lighting. Preserve the actual oak shadows in the
  // photograph. Apply that same normal response on either side of the join.
  const shade=new Float32Array(256*384);
  const spiral=hole.id==='whirlpool',zero=ground(0,hole.length);
  for(let j=0;j<384;j++)for(let i=0;i<256;i++){
    const x=(i-128)/32,y=(j-96)/32;
    const dx=ground(x+.022,y)-ground(x-.022,y),dy=ground(x,y+.022)-ground(x,y-.022);
    const normal=.57*dx-dy;
    let gain=max(-.20,min(.20,41*normal));
    if(spiral){
      const blend=smooth((y-hole.length+2.4)/1.0)*smooth((hole.length+1.8-y)/.68)*smooth((1.86-abs(x))/.73);
      const lift=ground(x,y)-zero;
      gain+=blend*(max(-.5,min(.41,69*normal+4.5*(lift-.022)))-gain);
    }
    shade[j*256+i]=gain;
  }
  function normal(x,y){
    const u=(X+co*x+si*y)*32+128,v=(Y+co*y-si*x)*32+96;
    if(u<0||u>=255||v<0||v>=383)return 0;
    const i=u|0,j=v|0,k=j*256+i,a=u-i,b=v-j;
    return (1-b)*((1-a)*shade[k]+a*shade[k+1])+b*((1-a)*shade[k+256]+a*shade[k+257])
  }
  const image=new Uint8ClampedArray(rgb);
  for(let v=457;v<=cut+1;v++){
    const a=depth(v)/fx,b=yAt(v);
    const u0=max(0,785-2.38*(v-450)-.0012*(v-450)**2);
    const u1=1106+min(81,abs(v-590)*.68);
    for(let u=u0|0;u<u1;u++){
      const gain=normal((u-cx)*a,b)*smooth((v-457)/38)*smooth((u-u0)/94)*smooth((u1-u)/70);
      const p=4*(v*W+u);
      image[p]*=1+gain;image[p+1]*=1+gain;image[p+2]*=1+gain;
    }
  }
  // The floor map starts IN the photo, several decimetres before its last
  // row. Project real pixels onto the surface before extending the shade.
  // The transition has a fixed position on the turf throughout the swing.
  const turf=new Uint8ClampedArray(sz*rows*4);
  for(let j=0;j<rows;j++){
    const y=Q-j/res,dist=end-y;
    const dep=sa*y+ca*Z,f=fx/max(.01,dep),v=cy+(sa*Z-ca*y)*f;
    const w=dep<=0?1:smooth((v-687)/64);
    const q=max(-.28,dist),rightX=right(q),leftX=left-.19*q;
    for(let i=0;i<sz;i++){
      const x=(i-sz/2)/res,p=(j*sz+i)*4;
      const ax=x+.21*y,ay=y-.12*x;
      const mottled=field(rng,6*ax+61,5*ay+37);
      const scatter=field(rng,15*ax+23,17*ay+14);
      const fleck=field(rng,54*x,60*y);
      const cloud=.62*field(rng,ax*1.07+171,ay*1.65+119)+.26*field(rng,ax*2.7+86,ay*4.35+52)+.105*mottled+.044*scatter+.017*fleck;
      const light=smooth((cloud-.015)*4.5)*(.51+.49*smooth((dist+.06)/.57));
      const micro=4*mottled+5*scatter+8*fleck;
      const edge=min(rightX-x,x-leftX);
      const rough=smooth((.007-edge+fleck*.011)/.022),long=smooth((-.17-edge+scatter*.012)/.026);
      const gain=1+normal(x,y)*smooth(edge/.32);
      const cast=1+.18*cloud+.04*mottled;
      let r=(75+light*106-rough*21-long*17)*cast+micro,
          g=(88+light*80-rough*16-long*17)*cast+micro,
          b=(38+light*17-rough*13-long*13)*cast+.69*micro;
      if(rough){r+=rough*fleck*19;g+=rough*fleck*24;b+=rough*fleck*9}
      if(w<1){
        let u=cx+x*f;
        if(u<0)u=-u;
        if(u>W-1)u=2*W-2-u;
        u=max(0,min(W-1,u));
        const a=4*(W*Math.round(v)+Math.round(u));
        r=rgb[a]+w*(r-rgb[a]);g=rgb[a+1]+w*(g-rgb[a+1]);b=rgb[a+2]+w*(b-rgb[a+2]);
      }
      turf[p]=r*gain;turf[p+1]=g*gain;turf[p+2]=b*gain;
      turf[p+3]=Math.round(smooth((j/res)/.64)*min(1,.72+.38*rough)*255);
    }
  }
  const params={image,turf,grain,fx,cx,cy,ca,sa,Q,Z,res};
  return {paint:software(params),params}
}
// A software path is needed for in-app previews where GPU contexts are disabled.
// Bilinear filtering is identical at rest and in motion.
function software({image,turf,grain,fx,cx,cy,ca,sa,Q,Z,res}){
  let frame;
  return (ctx,pose,width,height,scale,bx,by,scaleY=scale)=>{
    const {ca:c,sa:s,sb,cb,u0,v0,f}=pose;
    const step=1/(scale*f),dx=sb*step,dy=-c*cb*step,dz=s*cb*step;
    if(frame?.width!==width||frame?.height!==height)frame=ctx.createImageData(width,height);
    const out=frame.data;
    const h0=(.5/scale-bx-u0)/f;
    let k=0;
    for(let j=0;j<height;j++){
      const v=((j+.5)/scaleY-by-v0)/f,t=cb*h0+sb*v;
      let x=sb*h0-cb*v,y=s-c*t,z=c+s*t;
      for(let i=0;i<width;i++,x+=dx,y+=dy,z+=dz,k+=4){
        // x right, y forward, z down. Project to the ORIGINAL camera once.
        let data,stride,u,v,noise=0;
        if(y*Z>=Q*z){
          data=image;stride=W*4;
          const m=fx/(sa*y+ca*z);
          u=cx+x*m;v=cy+(sa*z-ca*y)*m;
          if(u<0)u=-u;
          if(u>W-2)u=2*W-4-u;
          u=max(0,min(W-2,u));v=max(0,min(H-2,v));
        }else{
          data=turf;stride=sz*4;
          const m=Z/z,a=x*m,b=y*m;
          u=max(0,min(sz-2,sz*.5+a*res));v=max(0,min(rows-2,(Q-b)*res));
          const g=grain[(((8192+b*537)&511)<<9)+((8192+a*537)&511)]-128;
          const l=grain[(((8192+b*188)&511)<<9)+((8192+a*188)&511)]-128;
          noise=(g*.97+l*.47)*data[(v|0)*stride+(u|0)*4+3]/255;
        }
        const a=u|0,b=v|0,p=b*stride+4*a,q=p+stride,r=u-a,l=v-b;
        const aa=(1-r)*(1-l),ab=r*(1-l),ba=(1-r)*l,bb=r*l;
        out[k]=data[p]*aa+data[p+4]*ab+data[q]*ba+data[q+4]*bb+noise;
        out[k+1]=data[p+1]*aa+data[p+5]*ab+data[q+1]*ba+data[q+5]*bb+noise;
        out[k+2]=data[p+2]*aa+data[p+6]*ab+data[q+2]*ba+data[q+6]*bb+.65*noise;
        out[k+3]=255
      }
    }
    ctx.putImageData(frame,0,0)
  }
}
