import {drawPalm} from './palm.js';
import {clamp} from './fairway.js';

// Hit-test the same camera and curved surface that are being rendered.
// One press, including all the changes while dragging, is one undo step.
export function makeBrush(model,canvas,$,refresh,still){
  const {hole}=model;
  const startPoint=()=>({x:-.26,y:hole.length*.44});
  let target=startPoint(),P,choice=1,held,turn=0,sign=0,until=0,last=0,next=0,lastPos,hover;
  let touch=matchMedia('(pointer:coarse)').matches;
  let aim,bounds;
  const panel=$('raise').closest('.shaper'),tabs=canvas.closest('#lens')?.querySelector('.vr-tabs');
  function labels(now=performance.now()){
    const command=held||now<until?sign:0;
    const op=command||choice;
    $('raise').setAttribute('aria-pressed',op>0);
    $('lower').setAttribute('aria-pressed',op<0);
    const title=hole.unsolved?'Soften this slope':command>0?'Raising the green':command<0?'Lowering the green':
      model.changed()?'Test your new break':'Point at the green';
    const hint=hole.unsolved?'Undo or reshape to find a line to the cup.':touch?
      'Choose a gesture, then tap or drag on the green.':choice<0?'Click to lower the turf. Select Raise to lift it.':'Left-click to raise · Right-click to lower';
    if($('brushstate').textContent!==title)$('brushstate').textContent=title;
    if($('brushhelp').textContent!==hint)$('brushhelp').textContent=hint;
  }
  function controls(){
    $('undo').disabled=!model.canUndo();$('resetShape').disabled=!model.changed();
    $('playShape').disabled=hole.unsolved;
    labels()
  }
  function commit(){
    model.solve();refresh();controls();
  }
  function apply(size){
    if(!target)return;
    model.dab(target.x,target.y,sign*size);
    lastPos=target;commit();
  }
  function stop(e){
    if(!held||e&&e.pointerId!==held.id)return;
    const id=held.id;held=null;
    until=performance.now()+430;
    if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
  }
  function select(v){
    stop();choice=v;until=0;controls();canvas.focus({preventScroll:true});
  }
  function point(e){
    if(!P||held&&held.id!==e.pointerId)return;
    if(touch!==(e.pointerType==='touch')){touch=e.pointerType==='touch';labels()}
    target=bounds&&e.clientY>bounds.bottom-4?null:P.pick(e.clientX,e.clientY);
    if(target)hover=target;
    canvas.style.cursor=target?'crosshair':'default';
  }
  function begin(e){
    if(held||!P)return;
    point(e);if(!target)return;
    sign=e.button===2||e.shiftKey?-1:choice;
    held={id:e.pointerId,sweep:performance.now()+45};canvas.setPointerCapture(e.pointerId);
    model.checkpoint();next=performance.now()+340;apply(.0127);
  }
  function action(what){
    stop();until=0;
    if(what==='raise'||what==='lower')return select(what==='raise'?1:-1);
    if(what==='undo'?model.undo():model.reset())commit();
    canvas.focus({preventScroll:true});
  }
  function key(e){
    if(held||!P)return;
    let a=target||hover||startPoint();
    if(e.key.startsWith('Arrow')){
      const dx=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
      const dy=e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0;
      const [xmin,xmax,ymin,ymax]=P.gridBounds||[-2.4,2.4,-.4,hole.length+.9];
      const b={x:clamp(a.x+.13*dx,xmin,xmax),y:clamp(a.y+.13*dy,ymin,ymax)};
      const [x,y]=P(b.x,b.y,hole.height(b.x,b.y)-hole.original.height(0,0));
      if(x>12&&x<canvas.clientWidth-12&&(!bounds||y<bounds.bottom-4)&&P.pick(x,y))target=hover=b;
    }else if(['+','=','-','_'].includes(e.key)){
      target=a;sign=e.key==='-'||e.key==='_'?-1:1;until=performance.now()+550;
      model.checkpoint();apply(.0127);
    }else return;
    e.preventDefault()
  }
  // The reticle stays on the picked point. Only the hand follows with
  // inertia, so the user can still see exactly which patch is changing.
  function reach(c,s,u,v,tint,dt){
    const {w,h,time,sun}=s;
    const size=Math.min(w*.257,h*.175,158);
    if(!aim)aim={x:u,y:v};
    const ease=still.matches?1:1-Math.exp(-dt/(held?34:46));
    aim.x+=(u-aim.x)*ease;aim.y+=(v-aim.y)*ease;
    const raise=Math.max(0,turn),lower=Math.max(0,-turn),open=raise+lower;
    // Roll changes the projection of the leading finger relative to the
    // wrist. Account for that before aiming the hand at the selected point.
    const tx=.35-.15*open,ty=.88+.10*raise+.02*lower;
    const gap=(touch?19:7)+size*(.095+.22*raise+.075*lower);
    const lift=size*(.26*raise-.09*lower);
    const length=size*Math.hypot(tx,ty);
    // Sweep in from the side when there isn't room for a wrist below
    // the target. A small dead band prevents flipping on a stationary tap.
    const room=bounds.bottom-aim.y+lift;
    const home=Math.min(w*.71,w-size*1.78-(touch?19:7));
    const offset=home-aim.x;
    if(!aim.side||Math.abs(offset)>size*.12)aim.side=offset<0?-1:1;
    const natural=Math.atan2(offset,Math.max(size,room)*1.22);
    const minimum=Math.acos(clamp((room-size*.22)/(gap+length+size*.36),0,1));
    const targetAngle=Math.abs(natural)>minimum?natural:minimum*aim.side;
    if(aim.angle==null)aim.angle=targetAngle;
    aim.angle+=(targetAngle-aim.angle)*ease;
    const angle=aim.angle,dx=Math.sin(angle),dy=Math.cos(angle);
    const fx=aim.x+gap*dx,fy=Math.min(aim.y+gap*dy-lift,bounds.bottom-size*(.21+.25*open));
    c.save();
    const beam=c.createLinearGradient(fx,fy,u,v);
    beam.addColorStop(0,'#edfff6bb');beam.addColorStop(1,tint);
    c.beginPath();c.moveTo(fx,fy);c.lineTo(u,v);
    c.strokeStyle='#14322680';c.lineWidth=3;c.stroke();
    c.strokeStyle=beam;c.lineWidth=1.5;c.stroke();
    c.translate(fx+length*dx,fy+length*dy);
    c.rotate(Math.atan2(tx,ty)-angle);
    drawPalm(c,{x:0,y:0,size,turn,time,sun,opacity:.98});
    c.restore();
  }
  function draw(c,projection,s){
    P=projection;
    const now=performance.now(),dt=clamp(now-last,0,100);last=now;
    if(held&&target){
      const sweep=lastPos&&Math.hypot(lastPos.x-target.x,lastPos.y-target.y)>.13;
      if(now>=next||sweep&&now>=held.sweep){
        held.sweep=now+45;next=now+85;apply(.0048);
      }
    }
    const dir=held||now<until?sign:0;
    if(!dir&&sign){sign=0;labels(now)}
    turn+=((target?dir:0)-turn)*(still.matches?1:1-Math.exp(-dt/65));
    const {w,h,time,ground}=s;
    if(!bounds||w!==bounds.w||h!==bounds.h){
      bounds={w,h,top:(tabs?.getBoundingClientRect().bottom||h*.18)+8,
        bottom:(panel?.getBoundingClientRect().top||h*.82)-9};
      aim=null;
    }
    if(target){
      const {x,y}=target,z=ground(x,y),[u,v,k]=P(x,y,z);
      const tint=dir<0?'#ffcf89':'#a5ffdf';
      c.save();c.lineCap='round';
      const fade=color=>{
        const g=c.createLinearGradient(0,bounds.bottom-Math.min(66,h*.09),0,bounds.bottom);
        g.addColorStop(0,color);g.addColorStop(1,color+'00');
        return g;
      };
      const line=fade(tint),outline=fade('#102418');
      const circle=(r,width,opacity,fill)=>{
        c.beginPath();
        for(let i=0;i<=72;i++){
          const a=i*Math.PI/36,x1=x+r*Math.cos(a),y1=y+r*Math.sin(a);
          const [px,py]=P(x1,y1,ground(x1,y1)+.001);
          c.lineTo(px,py)
        }
        c.closePath();
        if(fill){c.fillStyle=line;c.globalAlpha=fill;c.fill()}
        c.globalAlpha=opacity*.62;c.lineWidth=width+1.9;c.strokeStyle=outline;c.stroke();
        c.globalAlpha=opacity;c.lineWidth=width;c.strokeStyle=line;c.stroke()
      };
      c.beginPath();c.rect(0,bounds.top,w,bounds.bottom-bounds.top);c.clip();
      c.save();
      if(P.gridMask)c.clip(P.gridMask);
      circle(.58,1.85,.93,dir?.18:.075);
      circle(.61,1,.58);
      if(dir)circle(.06+.49*((time*1.45)%1),1.55,.84);
      circle(.10,1.6,1);
      c.restore();
      c.globalAlpha=1;
      reach(c,s,u,v,tint,dt);
      c.fillStyle='#fffef4';c.beginPath();c.arc(u,v,3.4,0,Math.PI*2);c.fill();
      const diff=(hole.height(x,y)-hole.original.height(x,y))/.0254;
      const value=(diff<-.005?'−':diff>.005?'+':'')+Math.abs(diff).toFixed(2)+' in';
      const tx=clamp(u,54,w-54),ty=clamp(v-clamp(.33*k,43,86),bounds.top+17,bounds.bottom-17);
      c.strokeStyle=tint;c.lineWidth=1.4;c.beginPath();c.moveTo(u,v-6);c.lineTo(tx,ty+14);c.stroke();
      c.beginPath();c.roundRect(tx-44,ty-15,88,30,15);c.fillStyle='#0c221eee';c.fill();
      c.strokeStyle=tint+'99';c.lineWidth=1;c.stroke();
      c.font='500 13px system-ui';c.fillStyle=tint;c.textAlign='center';c.textBaseline='middle';
      c.fillText((dir>0?'↑ ':dir<0?'↓ ':'')+value,tx,ty+.5);c.restore()
    }
  }
  function leave(){stop();turn=until=sign=0;canvas.style.cursor='';P=aim=bounds=null}
  function show(){leave();target=hover||startPoint();controls()}
  return {point,begin,action,key,stop,show,leave,draw};
}
