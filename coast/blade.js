// Milled blade. Local coordinates in millimetres, +u toward the toe,
// +v behind the face, +z above the sole. Same rigid frame for every part.
const {sin,cos,PI,abs,hypot,min,max}=Math,rad=PI/180;
const clamp=(x,a,b)=>min(b,max(a,x));
const blend=(g,colors)=>{
  colors.forEach((v,i)=>Array.isArray(v)?g.addColorStop(v[0],v[1]):g.addColorStop(i/(colors.length-1),v));
  return g
};
const chrome=['#303127','#797f6e',[.165,'#e4e6d1'],[.21,'#fcfffc'],[.24,'#a0abad'],[.32,'#465151'],[.39,'#182322'],[.43,'#363d36'],[.52,'#93987a'],[.56,'#303934'],[.62,'#8a999f'],[.73,'#e5eff2'],[.76,'#fff'],[.79,'#f7f8e9'],[.91,'#989c8b'],'#252d2c'];
const rubber=['#151819','#252928','#32393b','#292d2e','#191d1d','#0d1011','#0a0c0c'];
const band=['#574732','#e4c687','#fff6bb','#b99965','#eecc95','#7e6b4e','#393323'];
const nickel=['#273034','#b6bdb9','#f2f5f2','#b2bdbe','#798687','#465051','#2d3128','#bdc4ae','#eef1d8','#4a544f'];
const outline=[[-57.5,4,.5],[-55,.6,1],[55,.6,1],[57.5,4,.5],[57.2,25,5],[51,36,5],[24,38,4],[19,34,3],[-19,34,3],[-24,38,4],[-51,36,5],[-57.2,25,5]];
const crown=[[-57.4,12,3],[-57,3.5,2],[-54.2,1.2,1.4],[54.2,1.2,1.4],[57,3.5,2],[57.4,12,3],[48,15,3],[30.2,13.6,3],[26,9.7,2],[-26,9.7,2],[-30.2,13.6,3],[-48,15,3]];
const recess=[[-34,10,1],[34,10,1],[28,16,4],[24,31.7,1.8],[-24,31.7,1.8],[-28,16,4]];
const shoulder=[[28,9.2,1.6],[57.3,7,2],[57,23,4],[52.3,34.7,3.8],[26,37,4],[23,34,2],[23.5,24,2],[28,15,3]];
function contour(points,p){
  const t=new Path2D();
  for(let j=0;j<points.length;j++){
    const [x,y,r=0]=points[j],a=points[(j+points.length-1)%points.length],b=points[(j+1)%points.length];
    const pt=q=>{
      const dx=q[0]-x,dy=q[1]-y,k=min(.49,r/(hypot(dx,dy)||1));
      return p(x+dx*k,y+dy*k);
    };
    const i=pt(a),o=pt(b),k=p(x,y);
    if(!j)t.moveTo(i[0],i[1]);else t.lineTo(i[0],i[1]);
    if(r)t.quadraticCurveTo(k[0],k[1],o[0],o[1])
  }
  t.closePath();return t
}
function path(c,p,fill,stroke,width=1){
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
}
function grad(c,a,b,colors){return blend(c.createLinearGradient(a[0],a[1],b[0],b[1]),colors)}
function segment(c,a,b,width,color){
  c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function oval(c,p,a,b,color,rotation=0){
  c.beginPath();c.ellipse(p[0],p[1],a,b,rotation,0,PI*2);c.fillStyle=color;c.fill()
}
// Cylinders are bounded by their projected end radii. Reflections wrap
// around the axis, keeping both edges visibly distinct at steep angles.
function tube(c,a,b,r1,r2,colors,edge='#13191dcc',light=1){
  const dx=b[0]-a[0],dy=b[1]-a[1],l=hypot(dx,dy),r=a[2]*r1,R=b[2]*r2;
  c.save();c.translate(a[0],a[1]);c.rotate(Math.atan2(dy,dx));c.scale(1,light);
  const p=new Path2D();
  p.moveTo(0,-r);p.lineTo(l,-R);p.ellipse(l,0,.78*R,R,0,-PI/2,PI/2);
  p.lineTo(0,r);p.ellipse(0,0,.78*r,r,0,PI/2,3*PI/2);p.closePath();
  // All highlights converge on the projected vanishing point of the
  // taper. The cylindrical reflections remain continuous to either end.
  const k=(R-r)/max(.001,l);
  let surface;
  if(k>.0008&&c.createConicGradient){
    surface=c.createConicGradient(-PI,-r/k,0);
    colors.forEach((q,i)=>{
      const t=Array.isArray(q)?q[0]:i/(colors.length-1);
      surface.addColorStop(.5+Math.atan((2*t-1)*k)/(2*PI),Array.isArray(q)?q[1]:q)
    })
  }else surface=grad(c,[0,-r],[0,r],colors);
  path(c,p,surface,edge,max(.44,r*.112));
  c.clip(p);
  if(colors===chrome){
    c.fillStyle=grad(c,[0,0],[l,0],['#42503945','#03110b00','#11212612','#fff8e036','#fff9e70b','#0b100e65']);c.fillRect(-r,-R-R,l+R+r,4*R);
  }
  c.restore();
}
function blade(c,p,light,travel){
  const m=p(0,0,20)[2]*.001;
  const color=(u0,v0,u1,v1,...colors)=>grad(c,p(u0*light,v0,19),p(u1*light,v1,19),colors);
  const ribbon=(a,b,col,t)=>segment(c,p(...a),p(...b),t*m,col);
  const cap=(points,z,fill,line,width=1)=>{const t=contour(points,(x,y)=>p(x,y,typeof z==='function'?z(x,y):z));path(c,t,fill,line,width*m);return t};
  // Softly radiused sole and the dark bottom edge. The shiny bevel is
  // brightest where it catches the sky, darker on the grass-facing side.
  const wall=color(-59,22,59,18,'#343632','#737568','#192521','#333531','#393f33','#212624','#131817','#7d816d','#454a44');
  const edge=color(-59,9,59,17,'#868e83','#fffef0','#9b9f91','#c9cec9','#f6f6ea','#545d55','#b4beb6','#fffceb','#9ea48e');
  const face=color(-60,8,60,13,'#29302d','#c3cdc8','#818e8d','#536163','#344340','#bfc4b3','#d6d9ca');
  const rail=color(-57+travel*14,5,58+travel*22,11,'#888c85','#c5cac6','#eef0eb','#d5d9d4','#afb7b4','#d9dcd7','#f5f4ed','#a9adaa');
  cap(outline,1.2,'#383b2f','#121712',1.65);
  for(let i=2;i<=8;i+=2)cap(outline,i,wall,wall,.7);
  cap(outline,9,edge,edge,.66);cap(outline,9.6,rail,null);
  for(const side of [1,-1]){
    const toe=shoulder.map(([x,y,r])=>[x*side,y,r]);
    const height=(x,y)=>clamp(26.5-.49*y,10,22);
    const hi=color(light*side*27,11,light*side*51,38,
      '#727e7d','#969f9e','#bcc5c4','#e1e2dc','#d2d6cf','#afb9b9','#9ca6a6');
    for(let j=0;j<5;j++)cap(toe,(x,y)=>10+(height(x,y)-10)*j/5,wall,null);
    const shoulderSurface=cap(toe,height,hi,edge,1.09);
    c.save();c.clip(shoulderSurface);
    for(let j=0;j<27;j++)ribbon([side*23,11+j,height(23,11+j)],[side*58,11+j,height(58,11+j)],j%2?'#ffffff30':'#232c2b13',.35);
    c.restore();
    ribbon([side*26,35,10],[side*51,33,11],'#fffffb99',.86);
    ribbon([side*29,15,19],[side*24,30,12],'#313835c0',1.06);
  }
  const pocket=color(-21,15,14,36,'#020709','#242d2f','#313b3e','#182122','#0f1718');
  cap(recess,9.84,pocket,'#48524c',1.45);
  ribbon([-23,31.3,10],[23,31.3,10],'#f5f6df8a',.71);
  for(let i=0;i<7;i++)ribbon([-23,16+2.1*i,10],[23,16+2.1*i,10],'#abae9e26',.52);
  // Top line, visible face loft and machined rear wall of the bridge.
  for(let j=0;j<=6;j++){
    const z=9.4+j*2.3;
    cap(crown,z,j===6?edge:face,j===6?edge:wall,.85);
  }
  ribbon([-53,1.5,22],[53,1.5,22],'#151919',2.16);
  const top=cap(crown,24,rail,edge,1.5);
  c.save();c.clip(top);
  for(let j=0;j<10;j++)ribbon([-57,2+j*1.12,24],[57,2+j*1.12,24],j%2?'#ffffff3a':'#303b4413',.32);
  c.restore();
  ribbon([-53,1.65,24.35],[53,1.65,24.35],'#fffcf3',1.25);
  ribbon([-26,9.3,24],[26,9.3,24],'#f9fdf6',.74);
  // A fine single alignment mark runs along the intended launch line.
  ribbon([0,12,10],[0,30,10],'#081614',4.05);
  ribbon([0,12,10],[0,30,10],'#fffcef',2.18);
  ribbon([0,3.1,24],[0,8.7,24],'#17201f',1.73);
  // Small flush sight dot cut in the rail and champagne-coloured ferrule.
  const dot=p(0,6,24.1);
  oval(c,dot,1.6*m,1.6*m,'#2d352d');oval(c,dot,1.14*m,1.14*m,'#ffdc94');
}
function cast(c,p,drop,shaft,lift){
  const m=p(0,18,0)[2]*.001,angle=Math.atan2(p(48,3,1)[1]-p(-48,3,1)[1],p(48,3,1)[0]-p(-48,3,1)[0]);
  c.save();
  const contact=p(0,17,0);
  c.translate(contact[0],contact[1]);c.rotate(angle);c.scale(1,.42);
  const shade=blend(c.createRadialGradient(0,0,0,0,0,71*m),['#0a1405a3','#12200791','#12180575','#15200500']);
  c.globalAlpha*=clamp(1-14*lift,.09,1);oval(c,[0,0],72*m,72*m,shade);c.restore();
  c.save();
  const shadow=contour(outline,(u,v)=>drop(u,v,clamp(22-v*.41,8,21)));
  c.shadowColor='#0a1204a0';c.shadowBlur=clamp((6+lift*165)*m,1,24);
  c.globalAlpha*=clamp(.99-lift*8,.29,.99);
  path(c,shadow,'#1820056e','#19260629',2.5*m);
  const b=drop(-39,7,20),d=drop(-45,-2,63),t=shaft(.55);
  c.strokeStyle=grad(c,d,t,['#0e15096c','#17220942','#151f071b','#08140700']);
  c.lineWidth=11*m;
  c.beginPath();c.moveTo(b[0],b[1]);c.lineTo(d[0],d[1]);c.lineTo(t[0],t[1]);c.stroke();
  c.restore()
}
function pose(s){
  const {angle=0,travel=-.03,sun=1,ground=()=>0,opacity=1,side=0}=s;

  const arc=travel/1.38,heading=angle*rad-travel*.185,sa=sin(heading),ca=cos(heading);
  const forward=travel-.02135;
  const x=forward*sin(angle*rad)+(side-.095*travel*travel)*ca;
  const y=forward*cos(angle*rad)-(side-.095*travel*travel)*sa;
  const dz=clamp((ground(x+.048*ca,y-.048*sa)-ground(x-.048*ca,y+.048*sa))/.096,-.12,.12);
  const tilt=Math.atan(dz),ct=cos(tilt),st=sin(tilt),cs=cos(arc),sn=sin(arc);
  const lift=.0028+travel*travel/2.76;
  const z=ground(x,y)+lift;
  // Roll about the stroke centre, not about the camera. The head follows
  // an arc and the hands sweep a smaller distance than the sole.
  const point=(u,v,h)=>{
    const a=.001*(u*ct-h*st),b=.001*(-v*cs-(u*st+h*ct)*sn);
    return [x+a*ca+b*sa,y-a*sa+b*ca,z+.001*((u*st+h*ct)*cs-v*sn)]
  };
  return {point,lift}
}
// Project the striking face at ball-centre height. The same geometry
// drives the ruler, the mouse and the visible face of the putter.
export function contact(P,s,travel){
  const {point}=pose({...s,travel});
  return P(...point(0,0,18.55))
}
export function drawBlade(c,P,s){
  const {travel=-.03,sun=1,ground=()=>0,opacity=1}=s;
  if(opacity<=0)return;
  const {point,lift}=pose(s);
  const p=(u,v,h)=>P(...point(u,v,h));
  const shadow=([u,v,w])=>{
    const h=w-ground(u,v),a=u-h*1.85*sun,b=v-h*.94;return P(a,b,ground(a,b));
  };
  const drop=(u,v,h)=>shadow(point(u,v,h));
  // Keep the hands under the shoulders. Aiming rotates the face more
  // than the shaft. A shoulder-driven arc moves the grip less than the toe.
  const seat=point(-46,-3,63);
  const shoulder=1.38;
  // The heel travels toward or away from the feet on angled putts.
  // Pivot that displacement about the shoulders on both axes.
  const lie=17.45*rad+clamp((seat[0]+.046)/shoulder,-.095,.095);
  const lean=(.75+.22*(s.angle||0))*rad-travel/shoulder;
  const at=d=>[seat[0]-d*sin(lie),seat[1]+d*sin(lean)*cos(lie),seat[2]+d*cos(lie)*cos(lean)];
  const neck=at(0),grip=at(.708),butt=at(.84),axis=at(1).map((v,i)=>v-neck[i]);
  const arm=d=>P(...at(d));
  c.save();c.globalAlpha*=opacity;c.lineJoin='round';c.lineCap='round';
  if(!s.noShadow)cast(c,p,drop,d=>shadow(at(d)),lift);
  if(s.shadowOnly){c.restore();return}
  blade(c,p,sun,travel);
  // An offset plumber's neck with a short squared elbow and a turned socket.
  const root=p(-38,7.3,23),knee=p(-39,7.2,44),bend=p(-40,-3,44);
  const m=root[2]*.001;
  oval(c,root,8*m,6.7*m,'#161c1bc9');
  tube(c,root,knee,.0067,.005,nickel,'#27302d',sun);
  tube(c,knee,bend,.0054,.0054,nickel,'#182022',sun);
  tube(c,bend,arm(0),.0067,.0072,nickel,'#151d1b',sun);
  tube(c,arm(-.002),arm(.002),.0074,.0074,chrome,'#101412',sun);
  tube(c,arm(.001),arm(.579),.00475,.0067,chrome,'#141b1c',sun);
  // The black elastomer grip has a shallow taper, a thin woven surface
  // and a contrasting ring at the lower ferrule.
  const size=d=>.0126+.0029*(d-.565)/.275;
  tube(c,arm(.564),arm(.572),.0094,.0127,nickel,'#161d19',sun);
  tube(c,arm(.569),arm(.84),.0126,.0155,rubber,'#0a100d',sun);
  for(let j=0;j<45;j++){
    const u=.584+j*.00545,t=arm(u),b=arm(u+.0018);
    const scale=t[2]*size(u),l=hypot(b[0]-t[0],b[1]-t[1])||1;
    const du=(b[1]-t[1])/l*scale*.96,dv=(t[0]-b[0])/l*scale*.96;
    segment(c,[t[0]-du,t[1]-dv],[b[0]+du,b[1]+dv],clamp(.00066*t[2],.35,1.8),'#dde4d920')
  }
  // Thin raised ferrule rings wrap around the front of the grip.
  const ring=(u,thickness,colors)=>{
    const p=arm(u),q=arm(u+.001),r=p[2]*size(u);
    c.save();c.translate(p[0],p[1]);c.rotate(Math.atan2(q[1]-p[1],q[0]-p[0]));
    c.beginPath();c.ellipse(0,0,r*.82,r,0,PI/2,1.5*PI);
    c.lineWidth=max(.58,thickness*p[2]);c.strokeStyle=grad(c,[0,-r],[0,r],colors);c.stroke();c.restore()
  };
  ring(.575,.0019,band);ring(.58,.0007,nickel);ring(.819,.0013,band);
  const cap=arm(.84);
  oval(c,cap,cap[2]*.0152,cap[2]*.0141,'#505653');
  oval(c,cap,cap[2]*.0146,cap[2]*.0134,'#161918');
  oval(c,cap,cap[2]*.0056,cap[2]*.0052,'#2f3330');
  oval(c,cap,.003*cap[2],.003*cap[2],'#07090a');
  c.restore();
  return {neck,grip,butt,axis,at}
}
