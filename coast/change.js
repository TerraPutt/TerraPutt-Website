import {fairway,clamp,ease} from './fairway.js';
import {drawRelief} from './relief-view.js';
import {stroke,sample} from './stroke.js';
import {golfBall,props} from './objects.js';
import {whirlpool} from './whirlpool.js';

// Preserve launch velocity and heading, including any error in the player's
// actual attempt. Only the height field changes between the two simulations.
export function comparison(hole,shot,personal,$,outcome){
  const flat={...hole,height:()=>0},path=shot.path;
  const before=stroke(flat,shot.angle,1,path.speed);
  const zero=hole.height(0,0);
  const surface={...hole,original:flat,height:(x,y)=>hole.height(x,y)-zero};
  const gold='#ffdb91',mint='#94ffdc';
  const panel=$('changeTitle').closest('.change-panel');
  const label=hole.label;
  const a=outcome(before),b=outcome(path);
  $('facts').textContent='TerraPutt   /   '+Math.round(hole.length/.3048)+' ft   /   '+(shot.speed??path.speed/1.56).toFixed(2)+' m/s';
  $('changeTitle').textContent=personal?'Your stroke. New break.':'Same stroke. New break.';
  $('slopeName').textContent=label;
  $('address').firstElementChild.textContent=personal?'Try again':'Try this putt';
  let scene,stage=-1,finished=false;
  function reset(){scene=null;stage=-1;finished=false}
  function draw(c,w,h,place,photo,t){
    if(finished)return;
    scene??=fairway(w,h,place,photo,surface,false,false,true);
    // Give both rolls the same playback speed and a shared, steady camera.
    const pace=Math.max(1.6,Math.max(before.duration,path.duration)/2.1);
    const end=.22+before.duration/pace,rise=end+.3,start=rise+1.24,done=start+path.duration/pace;
    const frame=t<end?0:t<rise?1:t<start?2:t<done?3:4;
    if(stage!==frame){
      stage=frame;
      panel.dataset.step=frame;
      $('flatScore').textContent=frame<1?'Rolling…':a;
      $('slopeScore').textContent=frame<2?'':frame===2?'Shaping…':frame===3?'Rolling…':b;
      if(frame===4)$('live').textContent='Flat, '+a+'. '+label+', '+b+'.';
    }
    const amount=ease(rise,start-.05,t),pulse=Math.sin(Math.PI*amount);
    const P=scene.frame(c,{x:0,y:0,roll:0},0,[0,0],amount);
    const ground=(x,y)=>amount*scene.ground(x,y);
    const s={w,h,hole,sun:scene.sun,time:Math.min(t,done+.72),ground};
    c.save();c.globalAlpha=.42+.58*pulse+.21*amount;
    drawRelief(c,P,{...s,ground:scene.ground},amount,pulse);
    c.restore();
    whirlpool(c,P,s,amount);
    function trail(p,elapsed,color,dash){
      const pos=sample(p,elapsed);
      c.save();c.beginPath();
      for(const pt of p.points){
        if(pt.t>=elapsed)break;
        const v=P(pt.x,pt.y,ground(pt.x,pt.y)+.003);
        c.lineTo(v[0],v[1])
      }
      const [x,y,k]=P(pos.x,pos.y,ground(pos.x,pos.y)+.003);
      c.lineTo(x,y);c.lineCap=c.lineJoin='round';
      if(dash)c.setLineDash([5,6]);
      c.strokeStyle='#0825188c';c.lineWidth=dash?4.1:5.5;c.stroke();
      c.strokeStyle=color;c.lineWidth=dash?2.25:2.9;c.stroke();
      c.setLineDash([]);
      if(elapsed>=p.duration&&!p.made){
        const r=clamp(k*.052,5,14);
        c.beginPath();c.ellipse(x,y,r,r*.46,0,0,Math.PI*2);
        c.lineWidth=1.8;c.stroke();c.fillStyle=color+'3c';c.fill()
      }
      c.restore();return pos
    }
    const early=(t-.22)*pace,late=(t-start)*pace;
    const ghost=trail(before,early,gold,true);
    if(late>=0)trail(path,late,mint,false);
    props(c,P,s);
    c.save();c.globalAlpha=1-.55*amount;
    golfBall(c,P,s,ghost,before.made?ease(end,end+.18,t):0);c.restore();
    if(t>=rise){
      c.save();c.globalAlpha=amount;
      golfBall(c,P,s,sample(path,late),path.made?ease(done,done+.18,t):0);c.restore();
    }
    const [bx,by,k]=P(0,0,ground(0,0)+.002);
    c.save();c.lineWidth=1.55;c.strokeStyle=amount>.4?mint:gold;
    c.beginPath();c.ellipse(bx,by,k*.062,k*.04,0,0,Math.PI*2);c.stroke();
    if(t>=done&&path.made){
      const [cx,cy,d]=P(0,hole.length,ground(0,hole.length));
      const bounce=ease(done,done+.68,t);
      c.strokeStyle=mint;c.lineWidth=2;
      c.beginPath();c.ellipse(cx,cy,d*.095,d*.044,0,0,Math.PI*2);c.stroke();
      c.globalAlpha=1-bounce;
      c.beginPath();c.ellipse(cx,cy,d*(.09+.18*bounce),d*(.042+.08*bounce),0,0,Math.PI*2);c.stroke();
    }
    c.restore();
    finished=t>=done+.73
  }
  return {draw,reset,replay(){finished=false;stage=-1}}
}
