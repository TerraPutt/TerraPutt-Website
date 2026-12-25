// A cap, a dimpled golf ball and two floating golf gloves. Anchor the club and
// hands in the same metre space as the playable ball, including on the return view.
const {sin,cos,PI,hypot,atan2,min,max}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const clip=t=>max(0,min(1,t));
const ease=t=>clip(t)**2*(3-2*clip(t));
const vector=(v,d,k)=>v.map((x,i)=>x+k*d[i]);
const cuts=new Map();
function pose(s){
  const a=clip(s.address),w=clip(s.wave)*(1-a),t=s.time;
  const ph=t*7.8,rock=sin(t*2.65)*.018*(1-a);
  const head=[-.59+.26*a+rock*.52,.028+a*s.travel*.17,1.35-.105*a+rock];
  const end=[-.142*(1-a),mix(.133,s.travel-.02135,a),.008+.35*(a*s.travel)**2];
  const direction=[-.295-.021*a,-(.058+s.travel*.59)*a,.9];
  const u=direction.map(x=>x/hypot(...direction));
  const butt=vector(end,u,.967),lead=vector(end,u,.886),grip=vector(end,u,.763);
  const hanging=[-.91-w*.178+.059*w*sin(ph),-.17,.898+w*.441+rock+.017*w*cos(ph)];
  const reach=ease((a-.03)/.91),trail=hanging.map((v,i)=>mix(v,grip[i],reach));
  trail[2]+=.087*sin(reach*PI);
  return {head,lead,trail,end,u,butt,a,w,ph,reach};
}
export function drawPartner(c,P,s){
  const alpha=s.opacity??1;
  if(alpha<.002)return;
  const {head,lead,trail,end,u,butt,a,w,ph,reach}=pose(s),light=s.sun||1;
  // On a narrow return view let the spectator stand a step behind the
  // flag and slightly closer to it. Keep the tee and stroke fixed.
  const narrow=s.y>0&&s.h?1-ease((s.w/s.h-.48)/.43):0;
  const X=s.x+.69*narrow,Y=s.y+.41*narrow;
  const Z=narrow?(s.ground?.(X,Y)??s.z):s.z;
  // Tuck the floating spectator below the mode bar. Its putter still
  // rests on the grass, even when the camera moves towards the cup.
  const room=s.y>0?max(0,s.safeTop||0):0;
  const top=P(X+head[0],Y+head[1],Z+head[2]),foot=P(X+head[0],Y+head[1],Z);
  const shrink=room?clip((foot[1]-room-9)/max(1,foot[1]-top[1]+.377*top[2])):1;
  const scale=max(.37,shrink);
  const q=([x,y,z])=>{
    const t=P(X+(x+.59)*scale-.59,Y+y,Z+z*scale);
    return [t[0],t[1],t[2]*scale]
  };
  const turf=(x,y)=>P(X+x,Y+y,s.ground?.(X+x,Y+y)??Z);
  const ray=([x,y,z])=>turf(x-z*light*.67,y-z*.85);
  const headPt=q(head),grip=q(butt),tip=q(end);
  const ground=turf(-.59,.035),size=headPt[2]*.00265;
  c.save();c.lineJoin=c.lineCap='round';c.globalAlpha*=alpha;
  function paint(d,f,b,l=1){
    let p=cuts.get(d);
    if(!p){p=new Path2D(d);if(cuts.size<96)cuts.set(d,p)}
    if(f){c.fillStyle=f;c.fill(p)}
    if(b){c.lineWidth=l;c.strokeStyle=b;c.stroke(p)}
  }
  function poly(pts,f,b,l=1,close=false){
    c.beginPath();for(let p of pts)c.lineTo(p[0],p[1]);if(close)c.closePath();
    if(f){c.fillStyle=f;c.fill()}
    if(b){c.lineWidth=l;c.strokeStyle=b;c.stroke()}
  }
  function oval(x,y,rx,ry,f,b,l=1,turn=0){
    c.beginPath();c.ellipse(x,y,rx,ry,turn,0,PI*2);
    if(f){c.fillStyle=f;c.fill()}
    if(b){c.lineWidth=l;c.strokeStyle=b;c.stroke()}
  }
  const ramp=(g,colors)=>{colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g};
  const grad=(x,y,X,Y,...colors)=>ramp(c.createLinearGradient(x,y,X,Y),colors);
  const lamp=(x,y,X,Y,r,...colors)=>ramp(c.createRadialGradient(x,y,0,X,Y,r),colors);
  const at=([x,y],turn,k,fn)=>{c.save();c.translate(x,y);c.rotate(turn);c.scale(k,k);fn();c.restore()};
  const glow='#b7ffdf',tea='#072e2a',linen='#fff8de';
  // The projected locator sits flush with the slope. The club alone casts
  // a shadow on the turf, so the floating portrait never suggests a body.
  at(ground,0,ground[2],()=>{
    c.save();c.scale(1,.32);
    oval(0,0,.38,.38,lamp(0,0,0,0,.38,'#11261586','#16241846','#0c170e00'));c.restore();
  });
  const orbit=(r,t0,t1)=>{
    const pts=[];for(let i=0;i<=48;i++){
      const v=mix(t0,t1,i/48);pts.push(turf(-.59+r*cos(v),.035+r*sin(v)))
    }return pts
  }
  poly(orbit(.27,0,2*PI),'#174a3f45','#0d463766',max(.8,size*3.1),true);
  poly(orbit(.27,0,2*PI),null,'#a1f7d9cd',max(.75,size*1.85),true);
  poly(orbit(.308,.89*PI,1.76*PI),null,'#ffdea0bc',max(.82,size*2.45));
  poly([ray(end),ray(butt)],null,grad(...ray(end).slice(0,2),...ray(butt).slice(0,2),'#101b1380','#1d230a00'),max(.8,tip[2]*.017));
  poly([ray(vector(end,[-1,0,0],.065)),ray(vector(end,[1,0,0],.065))],null,'#1624066b',max(1,tip[2]*.041));
  // Rounded cap silhouette and asymmetrical rim light track the warm sun.
  const yaw=.085+.464*a+.039*sin(ph*.28)*(1-a),nod=.28*a;
  at(headPt,.056*w*sin(ph*.53)+nod,size,()=>{
    const face=lamp(42*light,-54,1,-6,109,'#fffef3','#fff9e7','#eee9d8','#c3d8cf','#71978b');
    c.save();c.shadowBlur=max(4,17*size);c.shadowColor='#acfce2cb';
    oval(0,0,99,99,face,glow,2.65);c.restore();
    c.save();oval(0,0,98.7,98.7);c.clip();
    // Dimple centres are rotated on a sphere; avoid the eyes and smile.
    for(let j=-2;j<=5;j++){
      const lat=.26*j,sy=sin(lat),sz=cos(lat);
      for(let k=-7;k<=7;k++){
        const phi=.294*(k+.45*(j&1)),x=sin(phi)*sz,z=cos(phi)*sz;
        if(z>.64&&sy>-.32&&sy<.64)continue;
        const xi=x*cos(yaw)+z*sin(yaw),zi=z*cos(yaw)-x*sin(yaw);
        const yi=sy*cos(nod)+zi*sin(nod),depth=zi*cos(nod)-sy*sin(nod);
        if(depth<.11)continue;
        const theta=atan2(yi,xi);
        oval(98*xi,98*yi+1,8*depth,8,'#fffffa77',null,0,theta);
        oval(98*xi,98*yi-1,8*depth,8,'#285e4b28',null,0,theta);
      }
    }
    c.fillStyle=grad(0,-48,0,20,'#051f27c2','#0e362f30','#003d3200');c.fillRect(-103,-106,205,130);
    c.translate(yaw*77,nod*64);c.scale(cos(yaw),1);
    const blink=1-.93*max(0,1-Math.abs((s.time+.7)%3.8-.45)/.107);
    for(let j of [-1,1]){
      const x=j*37;
      oval(x,7,9.4,15*blink,tea);
      if(blink>.36)oval(x-2.2,2,2.8,3.45,'#fffcea');
      oval(j*53,29,12,5.8,'#efad7779',null,0,.2*j);
    }
    paint('M-20 36Q0 59 21 35',null,tea,6);
    c.restore();
    // The crown, welt, curved peak and stitched contour insignia share
    // the same gaze rotation, with the peak dipping as the player addresses.
    c.save();c.translate(0,nod*31);
    const crown=lamp(47*light,-131,0,-42,148,'#438870','#226854','#104c40','#07382f','#032924');
    paint('M-105-18Q-110-104-37-122Q4-135 48-117Q104-99 104-21C70-52-48-43-105-18Z',crown,'#affade',2.8);
    const offset=yaw*60;
    c.save();c.translate(offset,0);c.scale(cos(yaw),1);
    paint('M-66-31Q-65-114-7-125M65-36Q57-110-7-125',null,'#91c4a44d',2.2);
    oval(-7,-126,9,4.3,'#ddbe84',glow,1.4);
    for(let j=0;j<3;j++)oval(0,-86+j*8,23-j*3,8,null,'#ffdf99',3.4,-.04);
    c.restore();
    const side=cos(yaw);
    c.translate(offset,-5);c.scale(side,1);
    c.save();c.shadowBlur=13*size;c.shadowColor='#08201755';c.shadowOffsetY=6*size;
    paint('M-98-24C-57-59 61-57 103-23C124-4 85 5 49-1Q-17-19-71-9Q-111-4-98-24Z',tea);c.restore();
    paint('M-101-22C-66-52 58-65 103-25Q122-5 84-6C37-11-4-26-74-14Q-114-7-101-22Z',grad(-85,0,93,-46,'#073a34','#286450','#1c5949','#48866c'),'#add1a982',1.6);
    paint('M-89-12C-2-30 67-4 94-6Q114-8 106-18',null,'#f3d18e',3.5);
    c.restore();
  });
  // All of the club geometry lives in metres, including the face directly
  // behind the ball. Both grips follow the projected shaft during the stroke.
  const heel=q(vector(end,[-.046,-.005,.03],1)),neck=q(vector(end,[-.054,-.002,.056],1));
  const club=[[-.077,-.057,0],[.071,-.057,0],[.074,0,0],[-.077,0,0]];
  const headTop=club.map(v=>q(vector(end,[v[0],v[1],.026],1)));
  const metal=max(.86,tip[2]*.007);
  poly([heel,neck,grip],null,'#123531',metal*2.1);
  poly([heel,neck,grip],null,'#d9e0d9',metal*1.15);
  poly([neck,grip],null,'#f9fffa',metal*.55);
  poly(club.map(v=>q(vector(end,v,1))), '#0a272a','#b3f5db',metal*.66,true);
  poly(headTop,'#58847c','#eef1dc',metal*.7,true);
  poly([q(vector(end,[0,-.051,.026],1)),q(vector(end,[0,-.004,.026],1))],null,linen,metal*.74);
  const sleeve=q(vector(end,u,.614));
  poly([sleeve,grip],null,'#072725',3.1*metal);
  poly([sleeve,grip],null,'#477d6a',1.6*metal);
  const phi=atan2(neck[1]-grip[1],neck[0]-grip[0])-PI/2;
  const glove=(p,angle,open,near)=>{
    at(p,angle,p[2]*.0011,()=>{
      const silk=lamp(35*light,-24,0,2,96,'#fffff4','#fff5d9','#bad4ca','#6f9389');
      if(open>.001){
        c.save();c.globalAlpha*=ease(open*3);c.scale(1,open*.66+.34);
        for(const [x,y,d] of [[-42,-83,-16],[-16,-110,-4],[12,-107,5],[39,-91,12],[48,1,32]]){
          const finger=[[x*.84,x<45?-17:20],[x+d,x<45?y:-30]];
          poly(finger,null,'#305e55',30);poly(finger,null,glow,28);
          poly(finger,null,silk,25);
        }
        paint('M-49-32Q-7-58 48-32L60-2Q59 24 34 55L-36 55Q-63 17-49-32',silk,glow,2.1);
        paint('M-21-4Q11-12 30 5Q6 11 7 34',null,'#78958e9e',3);
        paint('M-39 44Q0 52 40 44L33 73Q0 83-35 73Z',tea,glow,2.4);
        paint('M-29 59Q0 66 32 59',null,'#f7d58b',3.2);
        c.restore();
      }
      if(open<1){
        c.save();c.globalAlpha*=1-open;
        if(near)c.scale(-1,1);
        paint('M-63-32Q-54-56-19-57L26-53Q50-50 47-25Q66-11 51 5Q62 22 43 30Q49 53 18 55L-32 50Q-74 36-63-32Z',silk,glow,3);
        paint('M47-25L11-25M51 5L10 2M41 30L8 28',null,'#618379b0',3.7);
        paint('M-47-1Q-41-30-1-39Q27-33 18-14L-13 2Q-26 22-42 17Z',grad(0,-31,5,15,'#fffdea','#eee9d6','#96b8a9'),'#8fa99b',2.1);
        paint('M-68-34L-48-40Q-60 2-45 39L-68 34Q-78 0-68-34Z',tea,glow,2.1);
        c.restore();
      }
    })
  };
  glove(q(lead),phi,0,false);
  glove(q(trail),mix(-.11+.27*w*sin(ph),phi,reach),1-ease((reach-.14)/.79),true);
  c.restore()
}
