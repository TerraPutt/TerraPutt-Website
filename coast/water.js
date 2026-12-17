// Water lives in the original camera's pixel coordinates. Keep this independent
// of the canvas resolution, camera move, and detail level of the source.
export const water = `
float tideNoise(vec2 q) {
  vec2 i=floor(q), f=fract(q);
  f=f*f*(3.-2.*f);
  vec4 x=fract((i.x+vec4(0,1,0,1))*.1031);
  vec4 y=fract((i.y+vec4(0,0,1,1))*.11369);
  vec4 s=x*(y+33.33)+y*(x+17.17);
  vec4 value=fract((x+s)*(y+s));
  return mix(mix(value.x,value.y,f.x),mix(value.z,value.w,f.x),f.y);
}

float tideWindow(float x,float lo,float hi,float softness){
  return smoothstep(lo,lo+softness,x)*(1.-smoothstep(hi-softness,hi,x));
}

float tideOval(vec2 p, vec4 ellipse) {
  return (length((p-ellipse.xy)/ellipse.zw)-1.)*ellipse.w;
}

// Three crossing short-wavelength components perturb reflected light. Their
// apparent spacing opens up as the eye approaches the near edge of the water.
vec3 tideRipples(vec2 p,float depth,float t){
  float u=p.y*(1.97-.51*depth);
  float a=sin(u-1.78*t+1.52*sin(.097*p.x-.73*t)+.068*p.x);
  float b=cos(.71*u+.109*p.x+1.61*t+sin(.044*p.x-.87*t));
  float c=sin(1.81*u-.135*p.x+2.33*t+1.53*a);
  return vec3(a,b,c);
}

vec3 tideLake(sampler2D plate,vec2 p,vec2 dims,bool tall,float t,vec3 base,vec2 dx,vec2 dyUV){
  float x=p.x,y=p.y;
  float mask;
  if(tall) {
    // Inlet, tips of foreground evergreens, terrace, then right shore.
    float top=995.+max(0.,x-505.)*.115;
    float bottom=1081.-18.*smoothstep(407.,548.,x);
    mask=tideWindow(x,249.,848.,14.)*tideWindow(y,top,bottom,7.);
    mask*=1.-smoothstep(1022.,1044.,y)*(1.-smoothstep(311.,365.,x));
    mask*=1.-smoothstep(1049.,1067.,y)*(1.-smoothstep(390.,412.,x));
    mask*=smoothstep(3.,6.,abs(x-626.));
  }else{
    float top=390.-10.*smoothstep(599.,825.,x)+max(0.,x-1001.)*.081;
    float bottom=506.-53.*smoothstep(821.,1026.,x);
    mask=tideWindow(x,551.,1548.,29.)*tideWindow(y,top,bottom,8.);
    mask*=1.-smoothstep(424.,440.,y)*(1.-smoothstep(670.,738.,x));
    mask*=1.-smoothstep(462.,476.,y)*(1.-smoothstep(800.,829.,x));
    mask*=smoothstep(3.,7.,abs(x-1241.));
  }
  if(mask<=.001) return base;
  float dy=y-(tall?988.:378.);
  float d=clamp(dy/(tall?91.:127.),0.,1.);
  vec3 rip=tideRipples(vec2(x,dy),d,t*.75);
  float w=dot(rip,vec3(.53,.31,.16));
  float sky=(x-(tall?419.:844.))/(14.+46.*d);
  float light=exp(-sky*sky);
  float waterline=.55*sin(dy*.41+.032*x-t*.75)+.45*sin(.33*dy-.053*x+t);
  vec2 drift=vec2(.36*rip.x+.24*rip.z,.87*w+waterline);
  vec3 reflection=textureGrad(plate,(p+mask*drift*(.28+.85*d))/dims,dx,dyUV).rgb;
  float glint=pow(max(0.,w),5.)*(.065+.41*light);
  reflection*=1.+(.081+.082*light)*w;
  return mix(base,reflection+vec3(1.,.89,.62)*glint,mask);
}

vec3 movingWater(sampler2D plate,vec2 p,vec2 dims,float pacific,float seconds,vec3 base){
  // Sample the displaced texture at the original plate's footprint so the
  // foam stays in focus even at steep changes in the flow field.
  vec2 dx=dFdx(p)*.75/dims,dy=dFdy(p)*.75/dims;
  bool tall=dims.x<1000.;
  if(pacific<0.) {
    // The pool is behind the clipped hedge. Protect the coping and pin.
    if(p.y<483. || p.y>556. || p.x<684.)return base;
    float x=p.x-904.;
    // Follow both sides of the pool, including the angled far-left corner.
    float back=488.+max(-.061*x,.031*x);
    float edge=clamp(min(p.y-back,510.+.060*x-p.y)/4.,0.,1.);
    float mask=edge*smoothstep(684.,835.,p.x)*smoothstep(3.,6.,abs(p.x-1238.5));
    float a=sin(.047*x+.85*p.y+seconds*2.7+.66*sin(.17*x+seconds));
    float b=cos(.116*x+1.83*p.y-seconds*2.23+.72*a);
    vec2 shift=vec2(.36*b,1.14*a+.82*b)*mask;
    vec3 pool=textureGrad(plate,(p+shift)/dims,dx,dy).rgb;
    pool+=pool*pool*.19*a+.23*pow(max(0.,a*b),6.)*vec3(1.,.8,.41);
    return mix(base,pool,mask);
  }
  if(pacific<.5) {
    if(p.y<(tall?981.:372.)||p.y>(tall?1095.:506.)) return base;
    return tideLake(plate,p,dims,tall,seconds,base,dx,dy);
  }
  if(p.y<(tall?1028.:278.)||p.y>(tall?1248.:534.)) return base;
  // Re-register the portrait rocks to the same coastal chart. The pole,
  // foreground grasses, sun path and horizon remain in each camera's space.
  vec2 q=tall ? (p-vec2(474.,1133.))*vec2(1.25,1.213)+vec2(988.,413.) : p;
  float x=q.x,y=q.y;
  if(x<800.) return base;
  float shore=1015.-.89*(y-300.)-36.*smoothstep(414.,460.,y);
  float poleDist=abs(p.x-(tall?620.:1277.));
  float mask=smoothstep(shore,shore+24.,x)*smoothstep(4.2,8.3,poleDist);
  float horizon=tall ? 1035.-.004*p.x : 299.-.012*p.x;
  float bottom=tall ? 1242.-.09*max(p.x-552.,0.)-.38*max(p.x-717.,0.)
                    : 518.-.105*max(x-889.,0.)-.25*max(x-1380.,0.);
  mask*=tideWindow(p.y,horizon,bottom,11.);
  if(tall) {
    mask*=smoothstep(355.,414.,p.x);
    mask*=smoothstep(-.3,7.,tideOval(p,vec4(494.,1239.,58.,25.)));
  }
  if(mask<=.001) return base;

  // Distances to the hard edge of each sea stack. The same signed distances
  // stop flow at rock faces and locate the shallow shelf where waves break.
  float a=tideOval(q,vec4(986.,472.,43.,29.));
  a=min(a,tideOval(q,vec4(1028.,485.,42.,20.)));
  a=min(a,tideOval(q,vec4(968.,489.,49.,17.)));
  float b=tideOval(q,vec4(960.,410.,33.,13.));
  b=min(b,tideOval(q,vec4(1010.,407.,30.,19.)));
  b=min(b,tideOval(q,vec4(1037.,413.,28.,12.)));
  float c=tideOval(q,vec4(867.,383.,52.,31.));
  c=min(c,tideOval(q,vec4(871.,445.,28.,12.)));
  c=min(c,tideOval(q,vec4(900.,522.,46.,24.)));
  c=min(c,tideOval(q,vec4(910.,361.,34.,15.)));
  c=min(c,tideOval(q,vec4(957.,335.,79.,6.)));
  c=min(c,tideOval(q,vec4(922.,321.,54.,6.)));
  float rock=min(a,min(b,c));
  mask*=smoothstep(-.3,6.,rock);
  if(mask<=.001) return base;

  float d=clamp((y-291.)/225.,0.,1.);
  float t=seconds;
  float sunPath=(p.x-(tall?751.:1491.))/(23.+128.*d);
  float column=exp(-sunPath*sunPath);
  vec3 r=tideRipples(vec2(x,y-291.),d,t);
  float shimmer=dot(r,vec3(.41,.37,.22));
  float fleck=pow(max(0.,shimmer),5.);
  vec2 ripple=vec2(r.x*.21+r.z*.14,shimmer*.46+r.y*.21)*(.24+d);
  float surf=smoothstep(.22,.59,d)*(1.-smoothstep(1220.,1445.,x));
  vec3 sea;
  if(surf>.001){
    // Group velocity is shoreward, slowing in the shallows. Two overlapping
    // flow-map samples carry real foam forward continuously without a reset.
    float shelter=smoothstep(0.,21.,rock);
    float shallows=1.-smoothstep(960.,1282.,x);
    float impact=1.-smoothstep(1.,26.,rock);
    vec2 drift=vec2(-.86,.39+.15*sin(x*.035+t*.74));
    drift+=.18*vec2(sin(y*.09+t),cos(x*.073+t*.57));
    float clearance=min(smoothstep(0.,12.,rock),smoothstep(5.,16.,poleDist));
    vec2 flow=drift*(6.+11.*d)*(.16+.84*clearance);
    float frame=fract(t*.285+.115*sin(x*.023+y*.035));
    float next=fract(frame+.5);
    vec2 advect=q-vec2(-7.2,3.2)*t;
    float chop=tideNoise(advect*vec2(.066,.14));
    float froth=tideNoise((advect+vec2(-t*2.6,t*.87))*vec2(.38,.62));
    // Bend the front toward the shoal. A second, slower swell modulates
    // height along it, so individual sections curl over before their neighbors.
    float roll=(y-407.)*(.246-.00045*(y-407.))-.038*(x-1020.)-1.12*t;
    roll+=.83*sin(.048*x+.038*y+.32*t)+1.24*(chop-.5)+impact*1.42;
    float group=.5+.5*sin(.046*x-.063*y+.77*t+1.68*chop);
    float crest=cos(roll);
    vec2 bend=vec2(.61*crest,1.19*sin(roll)+.78*(chop-.5));
    vec2 wave=ripple+surf*bend*(.20+.80*shelter);
    vec2 delta=flow*surf*(tall?.81:1.);
    vec2 sampleA=p+mask*(wave-delta*(frame-.5));
    vec2 sampleB=p+mask*(wave-delta*(next-.5));
    vec3 first=textureGrad(plate,sampleA/dims,dx,dy).rgb;
    vec3 second=textureGrad(plate,sampleB/dims,dx,dy).rgb;
    sea=mix(second,first,.5-.5*cos(frame*6.2831853));
    // Refraction through the lip, blue-green shadow underneath and a torn,
    // bright crest. Spent foam disperses behind the breaker.
    float face=smoothstep(.1,.95,sin(roll+.62));
    float waveSize=surf*(.21+.79*group)*(.37+.63*shallows);
    sea*=1.+waveSize*(.068*crest-.175*face);
    sea+=vec3(.014,.091,.066)*waveSize*smoothstep(.12,1.,cos(roll+.72));
    float lip=smoothstep(.895,1.04,crest+.25*(froth-.53));
    float spill=smoothstep(.53,1.,chop+.44*froth)*smoothstep(.24,1.,cos(roll+.56));
    float foam=waveSize*(lip*.55+spill*.43)*smoothstep(.34,.94,group);
    // Whitewater wraps round the rocks, fans out and drains away. Each
    // pocket of water meets a given rock at a slightly different time.
    float burst=.5+.5*cos(1.31*t+.057*x-.043*y-.162*rock+.73*chop);
    float foamAtRock=impact*smoothstep(.34,.98,burst)*(.11+.55*froth+.31*chop);
    foam+=surf*foamAtRock*(.55+.45*smoothstep(.26,.67,sea.b));
    vec3 pearl=vec3(.91,.92,.87)+vec3(.069,.033,.009)*(froth-.5);
    sea=mix(sea,max(sea,pearl),min(.87,foam));

    // Wind blows a brief veil of backlit spray above the two exposed points.
    // A fast rise and longer fall keep the spray separate from surface foam.
    if(x>1048. && x<1120.) {
      bool nearRock=y>452.;
      vec2 point=nearRock ? vec2(1070.,490.) : vec2(1069.,414.);
      vec2 v=q-point;
      float surge=fract(t*(nearRock?.192:.159)+(nearRock?.35:.04));
      float rise=smoothstep(0.,.24,surge)*(1.-smoothstep(.19,.79,surge));
      float lift=rise*(8.6+2.4*sin(t*.76));
      vec2 wind=v+vec2(-9.*surge,lift*.59);
      vec2 spray=wind/vec2(5.+surge*18.,2.8+.49*lift);
      float plume=exp(-dot(spray,spray))*rise;
      float mist=tideNoise((v+vec2(-2.8*t,6.*t))*vec2(.37,.26));
      float glow=plume*(.55+mist*.40+.25*froth);
      sea=mix(sea,max(sea,vec3(1.,.956,.867)),glow);
    }
  }else{
    sea=textureGrad(plate,(p+mask*ripple)/dims,dx,dy).rgb;
  }
  sea+=sea*sea*(.06+.15*column)*shimmer;
  sea+=vec3(1.,.89,.62)*fleck*(.048+.84*column);
  return mix(base,sea,mask);
}`;
