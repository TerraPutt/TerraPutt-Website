// Elevation isolines in metres, cut from the same height function as the roll.
// The overlay is independent of the physics and remains attached to the turf.
const plans=new WeakMap(),clamp=t=>Math.max(0,Math.min(1,t));
function soft(t){t=clamp(t);return t*t*(3-2*t)}
function trace(hole){
  const L=hole.length,n=90,m=104,step=.04,pts=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const x=(i-45)*step,y=L+(j-62)*step;
    pts.push({x,y,z:hole.height(x,y)});
  }
  // Stitch line segments before stroking them, avoiding joints and gaps on
  // tight curves. Spacing is 0.6 inches with an extra line near each extremum.
  const lines=[];
  for(const level of [-.036,-.022,-.007,.008,.023,.038]){
    const nodes=new Map(),next=new Map();
    function cut(a,b){
      const key=a<b?a*20000+b:b*20000+a;
      if(!nodes.has(key)){
        const A=pts[a],B=pts[b],f=(level-A.z)/(B.z-A.z);
        const x=A.x+(B.x-A.x)*f,y=A.y+(B.y-A.y)*f;
        nodes.set(key,[x,y,soft((1.79-Math.abs(x))/.58)*soft((L+1.64-y)/.55)*soft((y-L+2.45)/.78)]);
        next.set(key,[]);
      }
      return key
    }
    function triangle(i,j,k){
      const a=pts[i].z>=level,b=pts[j].z>=level,c=pts[k].z>=level;
      if(a===b&&b===c)return;
      const u=a!==b?cut(i,j):cut(j,k),v=a!==c?cut(i,k):cut(j,k);
      next.get(u).push(v);next.get(v).push(u);
    }
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const a=j*(n+1)+i,b=a+n+1;
      triangle(a,a+1,b);triangle(a+1,b,b+1)
    }
    function follow(k){
      const path=[],first=k;
      while(next.has(k)){
        path.push(nodes.get(k));
        const adj=next.get(k);next.delete(k);
        const q=adj.find(x=>next.has(x));
        if(q===undefined){
          if(adj.includes(first)&&path.length>2)path.push(nodes.get(first));
          break
        }
        k=q
      }
      if(path.length>2)lines.push({level,path});
    }
    for(const [k,a] of next)if(a.length===1)follow(k);
    for(const k of next.keys())follow(k)
  }
  return {lines,revision:hole.revision}
}
export function whirlpool(c,P,s,amount=1){
  const {hole,ground}=s;
  if(hole.id!=='whirlpool'||amount<.03)return;
  const visibility=soft((amount-.02)/.75)*soft(((P.openGrid??1)-.15)/.7);
  if(visibility<.005)return;
  let plan=plans.get(hole);
  if(!plan||plan.revision!==hole.revision){plan=trace(hole);plans.set(hole,plan)}
  const L=hole.length,groups=[[],[],[],[]];
  const datum=ground(0,L)-hole.height(0,L)*amount;
  // Use the cup as the reference for both the live view and animated reveal.
  for(const {level,path} of plan.lines){
    const mode=level<-.028?0:level<0?1:level<.03?2:3;
    const bands=groups[mode],z=datum+level*amount+.001;
    let last=-1,prev=null;
    for(const [x,y,w] of path){
      const point=P(x,y,z),alpha=Math.round(6*w);
      if(prev&&alpha>0){
        const line=bands[alpha]??=new Path2D();
        if(last!==alpha)line.moveTo(prev[0],prev[1]);
        line.lineTo(point[0],point[1])
      }
      last=alpha;prev=point
    }
  }
  const width=Math.max(.92,Math.min(1.56,P(0,L,ground(0,L))[2]*.0106));
  const ink=['#89f3ec','#aeffef','#ffe8a7','#fff6c9'];
  c.save();
  if(P.gridMask)c.clip(P.gridMask);
  c.lineCap=c.lineJoin='round';
  const a=c.globalAlpha*visibility;
  for(let i=0;i<4;i++){
    const strong=i===0||i===3;
    for(let j=1;j<=6;j++){
      const line=groups[i][j];if(!line)continue;
      const f=a*j/6;
      c.lineWidth=width*(strong?4.7:3.2);
      c.strokeStyle=i<2?'#072d2e':'#433613';c.globalAlpha=.25*f;c.stroke(line);
      c.strokeStyle=ink[i];c.lineWidth=width*(strong?1.32:.87);
      c.globalAlpha=f*(strong?.92:.79);c.stroke(line);
    }
  }
  c.restore();
}
