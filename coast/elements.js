// All coordinates are measured on the original, unscaled compositions.
// The greens, poles, window frames and ridgelines have no wind weight.
export const elements = `
float falloff(vec2 d) {
  return exp(-dot(d,d));
}
float feather(float x, float a, float b, float w) {
  return smoothstep(a,a+w,x)*(1.-smoothstep(b-w,b,x));
}

// The three 2048 x 1152 photographs share their coordinates across display
// sizes. Keep movement on the hanging tips, away from trunks and buildings.
float treetips(vec2 p, float site) {
  float x=p.x, y=p.y;
  if(site>.5){
    // Overhanging Monterey cypress, including two branches below the crown.
    if(y>420. || x<352. || x>1440.)return 0.;
    float canopy=feather(x,352.,1440.,91.)*(1.-smoothstep(152.,244.,y));
    float end=falloff((p-vec2(1174.,222.))/vec2(219.,108.));
    float low=falloff((p-vec2(882.,351.))/vec2(115.,52.));
    float mid=falloff((p-vec2(559.,182.))/vec2(105.,85.));
    return max(max(.64*mid,low),max(end,canopy*(.24+.61*smoothstep(606.,1110.,x))));
  }
  if(site<-.5){
    // Houston live oak. Keep a wide margin above the sloping roof and chimney.
    float roof=420.-max(x-1070.,0.)*.18-125.*smoothstep(1810.,1950.,x);
    if(y>roof && x>917.)return 0.;
    if(y>600.)return 0.;
    float high=feather(x,290.,1350.,152.)*(1.-smoothstep(135.,301.,y));
    float arch=falloff((p-vec2(1012.,328.))/vec2(234.,99.));
    float right=smoothstep(1420.,1750.,x)*(1.-smoothstep(87.,342.,y));
    float top=max(.75*high,max(.86*arch,right))*(1.-smoothstep(roof-57.,roof,y));
    float far=feather(x,284.,892.,95.)*feather(y,327.,583.,64.);
    return max(top,.42*far);
  }
  // Alpine spruce branches. Protect both main trunks, the ridge behind
  // the left trees and the roofline behind the small waterside spruce.
  if(x>1184. && x<1277. && y>441. && y<638.) {
    return .37*feather(x,1184.,1277.,32.)*feather(y,441.,638.,40.);
  }
  if(x>626. || y>828.)return 0.;
  float crown=(1.-smoothstep(523.,626.,x))*(1.-smoothstep(280.,684.,y));
  float lower=feather(x,260.,587.,61.)*feather(y,384.,828.,94.);
  float limb=smoothstep(18.,93.,abs(x-449.))*smoothstep(40.,110.,abs(x-171.));
  return limb*max(.66*lower,.9*crown);
}

float foliage(vec3 c, float site) {
  // Discriminate needles and leaves from sky, haze and distant land.
  float green=smoothstep(.024,.098,c.g-c.b);
  float twig=1.-smoothstep(.125,.25,max(c.b,c.g*.75));
  float shade=1.-smoothstep(.19,site<-.5?.42:.31,c.b);
  return max(twig,green*shade);
}
vec3 rustle(sampler2D plate, vec2 p, vec2 dims, float pacific, float t, vec3 base) {
  vec2 dx=dFdx(p)*.75/dims,dy=dFdy(p)*.75/dims;
  bool coast=pacific>.5;
  float weight=treetips(p,pacific);
  if(weight<.008)return base;
  float phase=1.36*t-.0105*p.x+.003*p.y;
  float wind=.71+.21*sin(t*1.13-.0018*p.x)+.13*sin(1.89*t-.52);
  float bend=sin(phase)+.44*sin(1.72*phase+.008*p.y)+.23*cos(.73*t+.015*p.x);
  vec2 flutter=sin(vec2(3.97,4.61)*t+mat2(-.04,-.052,.05,.092)*p+sin(phase))
    +.42*sin(vec2(7.12,6.5)*t+mat2(.163,-.108,.08,.136)*p);
  vec2 deflect=coast?vec2(.61*bend,-.96*bend+.29*cos(phase)):vec2(1.04*bend,.43*cos(phase*1.21));
  vec2 shift=weight*wind*(deflect+.41*flutter);
  vec3 tip=textureGrad(plate,(p-shift)/dims,dx,dy).rgb;
  float cover=max(foliage(base,pacific),foliage(tip,pacific));
  // Keep rigid features outside the foliage mask at their original UV.
  float gleam=1.+.036*weight*wind*(flutter.x-.5*flutter.y)*foliage(tip,pacific);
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
  // Center on the logs in the downstairs fireplace. The left and right
  // mullions are outside this crop. Only the glazed opening receives light.
  vec2 q=vec2(p.x-1734.,664.-p.y);
  if(abs(q.x)>20. || q.y< -6. || q.y>25.)return base;
  float aperture=feather(q.x,-19.5,19.5,3.)*feather(q.y,-5.,24.,2.);
  float pulse=.47*sin(6.02*t+.85)+.26*sin(t*11.57)+.18*sin(17.63*t+.53)
             +.34*sin(2.22*t+.65*sin(t*4.17));
  vec3 warm=vec3(1.,.47,.13);
  vec2 eddy=q;
  float lift=q.y-26.*t;
  eddy.x+=sin(lift*.68+sin(q.x*.93)+q.x*.26)*.26+.75*sin(lift*.24+q.x*.59);
  eddy.y+=.52*cos(.82*q.x+.55*lift)+.19*sin(q.x*1.5-.84*lift);
  float heat=flameJet(eddy-vec2(-10.,0.),t,1.1,6.6,1.8)
            +flameJet(eddy-vec2(-5.,.4),t,3.63,13.2,2.2)
            +flameJet(eddy,t,.62,18.7,3.1)
            +flameJet(eddy-vec2(3.9,.3),t,4.28,13.6,1.9)
            +flameJet(eddy-vec2(8.2,0.),t,2.29,7.7,1.75);
  float core=heat+.22*falloff((q-vec2(0.,1.))/vec2(13.,2.65));
  vec3 flame=vec3(.81*smoothstep(.015,.66,core),
                  .74*smoothstep(.07,.91,core),
                  .44*smoothstep(.46,1.16,core));
  // Preserve the photographed coals and unlit back wall. Replace bright
  // static flame between the logs and the lintel so it never doubles.
  float plume=falloff((q-vec2(0.,4.))/vec2(13.,15.));
  vec3 back=vec3(.143,.065,.023)+plume*vec3(.415,.135,.018)*(.96+.13*pulse);
  vec3 outFire=back+flame+warm*sqrt(max(0.,heat))*.18;
  float mask=smoothstep(-.1,2.7,q.y)*max(smoothstep(.36,.71,base.r),
             max(smoothstep(0.,.12,heat),smoothstep(.035,.68,plume)));
  vec3 bed=base+warm*pulse*.17*plume*base.r;
  return mix(base,mix(bed,outFire,mask),aperture);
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
