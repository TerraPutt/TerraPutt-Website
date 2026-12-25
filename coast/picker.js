import {stroke} from './stroke.js';

const ft=h=>Math.round(h.length/.3048)+' ft';
const groups=['Follies','Signatures','Features','Fundamentals'];
const tau=Math.PI*2;

// Each miniature is a true longitudinal slice. Show fall across the putt
// with two more slices through the green, one on either side of the line.
function profile(h){
  const el=document.createElement('canvas');el.width=96;el.height=60;
  el.setAttribute('aria-hidden','true');
  const c=el.getContext('2d');c.lineWidth=2.6;c.lineCap='round';
  for(let j=-1;j<=1;j++){
    c.beginPath();
    for(let k=0;k<=40;k++){
      const z=h.height(.43*j,h.length*k/40);
      c.lineTo(9+k*1.95+j*6,30-z*326+j*6);
    }
    c.strokeStyle=['#82d8b880','#baffdf','#82d8b880'][j+1];c.stroke()
  }
  return el
}

// Orthographic view of the active height field. Only the display scales
// vertical travel. The trajectory is evaluated on the real surface.
function terrain(canvas,h,path){
  const rect=canvas.getBoundingClientRect(),w=rect.width,H=rect.height;
  if(!w||!H)return;
  const ratio=Math.min(3,Math.max(2,devicePixelRatio));
  canvas.width=Math.ceil(w*ratio);canvas.height=Math.ceil(H*ratio);
  const c=canvas.getContext('2d'),L=h.length;
  c.scale(ratio,ratio);
  const X=30,Y=44,R=1.46,B=.53,F=L+.9;
  const q=(x,y,z=h.height(x,y))=>[
    .59*x+.807*(y-L*.5),(.807*x-.59*(y-L*.5))*.445-7.2*z,
    z,.59*y-.807*x
  ];
  const mesh=[];
  for(let j=0;j<=Y;j++){
    const y=(F+B)*j/Y-B;
    const r=.32,d=Math.max(0,r-Math.min(y+B,F-y));
    const span=R-r+Math.sqrt(Math.max(0,r*r-d*d));
    for(let i=0;i<=X;i++)mesh.push(q(span*(i*2/X-1),y))
  }
  const pole=q(0,L),ball=q(0,0);
  const xmin=Math.min(...mesh.map(v=>v[0])),xmax=Math.max(...mesh.map(v=>v[0]));
  const ymin=Math.min(...mesh.map(v=>v[1]),pole[1]-.79),ymax=Math.max(...mesh.map(v=>v[1]))+.16;
  const f=Math.min((w-14)/(xmax-xmin),(H-10)/(ymax-ymin));
  const left=(w-f*(xmin+xmax))/2,top=(H-f*(ymin+ymax))/2;
  const place=p=>[left+f*p[0],top+f*p[1]];
  const at=(x,y)=>place(q(x,y));
  function line(points,stroke,width=1,fill){
    c.beginPath();
    for(const p of points)c.lineTo(p[0],p[1]);
    if(fill){c.closePath();c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
  }
  function oval(x,y,rx,ry,fill,stroke,width=1){
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke()}
  }
  c.lineJoin='round';c.lineCap='round';
  const cells=[],d=X+1;
  const front=[...mesh.slice(0,X),...Array.from({length:Y+1},(_,j)=>mesh[j*d+X])].map(place);
  const base=front.map(([x,y])=>[x,y+f*.105]);
  line(front.concat(base.slice().reverse()),'#7deaba61',.8,'#112f25');
  for(let i=0;i<base.length;i++)line([front[i],base[i]],'#adffde48',.64);
  for(let j=0;j<Y;j++)for(let i=0;i<X;i++){
    const k=j*d+i,a=mesh[k],b=mesh[k+1],p=mesh[k+d+1],r=mesh[k+d];
    const u=(a[2]+b[2]+p[2]+r[2])*.25;
    const slope=1.4*(r[2]-a[2])-.8*(b[2]-a[2]);
    const z=Math.min(1,Math.max(0,.49+u*6+slope*16));
    const fill='rgb('+Math.round(12+38*z)+','+Math.round(48+95*z)+','+Math.round(41+67*z)+')';
    cells.push({i,j,m:a[3],poly:[a,b,p,r].map(place),fill});
  }
  cells.sort((a,b)=>b.m-a.m);
  for(const {poly:p,fill,i,j} of cells){
    line(p,fill,1,fill);
    // Each nearer cell draws the grid on the two edges it shares with
    // already painted cells so its neighbors don't overpaint the lines.
    line([p[2],p[3]],j===Y-1?'#c4ffe9':(j+1)%4?'#9ffada65':'#bcffe5bc',j===Y-1?1.35:.73);
    line([p[0],p[3]],i===0?'#c4ffe9':i%5?'#9ffada65':'#bcffe5bc',i===0?1.35:.73);
    if(i===X-1)line([p[1],p[2]],'#bcffe5',1.15);
    if(j===0)line([p[0],p[1]],'#bcffe5',1.15)
  }
  const trace=path.points.map(({x,y})=>at(x,y));
  const size=Math.max(.63,Math.min(1.16,f/80));
  c.save();c.shadowColor='#07251b';c.shadowBlur=5;
  line(trace,'#352622b0',5*size);line(trace,'#ffc565',3*size);
  line(trace,'#fff0b6',1.05*size);c.restore();
  const [x,y]=place(pole),height=f*.74;
  oval(x,y,7*size,3.4*size,'#091919','#ffe6a0',1.6*size);
  line([[x,y],[x,y-height]],'#1c392e',3.4*size);
  line([[x,y],[x,y-height]],'#fffbdf',1.8*size);
  line([[x,y-height],[x+height*.47,y-height*.87],[x,y-height*.71]],'#fff0c4',.85,'#ffcc7a');
  const [bx,by]=place(ball),r=6.2*size;
  oval(bx+3*size,by,r*1.4,r*.46,'#09261eac');
  const light=c.createRadialGradient(bx-.4*r,by-1.25*r,0,bx,by-.9*r,1.3*r);
  light.addColorStop(0,'#fff');light.addColorStop(.5,'#fffcec');light.addColorStop(1,'#9cbaac');
  oval(bx,by-r*.77,r,r,light,'#ffffe9',size);
}

