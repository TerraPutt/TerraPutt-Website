import {contours} from './contours.js';

// Each row places a playable line through its namesake surface. The ball
// starts one forward vector behind the cup. A skewed cross-vector lets a
// putt approach a terrace or bank on a diagonal. Aim is in degrees to
// one decimal place, tested against the roll physics of both play modes.
//             metres, aim°, cup,        forward,    across,      elevation window
const lines={
  plateau:    [3.40,  2.2,[   0, 3.3 ],[   0, 6  ],[1.8,  .67],[-.14, .14]],
  bowl:       [3.75,  8.7,[   1, 3.2 ],[  .2, 6.4],[1.1,    0],[-.22,   0]],
  backstop:   [3.10,    0,[   0, 2.67],[   0, 6  ],[1.8,    0],[   0, .34]],
  pinehurst:  [3.66, -7.0,[ 1.7, 3.25],[  .9, 6.3],[1.45,  .2],[   0, .22]],
  goldenbell: [3.80, -2.3,[ .48, 1.8 ],[ 1.6, 6.3],[1.8, -.92],[-.22, .13]],
  flat:       [2.55,    0,[   0, 0   ],[   0, 6  ],[1,      0],[-.10, .10]],
  uphill:     [3.05,    0,[   0, 3.25],[   0, 6.5],[1,      0],[-.12, .12]],
  downhill:   [3.20,    0,[   0, 3.25],[   0, 6.5],[1,      0],[-.12, .12]],
  sidehill:   [3.45, -5.6,[   0, 3.25],[   0, 6.5],[1.6,    0],[-.20, .20]],
  whirlpool:  [3.81, -4.1,[-.13, 3.3 ],[  .6, 7.5],[1.86,  .3],[-.27,   0]],
  crater:     [3.56,  3.6,[ .24, 3.34],[   0, 6.6],[1.49,   0],[-.09, .26]],
  serpentine: [4.08, -3.0,[ -.5, 2.4 ],[ 1.1, 7.4],[1.3,    1],[-.18, .10]],
  terraces:   [3.98,  5.9,[   0, 3.2 ],[   0, 6.4],[1.6,-1.16],[-.26, .26]]
};

export function catalog(){
  return contours.map(({id,name,group,description,height:surface})=>{
    const [length,ideal,[cx,cy],[fx,fy],[ax,ay],[low,high]]=lines[id];
    const category=id==='serpentine'?'double':ideal>0?'left':ideal<0?'right':'straight';
    function height(x,y){
      const t=y/length-1;
      const z=surface((cx+ax*x+fx*t)/3.5,(cy+ay*x+fy*t)/5.5);
      // A soft limit prevents sharp clipping at the four-inch travel limit.
      return .05079*Math.tanh(1.23*(2*z-high-low)/(high-low));
    }
    return {id,label:name,group,description,height,length,ideal,category,targetPace:1};
  });
}
