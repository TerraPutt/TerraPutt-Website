// Pixel masks are measured on the uncropped 2048 × 1152 photographs. The
// camera applies its framing independently on desktop and portrait screens.
export const water = `
float tideWindow(float x,float lo,float hi,float softness){
  return smoothstep(lo,lo+softness,x)*(1.-smoothstep(hi-softness,hi,x));
}

// Use the exact sight line between each pair of corners. Softening only
// inside the quadrilateral keeps the stone coping and flagstick stationary.
float tidePool(vec2 p, vec2 left, vec2 far, vec2 right, vec2 nearCorner, float pin){
  float back=far.y+max((p.x-far.x)*(far.y-left.y)/(far.x-left.x),
                       (p.x-far.x)*(right.y-far.y)/(right.x-far.x));
  float front=nearCorner.y+min((p.x-nearCorner.x)*(nearCorner.y-left.y)/(nearCorner.x-left.x),
                              (p.x-nearCorner.x)*(right.y-nearCorner.y)/(right.x-nearCorner.x));
  return tideWindow(p.y,back+2.,front-2.,5.)*smoothstep(4.,9.,abs(p.x-pin));
}

float tideAlpineLake(vec2 p){
  // Calm inlet between the pines. Stop above the grasses, infinity-edge wall
  // and shrub at the right end. Its ripples are separate from the pool's.
  float top=628.+11.*(1.-smoothstep(658.,746.,p.x));
  float bottom=817.-42.*smoothstep(647.,881.,p.x);
  bottom=min(bottom,762.-45.*smoothstep(858.,953.,p.x)-17.*smoothstep(960.,1098.,p.x));
  float left=603.-29.*smoothstep(660.,778.,p.y);
  float right=1184.-95.*smoothstep(651.,700.,p.y);
  return tideWindow(p.x,left,right,18.)*tideWindow(p.y,top,bottom,10.);
}

float tidePacific(vec2 p){
  // Open water only. The bluff, distant coves and horizon have no flow.
  float headlands=1162.-3.55*(p.y-503.);
  float meadow=606.+.077*(p.x-855.)-17.*smoothstep(1670.,1800.,p.x);
  float mask=smoothstep(max(835.,headlands),max(835.,headlands)+40.,p.x);
  mask*=tideWindow(p.y,503.,meadow,19.);
  return mask*smoothstep(4.,9.,abs(p.x-1367.));
}

vec3 movingWater(sampler2D plate,vec2 p,vec2 dims,float pacific,float seconds,vec3 base){
  // Derivatives are evaluated before any fragment-dependent early returns.
  vec2 dx=dFdx(p)*.75/dims, dy=dFdy(p)*.75/dims;
  float footprint=max(length(dx*dims),length(dy*dims));
  float mask,depth;
  bool oceanView=pacific>.5;
  bool poolView=pacific<0.;
  if(oceanView){
    if(p.y<503. || p.y>700. || p.x<835.)return base;
    mask=tidePacific(p);
    depth=clamp((p.y-503.)/187.,0.,1.);
  }else if(poolView){
    if(p.y<663. || p.y>795. || p.x<560.)return base;
    mask=tidePool(p,vec2(568.,675.),vec2(786.,666.),vec2(1920.,736.),vec2(1710.,788.),1440.);
    depth=clamp((p.y-666.-.061*(p.x-786.))/52.,0.,1.);
  }else{
    if(p.y<625. || p.y>820. || p.x<574.)return base;
    poolView=p.x>=1190. || (p.x>957. && p.y>704.+.085*(1190.-p.x));
    if(poolView){
      mask=tidePool(p,vec2(985.,726.),vec2(1192.,707.),vec2(2008.,760.),vec2(1882.,808.),1490.);
      mask*=smoothstep(4.,10.,abs(p.x-1492.));
      depth=clamp((p.y-707.-.065*(p.x-1192.))/55.,0.,1.);
    }else{
      mask=tideAlpineLake(p);
      depth=clamp((p.y-628.)/185.,0.,1.);
    }
  }
  if(mask<=.001)return base;

  // Multiple wind directions create short, irregular runs of light on the
  // surface. Attenuate the fine highlights on smaller displays.
  float t=seconds*(poolView?1.12:oceanView?.76:.60);
  float x=p.x,y=p.y-(oceanView?503.:poolView?700.:628.);
  float phase=y*(1.48-.36*depth);
  float a=sin(phase-1.61*t+.056*x+1.34*sin(.083*x-.77*t+.25*y));
  float b=cos(.62*phase-.074*x+1.18*t+.98*sin(.052*x+.48*t));
  float fine=1.-smoothstep(1.15,3.4,footprint);
  float d=sin(1.63*phase+.123*x-2.39*t+1.75*b);
  float shimmer=.47*a+.33*b+.20*d*fine;
  vec2 shift=vec2(.18*a+.10*b,shimmer+.38*b);
  shift*=(poolView?1.65:oceanView?.55:.95)*(.46+.54*depth);
  vec3 reflected=textureGrad(plate,(p+mask*shift)/dims,dx,dy).rgb;

  // Restrict the gold glints to incoming light reflected in the photograph.
  float lit=smoothstep(.19,.76,dot(base,vec3(.27,.63,.10)));
  float sunAxis=oceanView?1805.:712.;
  float offset=(x-sunAxis)/(oceanView?36.+80.*depth:27.+52.*depth);
  float path=poolView?0.:exp(-offset*offset);
  float strength=poolView?.088:oceanView?.040:.052;
  reflected*=1.+(strength+.064*path)*shimmer;
  float glint=pow(max(0.,shimmer),5.)*lit*fine;
  reflected+=vec3(1.,.88,.65)*glint*(poolView?.18:.028+.37*path);
  return mix(base,reflected,mask);
}`;