export function makePicker(holes,play){
  const book=document.querySelector('#shotbook'),q=s=>book.querySelector(s),v=k=>q('[data-v="'+k+'"]');
  const list=q('.sb-list'),canvas=q('.sb-detail canvas'),cta=v('playProfile');
  let selection,roll;
  const entries=[];
  q('.sb-top span').textContent=holes.length+' contours';
  function draw(){if(book.open&&selection)terrain(canvas,selection,roll)}
  function choose(h){
    selection=h;roll=stroke(h,h.ideal,h.targetPace||1);
    for(const {b,hole} of entries)b.setAttribute('aria-pressed',String(h===hole));
    v('profileName').textContent=h.label;
    v('profileText').textContent=h.description;
    v('profileStats').textContent=ft(h)+'  ·  Putter speed '+(roll.speed/1.56).toFixed(2)+' m/s';
    draw()
  }
  for(const group of groups){
    const members=holes.filter(h=>h.group===group);
    if(!members.length)continue;
    const label=document.createElement('div');label.className='sb-group';label.textContent=group;
    list.append(label);
    for(const hole of members){
      const b=document.createElement('button'),name=document.createElement('span'),distance=document.createElement('small');
      b.type='button';b.dataset.shot=hole.id;
      name.textContent=hole.label;distance.textContent=ft(hole);
      b.append(profile(hole),name,distance);list.append(b);
      entries.push({b,hole});b.onclick=()=>choose(hole)
    }
  }
  // Keep navigation inside the nested dialog, including the shortcut keys
  // the underlying green listens for. Escape uses the dialog's native close.
  book.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    const n=entries.findIndex(({b})=>b===e.target);
    if(n<0)return;
    const i=({ArrowDown:n+1,ArrowUp:n-1,Home:0,End:entries.length-1})[e.key];
    if(i===undefined)return;
    e.preventDefault();const item=entries[Math.max(0,Math.min(entries.length-1,i))];
    item.b.focus();choose(item.hole);item.b.scrollIntoView({block:'nearest'})
  });
  book.addEventListener('keyup',e=>e.stopPropagation());
  v('closeBook').onclick=()=>book.close();
  book.onclick=e=>{
    if(e.target!==book)return;
    const r=book.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)book.close()
  };
  cta.onclick=()=>{book.close();play(selection)};
  new ResizeObserver(draw).observe(canvas);
  return {open(currentHole,mode){
    if(book.open)return;
    const active=entries.find(a=>a.hole.id===currentHole?.id)||entries[0];
    cta.querySelector('span').textContent=mode==='shape'?'Shape this shot':mode==='friend'?'Play with Sam':'Play this shot';
    choose(active.hole);book.showModal();
    list.scrollTop=0;active.b.focus({preventScroll:true});
    if(active.b.getBoundingClientRect().bottom>list.getBoundingClientRect().bottom)active.b.scrollIntoView({block:'center'});
    draw()
  }};
}
