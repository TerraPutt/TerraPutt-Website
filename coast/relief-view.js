import {greenGrid} from './green-grid.js';
// Drawn below the cup and ball paths. Ground is the final surface in metres.
// Exaggeration affects the contours alone, never the cup or the roll solver.
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));

export function drawRelief(c,P,s,amount=1,pulse=0){
  if(P.gridBounds)return greenGrid(c,P,s,amount,pulse,true);
  const {w,h,hole,ground}=s,L=hole.length;
  const mix=clamp(amount),flash=clamp(pulse);
  const narrow=w/h<.8;
  const half=narrow?.82:1.30,cols=narrow?9:13;
  const near=-.12,far=L+.52;
  const rows=Math.round((far-near)/(2*half/cols));
  const sx=2*half/cols,sy=(far-near)/rows;
  const base=ground(0,0),rise=ground(0,L)-base;
  // Keep both anchors on the real green. Emphasize departures from the
  // straight grade between them, with a soft limit on steeper contours.
  let swing=0,grade=0;
  for(let i=0;i<=cols;i++){
    const x=i*sx-half;
    let prev;
    for(let j=0;j<=rows*2;j++){
      const y=near+sy*j*.5,d=ground(x,y)-base-rise*y/L;
      swing=Math.max(swing,Math.abs(d));
      if(j)grade=Math.max(grade,2*Math.abs(d-prev)/sy);
      prev=d
    }
  }
  const gain=Math.min(8,.091/Math.max(.001,swing),.20/Math.max(.001,grade));
  const world=(x,y)=>{
    const z=ground(x,y),deviation=z-base-rise*y/L;
    return P(x,y,mix*(z+gain*deviation)+.002)
  };
  const alpha=c.globalAlpha;
  c.save();
  c.lineCap='round';c.lineJoin='round';
  const mesh=new Path2D(),nodes=new Path2D();
  const stripe=near+(far-near)*(.12+.83*mix);
  function trace(path,ax,ay,bx,by,steps,reverse=false){
    for(let k=0;k<=steps;k++){
      const t=k/steps;
      const [x,y]=world(ax+(bx-ax)*t,ay+(by-ay)*t);
      if(!k&&!reverse)path.moveTo(x,y);else path.lineTo(x,y)
    }
  }
  // An odd column count leaves room for the dotted start line down the middle.
  for(let i=0;i<=cols;i++)trace(mesh,i*sx-half,near,i*sx-half,far,rows*5);
  for(let j=0;j<=rows;j++){
    const y=near+j*sy;
    trace(mesh,-half,y,half,y,cols*5);
    if((rows-j)%2)continue;
    for(let i=1;i<cols;i++){
      if(Math.min(i,cols-i)%2===0)continue;
      const [x,v,k]=world(i*sx-half,y);
      const r=clamp(k*.0048,.72,1.55);
      nodes.moveTo(x+r,v);nodes.arc(x,v,r,0,Math.PI*2)
    }
  }
  const y0=world(0,far)[1],y1=Math.min(h,world(0,near)[1]);
  const ink=c.createLinearGradient(0,y0,0,Math.max(y0+1,y1));
  ink.addColorStop(0,'#d2ffef85');ink.addColorStop(.18,'#d2ffef');
  ink.addColorStop(.66,'#b9ffe3e8');ink.addColorStop(.93,'#9bf9d553');
  ink.addColorStop(1,'#9bf9d500');
  if(flash>.001){
    // A shallow wash follows the surface as the green changes shape.
    const ribbon=new Path2D(),a=Math.max(near,stripe-.44),b=Math.min(far,stripe+.44);
    trace(ribbon,-half,a,half,a,cols*5);
    trace(ribbon,half,b,-half,b,cols*5,true);
    ribbon.closePath();
    const g=c.createLinearGradient(0,world(0,b)[1],0,world(0,a)[1]);
    g.addColorStop(0,'#69ffcc00');g.addColorStop(.5,'#7bffdc');g.addColorStop(1,'#69ffcc00');
    c.globalAlpha=alpha*flash*.16;c.fillStyle=g;c.fill(ribbon)
  }
  c.globalAlpha=alpha*(.14+flash*.05);
  c.lineWidth=1.95;c.strokeStyle='#083928';c.stroke(mesh);
  c.globalAlpha=alpha*(.53+flash*.20);
  c.strokeStyle=ink;c.lineWidth=narrow?.84:.94;c.stroke(mesh);
  c.globalAlpha=alpha*(.66+flash*.29);c.fillStyle=ink;c.fill(nodes);
  if(flash>.001){
    const front=new Path2D();trace(front,-half,stripe,half,stripe,cols*5);
    c.globalAlpha=alpha*flash*.18;c.lineWidth=5;c.strokeStyle='#64ffce';c.stroke(front);
    c.globalAlpha=alpha*flash*.86;c.lineWidth=1.55;c.strokeStyle='#baffe5';c.stroke(front)
  }
  c.restore()
}
