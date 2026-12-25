// Local dimensions in millimetres. The origin is the centre of the toe,
// with the instep to the right. Mirror the last for the trail foot.
const sole='M8 0C35 -1 51 22 54 54Q58 85 47 122C40 145 37 164 40 194L44 236C45 267 29 290 -1 290C-35 290 -47 268 -47 231L-48 169Q-49 144 -55 99C-61 44 -33 2 8 0Z';
const cache=new Map();
function upper(side,light){
  const key=side+':'+light;
  if(cache.has(key))return cache.get(key);
  const layer=document.createElement('canvas'),n=2.5;
  layer.width=216*n;layer.height=374*n;
  const c=layer.getContext('2d',{willReadFrequently:true});
  c.scale(n,n);c.translate(108,68);c.lineJoin=c.lineCap='round';
  const paint=(p,f,l,w=1)=>{
    if(typeof p==='string')p=new Path2D(p);
    if(f){c.fillStyle=f;c.fill(p)}
    if(l){c.strokeStyle=l;c.lineWidth=w;c.stroke(p)}
    return p
  };
  const line=(p,l,w)=>paint(p,null,l,w);
  const shade=(g,v)=>{v.forEach((k,i)=>g.addColorStop(i/(v.length-1),k));return g};
  const gradient=(x,y,u,v,...a)=>shade(c.createLinearGradient(x,y,u,v),a);
  const spot=(x,y,r,...a)=>shade(c.createRadialGradient(x,y,0,x,y,r),a);
  const dot=(x,y,r,col)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=col;c.fill()
  };
  const stitch=(curve,lee=1)=>{
    c.save();c.setLineDash([1.85,1.23]);line(curve,'#6b685ab3',1.05);
    c.translate(-.42*lee,-.53);line(curve,'#fffff5e3',.8);c.restore()
  };
  const hole=(x,y,r)=>{
    dot(x,y+.77,r+.14,'#fffefa');dot(x,y,r,'#817e71');dot(x,y-.22,r*.73,'#474844')
  };
  const across=(...colors)=>gradient(-54*side,67,54*side,75,...colors);
  // Both contact occlusion and the diffuse shadow travel with the stance.
  c.save();
  c.shadowColor='#111900ce';c.shadowBlur=9*n;
  paint(sole,'#151600');
  for(let i=1;i<=3;i++){
    c.shadowColor='#10170934';c.shadowBlur=(7+i*3)*n;
    c.shadowOffsetX=10*side*i*n;c.shadowOffsetY=11*light*i*n;
    paint(sole,'#151600')
  }
  c.restore();
  paint(sole,across('#514d40','#a9a492','#eeeadd','#74715d','#454233'),'#353422',1);
  const upper=paint('M9 3C35 3 49 25 51 58C54 82 48 105 42 127C34 155 34 181 38 209Q52 284 -2 284C-29 284 -44 266 -43 223Q-42 177 -51 100C-57 48 -31 5 9 3Z',
    across('#737161','#c2c1b4','#eeecdf','#fffef5','#fbfbf3','#ebeadf','#cdcbbd','#9b9b8a','#615f4d'),'#46453988',1.1);
  c.save();c.clip(upper);
  paint(upper,spot(7-18*side,36,102,'#fffdf1dc','#fffff847','#8b846500','#5a57381e'));
  // Rounded toe panel with double rows of stitching and vent punches.
  const cap='M-48 102C-46 69 -31 16 8 15C37 15 44 52 46 91';
  line(cap,'#817c695b',1.8);c.save();c.translate(0,1.2);line(cap,'#fffef4',1.3);c.restore();
  stitch('M-50 103C-49 68 -33 13 8 12C39 12 46 51 48 92');
  stitch('M-45 102C-43 70 -29 19 8 18C35 18 42 53 44 91');
  for(let j=0;j<4;j++)for(let i=j-5;i<=5-j;i++){
    const x=4+i*5.47-j*.6,y=33+j*6.1+1.67*Math.abs(i);
    hole(x,y,(i+j)%2?.65:.94)
  }
  for(const dy of [0,4.2,9.3]){
    c.save();c.translate(0,dy);
    line('M-37 60Q-24 66 -13 64M41 61Q28 66 11 65','#86816f42',1.1);
    c.translate(0,1.2);line('M-36 60Q-24 66 -13 64M41 61Q28 66 11 65','#fffeed94',1.5);c.restore()
  }
  // Saddle and tongue, with a dark green welt.
  const tongue='M-40 204L-22 96C-18 74 19 73 24 94L41 205Z';
  line(tongue,'#47453238',7);
  paint(tongue,gradient(-29,125,29,125,'#645f4d','#b8b3a1','#ece9dd','#f7f6f0','#ccc8b7','#8a846f','#42402f'),'#747263',1.5);
  stitch('M-22 88Q1 63 24 88');
  for(const d of [-1,1]){
    c.save();c.scale(d,1);
    const panel='M56 66Q39 75 23 84Q14 89 16 100L25 168Q29 182 45 192L57 192Z';
    paint(panel,gradient(14,91,55,97,'#aaa997','#e4e1d5','#faf8ee','#d8d6c8','#a7a598','#63614f'),'#878372',.8);
    stitch('M55 70Q39 79 24 87Q17 91 19 100L28 168',d);
    line('M56 96Q43 104 37 116L39 130L50 123','#16382e',2);
    stitch('M54 94Q41 101 34 116L36 133L48 128',d);
    for(let j=0;j<5;j++){
      const x=22+j*1.48,y=94+j*14;
      dot(x,y,3.65,'#87836c');dot(x,y-.29,3.16,'#e3e1d5');dot(x,y,2.6,'#3f3d30')
    }
    c.restore()
  }
  const lace=p=>{
    c.save();c.translate(1.24*side,2);line(p,'#39311d6e',5.5);c.restore();
    line(p,'#8d8b7e',5.1);line(p,'#dcdace',4.65);
    c.save();c.translate(-.34,-.69);line(p,'#fffef6',2.7);
    c.setLineDash([.35,1.08]);line(p,'#6e705335',3.5);c.restore()
  };
  lace('M-22 94Q-2 91 22 94');
  for(let i=0;i<4;i++){
    const y=94+i*14,x=22+i*1.48;
    for(const a of [1,-1]){
      const d=side*a;
      lace('M'+x*d+' '+y+' Q'+2*d+' '+(y+11)+' '+(-(x+1.48)*d)+' '+(y+14))
    }
  }
  lace(side>0?'M-28 150C-10 156 -4 149 9 164S50 176 29 162Q17 154 0 157Q-24 148 -31 164T0 160Q15 152 28 150':
    'M-28 150Q-15 156 -3 156C15 156 42 132 31 148Q18 167 -2 155C-20 143 -45 163 -29 168Q-15 171 0 155Q20 148 28 150');
  lace(side>0?'M-7 155Q-14 149 -7 138L-12 120M6 158Q11 139 9 132':
    'M0 154Q14 149 17 132L18 116M-6 155Q-18 149 -24 135');
  // Contact shadow from the ankle opening across the top of the tongue.
  paint(upper,spot(-6,182,60,'#061017b5','#0a121b6f','#0a151e10','#09122100'));
  paint(upper,gradient(0,91,0,196,'#20170400','#20170406','#20170421','#16150678','#101407d3'));
  // Soft late light along the forward edge, reflected turf below.
  paint(upper,gradient(0,2,0,103,...(light>0?['#ffd98232','#fffac00b','#fcf5be00']:['#41423630','#21281b10','#fffcd100'])));
  c.restore();
  // Fine grain is cached here, outside the frame loop.
  const pixels=c.getImageData(0,0,layer.width,layer.height),a=pixels.data;
  let seed=side*57493;
  for(let j=0;j<a.length;j+=4){
    if(a[j+3]<220)continue;
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    const v=((seed>>>0)/4294967296-.5)*21;
    a[j]+=v;a[j+1]+=v;a[j+2]+=v
  }
  c.putImageData(pixels,0,0);cache.set(key,layer);return layer
}


