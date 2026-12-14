// All coordinates are measured on the original, unscaled compositions.
// The greens, poles, window frames and ridgelines have no wind weight.
export const elements = `
float falloff(vec2 d) {
  return exp(-dot(d,d));
}
float feather(float x, float a, float b, float w) {
  return smoothstep(a,a+w,x)*(1.-smoothstep(b-w,b,x));
}

// A shared gust front travels from left to right. Smaller branch ends
// respond to shorter, faster eddies, while wood at the stem stays fixed.
float treetips(vec2 p, bool coast, bool wide) {
  float x=p.x, y=p.y;
  if(coast){
    if(wide){
      if(y>402. || x>1260.)return 0.;
      float high=feather(x,303.,1250.,125.)*(1.-smoothstep(137.,208.,y));
      float end=falloff((p-vec2(940.,111.))/vec2(279.,153.));
      float low=falloff((p-vec2(430.,325.))/vec2(97.,51.));
      float mid=falloff((p-vec2(555.,222.))/vec2(114.,55.));
      return max(low*1.11,max(mid,high*(.29+.89*end)));
    }
    if(y>821.)return 0.;
    float outboard=smoothstep(220.,780.,x);
    float tip=falloff((p-vec2(343.,738.))/vec2(127.,62.));
    return (1.-smoothstep(765.,821.,y))*max(tip,max(outboard,
      .69*smoothstep(200.,425.,x)*smoothstep(404.,584.,y)));
  }
  if(wide){
    if(x>1020. && x<1343. && y>233. && y<378.){
      return .46*feather(y,233.,375.,32.)*feather(x,1020.,1343.,32.);
    }
    if(x>832. || y>556.)return 0.;
    float screen=(1.-smoothstep(319.,430.,x))*(1.-smoothstep(409.,540.,y));
    float fir=feather(x,366.,577.,49.)*feather(y,76.,545.,66.);
    float hinge=.12+.88*smoothstep(5.,57.,abs(x-443.));
    float crown=falloff((p-vec2(445.,166.))/vec2(32.,76.));
    float far=feather(x,563.,828.,24.)*feather(y,417.,540.,20.)*.49;
    return max(far,max(max(fir*hinge,crown),screen*smoothstep(86.,298.,x)));
  }
  if(x>524. && x<716. && y>904. && y<990.)return .37*feather(y,904.,990.,16.)*feather(x,524.,716.,17.);
  if(y<147. || y>1116. || x>422.)return 0.;
  float fir=feather(x,130.,272.,37.)*feather(y,770.,1091.,50.);
  float tips=.18+.82*smoothstep(2.,35.,abs(x-184.));
  float branch=feather(x,-35.,185.,54.)*feather(y,153.,1048.,90.);
  float far=feather(x,251.,417.,16.)*feather(y,1005.,1104.,18.)*.45;
  return max(far,max(branch, max(tips*fir,falloff((p-vec2(186.,820.))/vec2(16.,63.)))));
}

float foliage(vec3 c, bool coast) {
  // Dark evergreen needles or their sunlit ochre tips. Mask both the
  // current and incoming silhouettes so light sky can appear between them.
  if(coast) {
    float needle=1.-smoothstep(.058,.166,c.b);
    float golden=smoothstep(.055,.155,c.g-c.b);
    return max(needle,golden*(1.-smoothstep(.21,.36,c.b)));
  }
  float twig=1.-smoothstep(.058,.175,max(c.b,c.g*.82));
  return max(twig,smoothstep(.016,.090,c.g-c.b));
}
vec3 rustle(sampler2D plate, vec2 p, vec2 dims, float pacific, float t, vec3 base) {
  vec2 dx=dFdx(p)*.75/dims,dy=dFdy(p)*.75/dims;
  bool coast=pacific>.5, wide=dims.x>1000.;
  float weight;
  if(pacific<0.) {
    // Leaves at the ends of the live oak's limbs and across the far hedge.
    float arch=feather(p.x,540.,1200.,110.)*(1.-smoothstep(142.,264.,p.y));
    float edge=feather(p.x,1170.,1620.,90.)*(1.-smoothstep(0.,88.,p.y));
    float trees=feather(p.x,370.,938.,86.)*feather(p.y,206.,457.,85.);
    weight=max(max(.83*arch,.68*edge),.37*trees);
  } else weight=treetips(p,coast,wide);
  if(weight<.008)return base;
  float phase=1.36*t-.0105*p.x+.003*p.y;
  float wind=.71+.21*sin(t*1.13-.0018*p.x)+.13*sin(1.89*t-.52);
  float bend=sin(phase)+.44*sin(1.72*phase+.008*p.y)+.23*cos(.73*t+.015*p.x);
  vec2 flutter=sin(vec2(3.97,4.61)*t+mat2(-.04,-.052,.05,.092)*p+sin(phase))
    +.42*sin(vec2(7.12,6.5)*t+mat2(.163,-.108,.08,.136)*p);
  vec2 deflect=coast?vec2(.61*bend,-.96*bend+.29*cos(phase)):vec2(1.04*bend,.43*cos(phase*1.21));
  vec2 shift=weight*wind*(deflect+.41*flutter);
  vec3 tip=textureGrad(plate,(p-shift)/dims,dx,dy).rgb;
  float cover=max(foliage(base,coast),foliage(tip,coast));
  // Keep rigid features outside the foliage mask at their original UV.
  float gleam=1.+.036*weight*wind*(flutter.x-.5*flutter.y)*foliage(tip,coast);
  return mix(base,tip*gleam,cover);
}

// Screen space in the glazed firebox. Each flame is rooted in the same
// bed of coals. Its older, cooler tip lags the drift at its base.
float flameJet(vec2 q, float t, float seed, float length0, float width) {
  float h=max(q.y,0.);
  float age=t-h*.027;
  float a=age*6.02+seed, b=age*10.51-1.75*seed;
  float height=length0*(.82+.24*sin(a)+.17*sin(b)+.12*sin(age*18.6+.72*seed));
  float r=h/max(1.,height);
  float drift=(.28+.125*h)*sin(3.6*age+seed*.41)+.078*h*sin(a+.42*h);
  float x=q.x-drift+.41*sin(b+.83*h)+.16*sin(q.x*2.4+h*1.3-10.2*t);
  float radius=width*max(.22,1.-.83*r)*(.95+.13*cos(a+.9*h));
  float body=exp(-x*x/(radius*radius))*(1.-smoothstep(.51,1.14,r));
  float tip=exp(-1.8*x*x)*falloff(vec2((r-1.06)*6.,0.))*.34*max(0.,sin(b));
  return body*(.91+.13*sin(b)) + tip;
}
vec3 firelight(vec3 base, vec2 p, float wide, float t) {
  vec2 center=mix(vec2(818.7,960.6),vec2(1519.6,317.15),wide);
  vec2 q=(p-center)/mix(vec2(.605,.616),vec2(1.),wide);
  if(q.x< -95. || q.x>82. || q.y< -48. || q.y>147.)return base;
  float overlap=smoothstep(2.57,3.24,abs(q.x))*
                smoothstep(1.6,2.5,abs(q.x+54.))*
                smoothstep(3.4,4.3,abs(q.x-62.));
  float pulse=.47*sin(6.02*t+.85)+.26*sin(t*11.57)+.18*sin(17.63*t+.53)
             +.34*sin(2.22*t+.65*sin(t*4.17));
  // Soft inverse-square spill on the hearth, the nearby seats and floor.
  vec3 warm=vec3(1.,.47,.13);
  if(q.y>70.) {
    // A thin, broken reflection, confined to the existing amber streaks.
    float lane=falloff((q-vec2(-11.,130.))/vec2(4.,8.))
              +.72*falloff((q-vec2(10.,134.))/vec2(7.,6.));
    float amber=smoothstep(.09,.41,base.r-base.b);
    return base+warm*amber*lane*.17*pulse;
  }
  float bounce=falloff((q+vec2(-2.,12.))/vec2(47.,29.));
  float floorGlow=falloff((q-vec2(11.,39.))/vec2(15.,2.6));
  vec3 c=base+warm*overlap*pulse*(.186*bounce*base.r+.056*floorGlow)
               *feather(q.x,-95.,82.,17.)*feather(q.y,-48.,70.,12.);
  float firebox=feather(q.x,-17.8,24.,3.)*feather(q.y,-21.8,1.75,2.)*overlap;
  float sparks=feather(q.x,-18.,22.,4.)*feather(q.y,-2.45,.35,1.15)*overlap;
  if(firebox+sparks<.0001)return c;
  q.y=-q.y;
  vec2 eddy=q;
  float lift=q.y-26.*t;
  q.x+=sin(lift*.68+sin(q.x*.93)+q.x*.26)*.26+.75*sin(lift*.24+q.x*.59);
  q.y+=.52*cos(.82*q.x+.55*lift)+.19*sin(q.x*1.5-.84*lift);
  float heat=flameJet(q-vec2(-9.8,.2),t,1.1,16.,2.54)
            +flameJet(q-vec2(-5.5,.4),t,3.63,10.2,1.89)
            +flameJet(q-vec2(6.1,0.),t,.62,17.3,2.86)
            +flameJet(q-vec2(10.6,.52),t,4.28,10.6,1.92)
            +flameJet(q-vec2(14.8,-.4),t,2.29,13.,2.5)
            +flameJet(q-vec2(18.9,-.2),t,6.01,6.7,1.54);
  q=eddy;
  float core=heat+.22*falloff((q-vec2(3.,1.))/vec2(21.,2.65));
  vec3 flame=vec3(.93*smoothstep(.015,.66,core),
                  .91*smoothstep(.07,.91,core),
                  .85*smoothstep(.46,1.16,core));
  // Suppress the static flame in the photograph, keeping the textured
  // back wall above, the logs below and the architecture in front.
  vec3 embers=base*vec3(.99,.69,.42)*(.87+.11*pulse);
  float plume=falloff((q-vec2(2.,.9))/vec2(21.,13.));
  vec3 back=vec3(.152,.069,.017)+plume*vec3(.516,.163,.019)*(.94+.098*pulse);
  back=mix(back,embers,.18);
  vec3 outFire=back+flame+warm*sqrt(max(0.,heat))*.23;
  float charred=1.-smoothstep(.07,.52,base.r);
  float mask=firebox*(1.-charred*(1.-smoothstep(-.8,2.5,q.y)));
  c=mix(c,outFire,mask);
  c+=sparks*warm*(.062*pulse+.055*sin(q.x*2.56+t*4.1))*base.r;
  return c;
}

// Fine, fixed texture attached to the turf. Fade the highest frequencies
// before reaching the pixel grid, so the blades don't sparkle during zoom.
float fiberHash(vec2 v){
  vec3 p=fract(v.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
float turfFiber(vec2 p, vec2 pixelSize){
  vec2 cell=p*vec2(1.82,2.53);
  vec2 f=fract(cell), k=floor(cell);
  f=f*f*(3.-2.*f);
  float noise=mix(mix(fiberHash(k),fiberHash(k+vec2(1.,0.)),f.x),
                  mix(fiberHash(k+vec2(0.,1.)),fiberHash(k+vec2(1.)),f.x),f.y)-.5;
  return noise*(1.-smoothstep(.37,.83,max(pixelSize.x,pixelSize.y)));
}
`;
