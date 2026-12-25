// Compare each stroke with its own guide so putts of different lengths
// can be reviewed together. Never fit a response to an individual miss.
function median(values){
  if(!values.length)return 0;
  const v=[...values].sort((a,b)=>a-b),mid=v.length>>1;
  return v.length%2?v[mid]:(v[mid-1]+v[mid])/2
}

export function insights(rows){
  const shots=rows.filter(r=>r&&Number.isFinite(r.aim)&&Number.isFinite(r.ideal)&&
    Number.isFinite(r.paceRatio)&&r.paceRatio>0);
  const n=shots.length;
  const ratios=shots.map(s=>s.paceRatio),angles=shots.map(s=>s.aim-s.ideal);
  const pace=n?median(ratios):1,offset=median(angles);
  const spread=median(ratios.map(r=>Math.abs(r-pace)))/pace;
  const result=(headline,advice,scale=1)=>({headline,advice,pace,spread,offset,scale,eligible:scale!==1});
  if(n<3)return result(n===2?'One more putt':n===1?'Two more putts':'Find your pace',
    'Swing at a comfortable speed. Use the same mouse or touchscreen for each putt.');
  if(shots.every(s=>s.made))return result('Every putt dropped','Keep that rhythm and try it on another break.');
  if(new Set(shots.map(s=>s.input)).size>1)return result('Different controls',
    'Try a set with just one device so the strokes are easier to compare.');

  const trend=(values,center,threshold)=>
    values.filter(x=>Math.sign(center)*x>threshold).length>=Math.ceil(2*n/3);
  const bias=pace-1,fast=bias>0;
  const paceTrend=Math.abs(bias)>.05&&trend(ratios.map(r=>r-1),bias,.025);
  const aimTrend=Math.abs(offset)>.55&&trend(angles,offset,.4);
  const scattered=spread>.23||shots.filter(s=>Math.abs(s.paceRatio/pace-1)>.33).length>=n*.4;

  if(paceTrend&&!scattered){
    // For a looser cluster, move part of the way toward the inverse
    // median. The preview can offer this fixed gain for future strokes.
    const weight=1-Math.min(.28,Math.max(0,spread-.08)*2);
    const gain=Math.max(.65,Math.min(1.50,1+weight*(1/pace-1)));
    return result('Pace '+Math.round(Math.abs(bias)*100)+'% '+(fast?'above':'below')+' target',
      fast?'Try a lighter response so you can keep your natural swing.':
           'Try a stronger response so you can keep your natural swing.',gain)
  }
  if(scattered||spread>.105)return result('Your pace varied',
    'Use the same backswing twice. Follow the mint bar all the way through.');
  if(aimTrend)return result('Starting '+(offset>0?'right':'left')+' of the line',
    'Drag a little '+(offset>0?'higher':'lower')+' on the backswing to aim '+(offset>0?'left.':'right.'));
  if(median(angles.map(Math.abs))>.65)return result('Your starting line varied',
    'Draw straight back along the dotted line. Your aim locks as you swing forward.');
  if(Math.abs(bias)>.03&&trend(ratios.map(r=>r-1),bias,.01))return result('Close to target pace',
    fast?'Take a little longer on the forward swing.':'Swing a little quicker on the way back to the ball.');
  return result('Near the guide','Repeat the same putt and follow the mint bar through the ball.')
}
