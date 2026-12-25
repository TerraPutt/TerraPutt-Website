// Horizontal putter travel is in metres. Each new part of the forward
// stroke gets a vote proportional to its length, never the number of events
// or the time the mouse lingered there. The meter and the strike share it.
function average(points,scale){
  const n=points.length;
  if(n<2)return 0;
  const end=points[n-1],top=points[0][1],length=top-end[1];
  if(length<=0)return 0;
  // If the mouse rested at the top, its first timestamp includes the hold.
  // Use the first timed forward movement for the short unsampled lead-in.
  let a=0;
  const gap=points[1][0]-points[0][0];
  if(gap>58&&top-points[1][1]<.47*top){
    if(n<3)return 0;
    a=1
  }
  const first=points[a],span=end[0]-first[0],count=n-a;
  if(span<1)return 0;
  const pixel=1/scale;
  // A constant-speed pass can round by half a pixel at either end of any
  // sample interval. Fit the whole pass if one straight line explains it.
  let mt=0,mx=0,tt=0,tx=0,whole=true;
  for(let i=a;i<n;i++){
    const [time,u]=points[i],t=time-first[0];
    mt+=t;mx+=u;tt+=t*t;tx+=t*u;
    if(Math.abs(u*scale-Math.round(u*scale))>1e-5)whole=false
  }
  mt/=count;mx/=count;
  const slope=(tx-count*mt*mx)/Math.max(.00001,tt-count*mt*mt);
  let err=0;
  for(let i=a;i<n;i++){
    const [time,u]=points[i];
    err=Math.max(err,Math.abs(u-mx-slope*(time-first[0]-mt)))
  }
  if(err<=pixel*1.02){
    if(whole&&count>=3&&count<=64){
      let lo=0,hi=Infinity;
      for(let i=a+1;i<n&&lo<=hi;i++)for(let j=a;j<i;j++){
        const dt=points[i][0]-points[j][0],ds=points[j][1]-points[i][1];
        lo=Math.max(lo,(ds-pixel)/dt);hi=Math.min(hi,(ds+pixel)/dt)
      }
      if(lo<=hi)return 500*(lo+hi)
    }
    return Math.max(0,-1000*slope)
  }

  // Split only at resolved changes in speed. Combining near-collinear
  // samples prevents quantization and batched mouse events from making
  // a series of tiny, high-speed spikes look like a powerful swing.
  const pending=[[a,n-1]];
  let sum=0;
  while(pending.length){
    const [i,j]=pending.pop();
    const [t0,u0]=points[i],[t1,u1]=points[j],dt=t1-t0,dx=u0-u1;
    if(dx<=0)continue;
    let pivot=-1,worst=1.65*pixel;
    for(let k=i+1;k<j;k++){
      const [t,x]=points[k];
      if(t-t0<3||t1-t<3)continue;
      const dev=Math.abs(x-u0+dx*(t-t0)/dt);
      if(dev>worst){worst=dev;pivot=k}
    }
    if(pivot>=0){pending.push([pivot,j],[i,pivot]);continue}
    // Segment speed times distance. Waiting at a fixed spot has zero
    // weight. Never count any distance travelled beyond the ball.
    const weight=dx+(i===a?top-u0:0);
    sum+=weight*(1000*dx/dt)
  }
  return sum/length
}

export function measure(d,t,u){
  const h=d.history,prev=h.at(-1)||[d.start,0],scale=d.scale||550;
  t=Math.max(t,prev[0]+.1);
  if(u>=.032)d.armed=true;
  const crossing=d.armed&&prev[1]>0&&u<=0;
  h.push([t,u]);
  if(h.length>3)h.shift();
  const run=d.forward??=[];
  const last=run.at(-1);
  if(!d.armed||!last||u>=run[0][1]){
    run.length=0;
    if(d.armed)run.push([t,u]);
    d.mean=0
  }else if(u<last[1]){
    // Keep the instant the face crossed the ball, even if the browser
    // reported a point on the other side of it.
    if(crossing){
      t=prev[0]+(t-prev[0])*prev[1]/(prev[1]-u);
      u=0
    }
    const gap=t-last[0],distance=last[1]-u;
    // Pointer devices often report nothing while at rest. If a long
    // silence separates two short movements, preserve the speed of the
    // completed stroke and split off the stationary part of the gap.
    if(gap>125&&d.mean>0&&distance<.25*run[0][1]){
      const travelMs=Math.max(1,1000*distance/d.mean);
      if(travelMs<gap*.4)run.push([t-travelMs,last[1]])
    }
    run.push([t,u]);
    d.mean=average(run,scale)
  }else if(u===last[1]&&t-last[0]>22){
    // Keep both ends of a stationary interval, without collecting every
    // repeated reading. A slight backwards wobble never adds power.
    if(run.at(-2)?.[1]===u)last[0]=t;
    else run.push([t,u])
  }
  return {speed:d.mean||0,crossing,t,u}
}
