// Coordinates in metres. +y is down the putting line, z is the height of
// the bottom of the ball relative to the local surface. The target stroke
// and every actual stroke use the same rolling resistance and terrain.
const G=9.80665,g=G*5/7,drag=.60,terminal=.54,dt=.01,eps=.001;
const R=.054,ball=.02135;
const {sin,cos,sqrt,hypot,abs,min,max,PI}=Math;
const clamp=(x,lo=0,hi=1)=>max(lo,min(hi,x));
const mix=(a,b,u)=>a+(b-a)*u;
const smooth=u=>u*u*(3-2*u);

// Continuous intersection with the opening, including a shallow chord whose
// two end samples both lie on turf. Tangencies do not take the ball off line.
function entry(x,y,dx,dy){
  const d=dx*dx+dy*dy,dot=x*dx+y*dy;
  if(dot>=0||!d)return;
  const c=x*x+y*y-R*R,D=dot*dot-d*c;
  if(D<=0||c< -1e-10)return;
  const f=max(0,c/(-dot+sqrt(D)));
  if(f<=1)return f;
}

export function stroke(hole,angle=0,pace=1,launch){
  const {height,length:L}=hole;
  const speed=launch??clamp(pace,.006,1.65)*sqrt(terminal**2+2*(drag*L+g*(height(0,L)-height(0,0))));
  const a=clamp(angle,-30,30)*PI/180;
  let x=0,y=0,vx=speed*sin(a),vy=speed*cos(a),time=0,contact;
  const points=[{x,y,t:0,v:speed,z:0}],events=[],scale=g*dt/(2*eps);
  function add(X,Y,T,V,z=0){
    x=X;y=Y;time=T;
    if(T-points.at(-1).t<1e-9)points.pop();
    points.push({x,y,t:T,v:V,z})
  }
  function finish(made){
    const side=made?0:x,long=made?0:y-L;
    return {points,made,speed,miss:hypot(side,long),side,long,duration:time,events,contact};
  }
  function impact(kind,strength){events.push({kind,t:time,strength:clamp(strength)})}

  // The approach chord uses the actual direction of travel at the near lip.
  function cup(v,ux,uy){
    const nx=x/R,ny=(y-L)/R,offset=nx*uy-ny*ux;
    const b=clamp(abs(offset)),side=offset<0?-1:1,c=sqrt(max(0,1-b*b));
    const rise=(height(x+eps*ux,y+eps*uy)-height(x-eps*ux,y-eps*uy))/(2*eps);
    // Penner, The Physics of Putting (2002), Eq. 23. Local grade changes
    // gravitational clearance slightly. No extra aim or speed forgiveness.
    const capture=(1.63+.87*clamp(rise,-.1,.1))*(1-b*b);
    const made=v<=capture;
    const skip=!made&&v>1.46&&b<.57;
    const rattle=made&&(v>1.19||b>.56||v>.9*capture);
    const kind=made?(rattle?'rattle':'drop'):skip?'skip':'lip';
    const t0=time,x0=x,y0=y;
    contact={kind,t:time,speed:v,offset:offset*R,ux,uy};
    if(made&&!rattle){
      // The last stretch is a free drop. Keep the approach intact right
      // up to the edge rather than bending the last part toward the flag.
      const duration=min(.092,.057/max(v,.01));
      for(let i=1;i<=18;i++){
        const t=duration*i/18,u=i/18,d=v*t;
        const pull=smooth(u)*.79;
        add((x0+ux*d)*(1-pull),L+(y0-L+uy*d)*(1-pull),t0+t,v*(1-u*u),-.035*u*u);
      }
    }else if(skip||made&&b<.44){
      // Follow free fall through the opening to the sphere's first contact
      // with the far edge. Find the radius at impact, not just the centre.
      let lo=R*c/v,hi=2*lo;
      for(let j=0;j<20;j++){
        const t=(lo+hi)/2,r=hypot(x0+ux*v*t,y0-L+uy*v*t);
        if(hypot(R-r,max(0,ball-.5*G*t*t))>ball)lo=t;else hi=t;
      }
      for(let j=1;j<=16;j++){
        const t=hi*j/16;
        add(x0+ux*v*t,y0+uy*v*t,t0+t,v,-.5*G*t*t)
      }
      contact.strike=time;
      if(made){
        // A firm putt can strike the inside wall and still drop. Reflect
        // horizontally off the wall, with too little lift to clear the lip.
        impact('lip',v/1.7);
        const X=x,Y=y,r=hypot(X,Y-L),rx=X/r,ry=(Y-L)/r;
        const inward=ux*rx+uy*ry,z=points.at(-1).z;
        for(let j=1;j<=26;j++){
          const t=.105*j/26;
          add(X+(ux-1.63*inward*rx)*v*.39*t,Y+(uy-1.63*inward*ry)*v*.39*t,
            contact.strike+t,.39*v*(1-j/26),z+.235*t-.5*G*t*t)
        }
        contact.end=time;
        return true
      }
      impact('skip',v/2.3);
      // Inelastic edge impact. A deeper strike takes more forward speed
      // out of the ball. A glancing strike also redirects it across the line.
      const depth=.5*G*hi*hi,normal=clamp((ball-depth)/ball);
      const turn=side*b*(.25+.87*(1-normal));
      const ex=ux*cos(turn)-uy*sin(turn),ey=ux*sin(turn)+uy*cos(turn);
      let roll=v*clamp(.22+.83*normal,.39,.91);
      let up=min(.97,sqrt(max(0,v*v-roll*roll-2*G*depth))*.61,.63+.36*normal);
      // Follow a parabola over the real surface, solving the landing time
      // on each hop and damping both vertical and horizontal velocity.
      for(let bounce=0;bounce<3;bounce++){
        const X=x,Y=y,t0=time,z0=points.at(-1).z;
        const base=height(X,Y)+z0;
        const slope=(height(X+ex*eps,Y+ey*eps)-height(X-ex*eps,Y-ey*eps))/(2*eps);
        const vz=up+roll*slope;
        const altitude=t=>base+vz*t-G*.5*t*t-height(X+ex*roll*t,Y+ey*roll*t);
        let l=up/G,r=max(.03,3*l);
        for(let j=0;j<18;j++){const mid=(l+r)*.5;if(altitude(mid)>0)l=mid;else r=mid}
        const n=max(5,Math.ceil(r*240));
        for(let j=1;j<=n;j++){
          const t=r*j/n;
          add(X+ex*roll*t,Y+ey*roll*t,t0+t,roll,j===n?0:altitude(t))
        }
        if(bounce<2)impact('bounce',up/.88);
        roll*=bounce===0?.90:.972;
        up*=.38;
        if(up<.105)break
      }
      vx=ex*roll;vy=ey*roll;
    }else{
      // Parametric travel along the inside rim. Match the inward velocity
      // at entry, then invert its radial component as the ball climbs out.
      // Near the capture boundary, the wrap is longer and loses more energy.
      const catchRatio=clamp(capture/max(.001,v)),glance=clamp(c/.56);
      const wrap=made?1:glance*(.06+2.58*catchRatio**2);
      const sweep=2*Math.acos(b)+wrap;
      const depth=min(ball*.94,R*(1-b)*(1+.23*wrap));
      const tangent=min(sweep,PI*depth*b/(R*max(.001,c)));
      const endV=made?max(.18,v*.48):v*clamp(1-glance*(.105+.64*catchRatio**1.65),.24,.99);
      let px=x,py=y,prev=v;
      const n=max(22,Math.ceil(32*sweep));
      for(let j=1;j<=n;j++){
        const u=j/n,fall=made?smooth(clamp((u-.58)/.42)):0;
        const phi=side*(tangent*u+(sweep-tangent)*smooth(u));
        const bite=depth*sin(PI*u),radius=mix(R-bite,.012,fall);
        const X=(nx*cos(phi)-ny*sin(phi))*radius,Y=L+(ny*cos(phi)+nx*sin(phi))*radius;
        const z=mix(sqrt(max(0,ball*ball-bite*bite))-ball,-.034,fall);
        const V=mix(v,endV,smooth(u))+.07*sin(PI*u);
        const sec=hypot(X-px,Y-py)/max(.16,(prev+V)/2);
        add(X,Y,time+sec,V,z);
        if(j===Math.round(n*.4)){contact.strike=time;impact('lip',clamp(.24+v*.37)*glance)}
        px=X;py=Y;prev=V
      }
      const phi=side*wrap;
      vx=(ux*cos(phi)-uy*sin(phi))*endV;
      vy=(ux*sin(phi)+uy*cos(phi))*endV;
    }
    contact.end=time;
    return made;
  }
  // A ball can roll back through the bowl or over a ridge for more
  // than eight seconds. Let the turf bring it to rest.
  for(let i=1;i<=1800;i++){
    const u=x+vx*dt/2,v=y+vy*dt/2;
    const ax=vx-scale*(height(u+eps,v)-height(u-eps,v));
    const ay=vy-scale*(height(u,v+eps)-height(u,v-eps));
    const vel=hypot(ax,ay);
    const fringe=clamp(max(v-L-1.15,abs(u)-1.6)/.45);
    const loss=(drag+fringe*1.75+max(0,v-L-1.52,abs(u)-1.82)*6)*dt;
    const k=vel>loss?1-loss/vel:0;
    const nx=u+ax*k*dt/2,ny=v+ay*k*dt/2;
    if(abs(y-L)<.13&&abs(x)<.13&&(!contact||time>contact.end+.01)){
      const dx=nx-x,dy=ny-y,f=entry(x,y-L,dx,dy);
      if(f!==undefined){
        const mx=mix(vx,ax*k,f),my=mix(vy,ay*k,f),V=hypot(mx,my),d=hypot(dx,dy);
        add(x+dx*f,y+dy*f,time+dt*f,V);
        if(cup(V,dx/d,dy/d))return finish(true);
        continue
      }
    }
    vx=ax*k;vy=ay*k;
    add(nx,ny,time+dt,hypot(vx,vy));
    if(!k)break;
  }
  return finish(false)
}

// Flight and rim contact have sub-frame samples. Search by timestamp so
// scrubbing the replay produces exactly the same position as live play.
export function sample(path,seconds){
  const {duration,points}=path,t=clamp(seconds,0,duration);
  let lo=0,hi=points.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(points[mid].t<=t)lo=mid;else hi=mid}
  const p=points[lo],q=points[hi],u=clamp((t-p.t)/(q.t-p.t||1));
  return {x:mix(p.x,q.x,u),y:mix(p.y,q.y,u),v:mix(p.v,q.v,u),t,z:mix(p.z||0,q.z||0,u)}
}
