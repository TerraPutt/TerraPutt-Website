// Native 1344 x 756, photographed from the near third of the Houston green.
// The pixel coordinates stay in the photograph's own frame. No flag removal
// is needed here and the left-hand waterline is part of the picture.
const W=1344, cupU=944,cupV=508;
// One fixed landmark in the original photograph. All cameras use the
// same framing. Only the ball and the surface change with a shot profile.
export function estatePhoto(w,h){
  // Preserve the wide photograph's framing. On phones keep enough of the
  // far lobe on both sides of the pin to read its break.
  const wide=Math.min(1,Math.max(0,(w/h-.86)/.8));
  const pinX=w*(.56+.127*wide),pinY=h*(.46-.021*wide);
  const pad=Math.max(20,Math.min(.042*w,52))+.01*h;
  const scale=Math.max((pinX+pad)/cupU,(w-pinX+pad)/(W-cupU),(pinY+.065*h)/cupV);
  return {pinX,pinY,x:pinX-cupU*scale,y:pinY-cupV*scale,scale};
}
// A metre at the pin in the common forward view. Carry the pin, cloth
// and shadow through a rolled or tilted view as one object. The projected
// centre and radius of the physical cup still come from the roll surface.
export function pinFrame(P,w,h,roll,blend=1){
  const cr=Math.cos(roll),sr=Math.sin(roll),m=Math.min(.158*h,.35*w);
  P.pin=(x,y,k,point,across,up)=>{
    const px=x+m*(across*cr+up*sr),py=y+m*(across*sr-up*cr);
    return [point[0]+blend*(px-point[0]),point[1]+blend*(py-point[1]),k+blend*(m-k)]
  };
}
// Trace the inner edge of the collar once in the source photograph. The
// extended near end continues into procedural turf beneath the golfer.
const edge=[[0,701]];
for(const [a,b,c,d,e,f] of [
  [154,644,311,593,479,552],
  [596,523,644,506,685,484],
  [720,463,811,455,906,457],
  [1053,458,1207,482,1208,510],
  [1209,544,1111,531,1106,594],
  [1103,643,1162,705,1205,751]
]){
  const [x,y]=edge.at(-1);
  for(let i=1;i<=22;i++){
    const t=i/22,r=1-t;
    edge.push([r*r*r*x+3*r*r*t*a+3*r*t*t*c+t*t*t*e,r*r*r*y+3*r*r*t*b+3*r*t*t*d+t*t*t*f]);
  }
}
// Continue the photographed tangent smoothly into the near-field turf.
// The shader and the grid must agree even after the last photographed row.
export function apron(fx,cx,ca,sa,Z,end){
  const depth=ca*Z+sa*end;
  const right=(1205-cx)*depth/fx;
  const tangent=43/46*Z/depth-sa*(1205-cx)/fx;
  return d=>right-.055*d+.155*d*d+(tangent+.055)*d/(1+Math.abs(d)*1.7)
}
// Take the same boundary back to ground space. Projecting the loop with P
// keeps the guide clipped to the collar even halfway through a head turn.
export function groundEdge({fx,cx,cy,ca,sa,Z},{X,Y=0,si=0,co=1}){
  function ray(u,v){
    const s=(v-cy)/fx,depth=Z/(ca+s*sa);
    return [(u-cx)*depth/fx,(sa-s*ca)*depth];
  }
  const vertices=edge.map(([u,v])=>ray(u,v));
  const end=vertices.at(-1)[1],right=apron(fx,cx,ca,sa,Z,end);
  const left=ray(-142,751)[0];
  // Continue along the same apron curve as the turf shader. Both the
  // projected grid and the brush pick test use this one closed outline.
  const count=Math.ceil(Math.max(5,end+Y+3.4)*6);
  for(let i=1;i<=count;i++){
    const d=i/6;
    vertices.push([right(d),end-d]);
  }
  vertices.push([left-.19*count/6,end-count/6],[left,end]);
  const world=vertices.map(([x,y])=>[X+x*co+y*si,Y+y*co-x*si]);
  const xs=world.map(p=>p[0]),ys=world.map(p=>p[1]);
  const bounds=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
  function project(P){
    const outline=new Path2D();
    for(const [x,y] of world){
      const p=P(x,y,0);outline.lineTo(p[0],p[1]);
    }
    outline.closePath();return outline;
  }
  project.bounds=bounds;
  return project;
}
