// Both hands share the shaft's rigid frame. The palm, opposition pad,
// knuckles and wrapped digits are shaded from the sculpted depth field.
// Forearms articulate independently from the two wrist joints.
const warm=new Image(),cool=new Image();
warm.src='coast/hold-sun.webp';
cool.src='coast/hold-shade.webp';
const {sin,cos,atan2,hypot,min,max}=Math;
const clamp=(v,a,b)=>min(b,max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
function forearm(c,A,B,tilt,r,side,sun){
  const dx=B[0]-A[0],dy=B[1]-A[1],len=hypot(dx,dy);
  if(len<r)return;
  const angle=atan2(-dx,dy),diff=clamp(tilt-angle,-.90,.90);
  c.save();c.translate(A[0],A[1]);c.rotate(angle);
  // Loft a softly tapering arm from the wrist to the projected elbow.
  // The tangent at the wrist follows the hand, not the camera.
  const section=(t,s)=>{
    const n=1-t,rot=diff*n*n;
    const width=r*(1+.80*t+.16*sin(Math.PI*t));
    const x=-len*t*n*n*sin(diff),y=len*t;
    return [x+s*width*cos(rot),y+s*width*sin(rot)]
  };
  const p=new Path2D(),N=28;
  for(let i=0;i<=N;i++)p.lineTo(...section(i/N,1));
  for(let i=N;i>=0;i--)p.lineTo(...section(i/N,-1));
  p.closePath();c.clip(p);
  const cols=['#71432b','#a46543','#c98258','#d69669','#df9c70','#da9666','#c18054','#a66a43','#77452d'];
  // Follow the cross-sections so specular light rolls around the radius.
  for(let i=0;i<N;i++){
    const t=i/N,u=(i+1)/N,m=(t+u)/2;
    const L=section(m,-1),R=section(m,1),g=c.createLinearGradient(...L,...R);
    cols.forEach((v,j)=>g.addColorStop(j/(cols.length-1),cols[sun<0?cols.length-1-j:j]));
    c.beginPath();
    c.moveTo(...section(t,-1.2));c.lineTo(...section(t,1.2));
    c.lineTo(...section(u,1.2));c.lineTo(...section(u,-1.2));c.closePath();
    c.fillStyle=c.strokeStyle=g;c.lineWidth=2.5;c.fill();c.stroke();
  }
  const shade=c.createLinearGradient(0,0,0,len);
  shade.addColorStop(0,side<0?'#3c1e0ec9':'#64331b25');
  shade.addColorStop(min(.4,r*1.65/len),'#351b0a05');shade.addColorStop(1,'#341d1277');
  c.fillStyle=shade;c.fillRect(-len,-r,2*len,len+2*r);
  // A few faint tendons, skin texture and the contour under the glove.
  c.lineCap='round';
  for(let i=0;i<4;i++){
    c.beginPath();const f=-.42+i*.27;c.moveTo(...section(0,f));
    c.quadraticCurveTo(...section(.2,f-.065),...section(.45,f+.02));
    c.strokeStyle=i%2?'#f7be8515':'#74412e13';c.lineWidth=.065*r;c.stroke()
  }
  let seed=side*68313;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296};
  c.beginPath();
  for(let i=0;i<390;i++){
    const t=rnd()*.54,f=rnd()*2-1;
    const a=section(t,f),b=section(t+.006+.008*rnd(),f+side*.054*rnd());
    c.moveTo(...a);c.lineTo(...b)
  }
  c.lineWidth=max(.26,r*.012);c.strokeStyle='#512f213b';c.stroke();
  c.restore()
}

export function drawHold(c,P,s,blade){
  if(!blade||s.opacity<=0)return;
  const img=s.sun>0?warm:cool;
  if(!img.naturalWidth)return;
  const a=P(...blade.at(.597)),b=P(...blade.at(.752)),mid=P(...blade.at(.68));
  const theta=atan2(a[0]-b[0],b[1]-a[1]),cs=cos(theta),sn=sin(theta);
  const k=.000929*mid[2],ky=clamp(hypot(b[0]-a[0],b[1]-a[1])/155,.79*k,1.10*k);
  const map=(x,y)=>[a[0]+x*k*cs-y*ky*sn,a[1]+x*k*sn+y*ky*cs];
  c.save();c.globalAlpha*=s.opacity;
  const ground=s.ground(0,0);
  for(const side of [-1,1]){
    const left=side<0,wrist=left?map(-57,146):map(50,90);
    const elbow=P(-.485,-.153*side-.012+.155*s.travel,ground+(left?1.019:.956));
    const armAngle=theta+(left?.49:-.54);
    const end=[elbow[0],max(elbow[1],s.h+k*145,wrist[1]+k*205)];
    forearm(c,wrist,end,armAngle,k*(left?28:26.9),side,s.sun)
  }
  c.transform(cs*k,sn*k,-sn*ky,cs*ky,a[0],a[1]);
  c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  c.drawImage(img,-100,-20,200,234);
  c.restore()
}