// Model the slack at the hem, the taper from calf to ankle, the bend
// through the patella, and the volume of the thigh as a continuous loft.
// Every row describes a cross section in mm. Columns are lateral axis,
// rearward axis, height, two radii, and local inclination in radians.
const sections=[
  [213,536,101,56,61,-.075],
  [213,535,109,55,61,-.09],
  [213,533,123,54,59,-.11],
  [210,532,148,57,62,-.10],
  [206,530,176,53,59,-.10],
  [203,529,209,54,60,-.105],
  [199,526,246,57,63,-.112],
  [195,522,284,60,67,-.125],
  [191,518,324,62,70,-.139],
  [187,512,367,61,69,-.145],
  [182,504,408,60,67,-.155],
  [178,497,449,61,68,-.105],
  [176,491,483,65,70,-.04],
  [174,489,513,68,73,.065],
  [171,493,550,71,76,.20],
  [168,503,592,75,81,.305],
  [165,519,636,79,85,.39],
  [160,540,680,83,89,.42],
  [155,565,735,88,93,.45],
  [146,612,827,93,98,.49],
  [132,671,970,97,106,.51]
];
function shapeAt(u){
  const i=u|0,d=u-i,n=sections.length-1;
  const p=sections[Math.max(0,i-1)],q=sections[i],r=sections[Math.min(n,i+1)],s=sections[Math.min(n,i+2)];
  return q.map((b,k)=>{
    const a=p[k],c=r[k],e=s[k];
    return b+.5*d*(c-a+d*(2*a-5*b+4*c-e+d*(3*b-a-3*c+e)))
  })
}
const {max,min,cos,sin,exp,PI,sqrt}=Math;
function trouser(side,sun){
  const key='leg'+side+':'+sun;
  if(cache.has(key))return cache.get(key);
  const layer=document.createElement('canvas'),n=1.5;
  const w=layer.width=560*n,h=layer.height=824*n;
  const ctx=layer.getContext('2d'),image=ctx.createImageData(w,h);
  const pixels=image.data,zbuf=new Float32Array(w*h);
  const steps=104,rows=168,N=steps*(rows+1);
  const X=new Float32Array(N),Y=new Float32Array(N),Z=new Float32Array(N);
  const U=new Float32Array(N),V=new Float32Array(N),A=new Float32Array(N),B=new Float32Array(N);
  let seed=side*438783;
  const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296};
  // Ridges end before reaching the opposite side of the shin.
  const bump=t=>Math.abs(t)>3.4?0:exp(-t*t);
  for(let r=0;r<=rows;r++){
    const [x,y,z,rx,ry,t]=shapeAt(r*(sections.length-1)/rows),ct=cos(t),st=sin(t);
    for(let j=0;j<steps;j++){
      const i=r*steps+j,theta=2*PI*j/steps-PI,s=sin(theta),c=cos(theta);
      const phase=.5*side;
      const hem=(3.2*sin(3*theta+phase)+1.3*cos(6*theta-phase)-4*s)*bump((z-105)/63);
      const crease=theta-.12*sin(z*.012+phase)-.10*side;
      const break1=(z-145-15*side-28*s+6*sin(4*theta+phase))/14;
      const break2=(z-206-25*side+32*s-6*cos(3*theta))/22;
      const flex=(z-403-43*side*s+14*sin(3*theta))/26;
      const tension=(z-327+65*side*s+11*cos(2*theta))/21;
      const inside=bump((theta+.9)/.66);
      const sidefold=theta-1.1-.07*sin(.035*z+phase);
      const gather=bump((z-225)/187);
      const fold= 2.5*sin(6*theta+.016*z+phase)*gather
        +1.15*cos(11*theta+.012*z-phase)*gather
        +3.5*bump(crease/.15)-2.7*bump((crease-.19)/.11)
        + (7.5*bump(break1)-4.8*bump((break1-.95)/.72))*bump((theta-.36*side)/1.32)
        + (6*bump(break2)-4*bump(break2-.92))*bump((theta+.72)/1.06)
        + (5.5*bump(flex)-3.9*bump(flex+.93))*inside
        + (3.8*bump(tension)-2.2*bump(tension+.98))*bump((theta-.48*side)/.85)
        +3.6*bump(sidefold/.19)-2.1*bump((sidefold-.27)/.14)
        +.95*bump((z-107)/3.1)-.9*bump((z-112)/1.6)
        -1.35*bump((theta-1.38)/.052);
      const q=(ry+fold)*c;
      X[i]=x+s*(rx+fold);
      Y[i]=y-q*ct;
      Z[i]=z+hem+q*st;
      // Perspective around the same eye used in stance.js. Flatten onto
      // the floor plane along eye rays, not vertically onto the shoe.
      const k=1350/(1350-Z[i]);
      U[i]=(X[i]*k-28)*n;V[i]=(70+(Y[i]-70)*k-418)*n;
      A[i]=1-.28*bump((z-112)/1.6)-.20*bump((theta-1.38)/.05)
        -.13*bump((z-115)/24)-.21*bump((break1-.92)/.6)
        -.08*bump((tension+1)/.8)+.09*bump(crease/.12)-.05*bump((crease-.19)/.12)
        -.1*bump((break2-1)/.65);
    }
  }
  for(let r=0;r<=rows;r++){
    for(let j=0;j<steps;j++){
      const i=r*steps+j,a=j?i-1:i+steps-1,b=j===steps-1?i-steps+1:i+1;
      const d=r?i-steps:i,e=r===rows?i:i+steps;
      const u=X[b]-X[a],v=Y[b]-Y[a],t=Z[b]-Z[a];
      const x=X[e]-X[d],y=Y[e]-Y[d],z=Z[e]-Z[d];
      const nx=v*z-t*y,ny=t*x-u*z,nz=u*y-v*x;
      const length=sqrt(nx*nx+ny*ny+nz*nz)||1;
      const direct=(nx*side*.45-ny*(.54+.20*sun)+nz*.67)/length;
      const sky=max(0,.45+.55*nz/length);
      const fresnel=1-min(1,Math.abs((-.30*nx-.39*ny+.87*nz)/length));
      const diffuse=max(0,(direct+.18)/1.18);
      B[i]=A[i]*(9+28*sky+57*diffuse+12*fresnel**3);
    }
  }
  // Shade the garment once per foot and light direction. A depth test
  // hides the far side of each fold behind the near side of the knee.
  function triangle(a,b,c){
    const xa=U[a],xb=U[b],xc=U[c],ya=V[a],yb=V[b],yc=V[c];
    const x0=max(0,Math.ceil(min(xa,xb,xc))),x1=min(w-1,Math.floor(max(xa,xb,xc)));
    const y0=max(0,Math.ceil(min(ya,yb,yc))),y1=min(h-1,Math.floor(max(ya,yb,yc)));
    if(x0>x1||y0>y1)return;
    const dx1=xb-xa,dx2=xc-xa,dy1=yb-ya,dy2=yc-ya;
    const det=dx1*dy2-dx2*dy1;
    if(Math.abs(det)<1e-7)return;
    const za=Z[a],du=Z[b]-za,dv=Z[c]-za;
    for(let y=y0;y<=y1;y++){
      for(let x=x0;x<=x1;x++){
        const u=((x-xa)*dy2-(y-ya)*dx2)/det,v=((y-ya)*dx1-(x-xa)*dy1)/det;
        if(u<-.0001||v<-.0001||u+v>1.0001)continue;
        const j=y*w+x,depth=za+du*u+dv*v;
        if(zbuf[j]>=depth)continue;
        zbuf[j]=depth;
        const weave=sin((x+y*.43)*2.7)*2;
        const value=(1-u-v)*B[a]+u*B[b]+v*B[c]+weave+(random()+random()-1)*12;
        pixels[4*j]=value*.78;pixels[4*j+1]=value*.955;pixels[4*j+2]=value*1.18;pixels[4*j+3]=255
      }
    }
  }
  for(let r=0;r<rows;r++)for(let j=0;j<steps;j++){
    const i=r*steps+j,k=(j===steps-1?i-steps+1:i+1);
    triangle(i,k,i+steps);triangle(i+steps,k,k+steps)
  }
  ctx.putImageData(image,0,0);
  cache.set(key,layer);
  return layer
}

