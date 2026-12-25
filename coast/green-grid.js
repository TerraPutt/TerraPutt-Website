// All measurements are on the putting surface. Extend each row and column
// past the apron before clipping. No rectangular end line at the cup.
const {floor,ceil,max,min}=Math;
const cache=new WeakMap();
const limit=t=>min(1,max(0,t));
function lattice(P,s,amount,preview){
  const {hole,ground}=s;
  const [x0,x1,y0,y1]=P.gridBounds;
  const step=.285;
  // Half-cell samples keep the lines supple over banks and brush edits.
  const lo=floor(x0/step)-2,hi=ceil(x1/step)+2;
  const a=floor((y0-hole.length)/step)-2,b=ceil((y1-hole.length)/step)+2;
  let data=cache.get(P.gridBounds);
  if(data&&data.revision===hole.revision&&data.mode===preview)return data;
  const cols=2*(hi-lo)+1,rows=2*(b-a)+1;
  const pts=new Float32Array(cols*rows*3);
  const base=ground(0,0),rise=ground(0,hole.length)-base;
  for(let i=0;i<cols;i++){
    const x=(lo+i*.5)*step;
    for(let j=0;j<rows;j++){
      if((i&1)&&(j&1))continue;
      const k=(j*cols+i)*3,y=hole.length+(a+j*.5)*step;
      let z=ground(x,y);
      if(preview){
        const d=z-base-rise*limit(y/hole.length);
        z+=.052*Math.tanh(d*22);
      }
      pts[k]=x;pts[k+1]=y;pts[k+2]=z;
    }
  }
  data={pts,cols,rows,revision:hole.revision,mode:preview};
  cache.set(P.gridBounds,data);
  return data
}

export function greenGrid(c,P,s,amount=1,pulse=0,preview=false){
  const {w,h,edit,hole}=s;
  const {pts,cols,rows}=lattice(P,s,amount,preview);
  const lines=new Path2D(),nodes=new Path2D(),open=P.openGrid??1;
  const pad=8,frame=x=>x<-pad?-1:x>w+pad?1:0,vert=y=>y<-pad?-1:y>h+pad?1:0;
  // Don't send long, foreshortened segments behind the eye to the canvas.
  function trace(start,step,count,marks){
    let px,py,left,top,pen=false;
    for(let i=0,k=start;i<count;i++,k+=step){
      const [x,y,scale]=P(pts[k],pts[k+1],pts[k+2]*amount+.001);
      const a=frame(x),b=vert(y);
      if(i&&!(a&&a===left)&&!(b&&b===top)){
        if(!pen)lines.moveTo(px,py);
        lines.lineTo(x,y);pen=true
      }else pen=false;
      if(marks&&!(i%4)&&!a&&!b){
        const r=max(.78,min(1.8,scale*.0078));
        nodes.moveTo(x+r,y);nodes.arc(x,y,r,0,Math.PI*2);
      }
      px=x;py=y;left=a;top=b;
    }
  }
  for(let i=0;i<cols;i+=2)trace(i*3,3*cols,rows,i%4===0);
  for(let j=0;j<rows;j+=2)trace(j*3*cols,3,cols,false);
  c.save();
  c.clip(P.gridMask);
  c.lineJoin=c.lineCap='round';
  const focus=hole.id==='whirlpool'?.78:1;
  const strength=(edit?.92:s.guest?.48:preview?.79:.31+.45*open)*focus;
  const fade=c.createLinearGradient(0,0,0,h);
  fade.addColorStop(0,'#d5fff1');fade.addColorStop(.46,'#d5fff1');
  fade.addColorStop(.74,'#c5fbe8e0');fade.addColorStop(1,'#a8edd080');
  const weight=max(.84,min(1.26,Math.sqrt(w/1240)));
  c.globalAlpha=strength*.36;c.lineWidth=2.1*weight;c.strokeStyle='#0b3022';c.stroke(lines);
  c.globalAlpha=strength*(.63+.16*pulse);c.lineWidth=.90*weight;c.strokeStyle=fade;c.stroke(lines);
  c.globalAlpha=strength*.83*open;c.fillStyle=fade;c.fill(nodes);
  // Stroke on the turf side of the exact boundary. The inset hairline
  // makes the usable footprint legible even in the long tree shadows.
  c.globalAlpha=.49*open;c.lineWidth=5*weight;c.strokeStyle='#0a3829';c.stroke(P.gridMask);
  c.globalAlpha=(edit?.93:.79)*open;c.lineWidth=2.75*weight;c.strokeStyle='#a4ffdb';c.stroke(P.gridMask);
  c.restore()
}
