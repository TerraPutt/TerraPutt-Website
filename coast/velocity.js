import {clamp} from './fairway.js';
import {sample} from './stroke.js';
const mint='#a6ffe0',cream='#fffae9',gold='#ffd38c';
const shown=(el,str)=>{if(el.textContent!==str)el.textContent=str};
function line(c,x,y,a,b,width,color){
  c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
}
function disk(c,x,y,size,color){
  c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fillStyle=color;c.fill()
}
export function speedOverlay(tag,$){
  const title=$('rollTitle'),number=$('rollValue');
  // The number follows the actual velocity samples. Cup capture adjusts
  // the plotted positions, so a screen-space derivative is unreliable.
  function roll(c,P,s,phase,t,turn,still){
    const preview=!s.path;
    if(preview&&turn<.7||s.hole.unsolved||!s.guides.path||s.edit||s.guest&&preview||phase==='result'||(s.review&&preview)){
      tag.hidden=true;return
    }
    const path=s.path||s.ideal,D=path.duration;
    let sec=s.elapsed;
    if(preview){
      // When addressing the ball, show the first section of the preview
      // near the club. In Read green, follow the full roll to the hole.
      const close=turn<.5;
      const origin=P(0,0,s.ground(0,0)+.0214);
      const span=close?Math.min(D,Math.max(.045,(origin[0]-s.w*.13)/(origin[2]*path.speed))):D;
      const run=still?.34*span:Math.max(0,t)%(span+.64)-.34;
      sec=s.noGhost?0:clamp(run,0,span);
    }
    if(sec>D+.06||sec<0){tag.hidden=true;return}
    const p=sample(path,sec),[x,y,m]=P(p.x,p.y,s.ground(p.x,p.y)+.02135+p.z);
    const color=preview?mint:gold,R=Math.max(4,m*.0214);
    if(!Number.isFinite(x+y)||x<3||x>s.w||y<3||y>s.h*.96){tag.hidden=true;return}
    c.save();c.lineJoin=c.lineCap='round';
    if(preview&&!s.noGhost){
      // Equal time intervals become closer together as the ball slows.
      for(let k=1;k<10;k++){
        const step=sec-k*.029;
        if(step<.018)break;
        const a=sample(path,step),v=P(a.x,a.y,s.ground(a.x,a.y)+.003);
        disk(c,v[0],v[1],Math.max(1.6,R*(.38-k*.026)),mint)
      }
      if(sec>.028&&sec<D-.02){
        c.shadowColor=mint;c.shadowBlur=14;disk(c,x,y,R+1.6,'#effff9');disk(c,x,y,R,'#22d993cb');
        disk(c,x-R*.18,y-R*.26,R*.36,'#dcfff4bf');c.shadowBlur=0
      }
    }
    const small=s.w<560||s.h<490,atFeet=turn<.4&&!s.guest;
    const width=small?97:120,height=small?42:49;
    // Keep the preview label clear of the pin, hands, club and HUD.
    const ax=atFeet?clamp(s.w*(small?.32:.40),width/2+10,s.w-width/2-10):
      clamp(x-width/2-(small?24:51),width/2+12,s.w-width/2-12);
    const ay=atFeet?(s.h<490?s.h*.335:small?Math.min(s.h*.422,Math.max(270,s.h*.36)):s.h*.36):
      clamp(y-31,s.h*.365,s.h*.72);
    const left=ax-width/2,top=ay-height/2;
    tag.hidden=false;
    shown(title,preview?'Ideal ball speed':s.guest?'Sam’s ball speed':'Ball speed');
    shown(number,p.v.toFixed(2)+' m/s');
    tag.dataset.actual=String(!preview);
    tag.style.transform='translate3d('+Math.round(left)+'px,'+Math.round(top)+'px,0)';
    const z=atFeet?[ax,top+height]:[left+width,ay];
    const v=Math.hypot(z[0]-x,z[1]-y)||1;
    const b=x+(z[0]-x)*(R+4)/v,d=y+(z[1]-y)*(R+4)/v;
    if(v>R+8){
      line(c,z[0],z[1],b,d,3,'#0a362bb0');line(c,z[0],z[1],b,d,1.4,color);
      disk(c,b,d,2.5,color)
    }
    c.restore()
  }
  return {roll}
}