export function drawShoes(ctx,P,s){
  const {ground=()=>0,sun=1,opacity=1}=s;
  if(opacity<=0)return;
  ctx.save();ctx.globalAlpha*=opacity;
  for(const side of [1,-1]){
    // Square through the heel centres. Both feet turn a little outwards
    // from the ankle. The ball sits 22 mm ahead of the stance centre.
    const a=(side>0?.141:.094),co=cos(a),si=sin(a);
    const y0=side*.213-.022,d0=side>0?.537:.532;
    const at=(x,y,up=0)=>{
      const u=-d0+.001*((220-y)*co+x*si);
      const v=y0+.001*side*((220-y)*si-x*co);
      return P(u,v,ground(u,v)+up)
    };
    const m=at(0,0,.012),b=at(100,0,.012),d=at(0,210,.085);
    ctx.save();
    ctx.transform((b[0]-m[0])/100,(b[1]-m[1])/100,(d[0]-m[0])/210,(d[1]-m[1])/210,m[0],m[1]);
    ctx.drawImage(upper(side,sun>0?1:-1),-108,-68,216,374);
    ctx.restore();
    const z=ground(-d0,y0);
    const leg=(x,y)=>P(-y*.001,.001*side*x-.022,z);
    const p=leg(213,507),q=leg(313,507),r=leg(213,807);
    ctx.save();
    ctx.transform((q[0]-p[0])/100,(q[1]-p[1])/100,(r[0]-p[0])/300,(r[1]-p[1])/300,p[0],p[1]);
    ctx.drawImage(trouser(side,sun>0?1:-1),28-213,418-507,560,824);
    ctx.restore();
  }
  ctx.restore()
}
