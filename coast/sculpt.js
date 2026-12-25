import { createRelief } from './relief.js';
import { limitRange } from './height.js';
import { contours } from './contours.js';

// Short coaching cues sit beside the editor. The landscape view retains
// the full description from contours.js for an unmodified preset.
const tips = {
  plateau:'Carry the ridge and let the ball settle on the upper shelf.',
  bowl:'Use the slope to feed the ball into the center.',
  backstop:'Play past the cup and let the bank bring the ball back.',
  pinehurst:'Aim along the crest to keep the ball from drifting off.',
  goldenbell:'Give the ball enough speed to clear the false front.',
  flat:'Use a straight putt to dial in your aim and pace.',
  uphill:'Add a little pace to reach the cup.',
  downhill:'Use a lighter touch and let gravity do the work.',
  sidehill:'Aim higher on the slope for a slower putt.',
  whirlpool:'Match your pace to the curve around the cup.',
  crater:'Just clear the rim and let the ball fall toward the hole.',
  serpentine:'Let the first bank guide the ball into the second turn.',
  terraces:'Ease up so the ball can roll down both steps.'
};

// Metres. The perimeter, flag and ball match the rotatable scale model.
const W=105, H=165, N=W*H, step=.08, halfX=52, halfY=82;
const limit=.1015999;
const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const radius=a=>1+.085*Math.sin(2*a+.9)+.055*Math.sin(3*a+2.1)+.035*Math.sin(5*a+4.2);
const mapPoint=(a)=>[3.5*radius(a)*Math.cos(a),5.5*radius(a)*Math.sin(a)];

function sample(values,x,y) {
  const u=clamp(x*3.5/step+halfX,0,W-1.001), v=clamp(y*5.5/step+halfY,0,H-1.001);
  const col=Math.floor(u), row=Math.floor(v), i=row*W+col, t=u-col, s=v-row;
  return ((1-t)*values[i]+t*values[i+1])*(1-s)+((1-t)*values[i+W]+t*values[i+W+1])*s;
}

function createField() {
  const mask=new Float32Array(N), values=new Float32Array(N);
  for(let i=0;i<N;i++) {
    const x=(i%W-halfX)*step, y=(Math.floor(i/W)-halfY)*step;
    const t=clamp((radius(Math.atan2(y/5.5,x/3.5))-Math.hypot(x/3.5,y/5.5))/.16);
    mask[i]=t*t*(3-2*t);
    // Start with two contrasting slopes so a first-time visitor can read the map.
    values[i]=mask[i]*(.044*Math.exp(-((x+1.04-.24*y)**2/1.86+(y-.67)**2/3.9))
      -.036*Math.exp(-((x-1.3+.1*y)**2/1.8+(y+1.33)**2/3.1)));
  }
  return {mask,values};
}

function surface(values) {
  return Object.freeze({
    id:'custom', name:'Your contour', group:'Custom',
    description:'A green shaped by hand. Return to the map to refine your design.',
    height:(x,y)=>sample(values,x,y)
  });
}

// Keep zero (the fixed edge) in range, even for a wholly raised or lowered green.
function span(values) {
  let min=0,max=0;
  for(let i=0;i<values.length;i++){const h=values[i];if(h<min)min=h;if(h>max)max=h;}
  return max-min;
}

// A soft brush blends toward a local average rather than cutting a hole in a plateau.
// Prepare this once per stroke so backtracking can't overwork the same patch.
function smoothed(source) {
  let input=source;
  for(const stride of [1,W]) {
    const out=new Float32Array(N);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++) {
      const at=y*W+x, offset=stride===1?x:y, size=stride===1?W:H;
      let total=0;
      for(let k=-10;k<=10;k++) {
        if(offset+k>=0&&offset+k<size)total+=input[at+stride*k]*(11-Math.abs(k));
      }
      out[at]=total/121;
    }
    input=out;
  }
  return input;
}

function makePlan(canvas) {
  const ctx=canvas.getContext('2d');
  const texture=document.createElement('canvas');
  texture.width=W; texture.height=H;
  const paint=texture.getContext('2d'), pixels=paint.createImageData(W,H);
  const outline=new Path2D();
  const points=Array.from({length:192},(_,i)=>mapPoint(i*Math.PI/96));
  for(const [x,y] of points) outline.lineTo(x,y);
  outline.closePath();
  let scale=1,matrix=new DOMMatrix(),inverse=matrix;

  function resize(w,h) {
    const dpr=Math.min(3,Math.max(2,devicePixelRatio));
    canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    const yaw=w>h?1.32:0, c=Math.cos(yaw),s=Math.sin(yaw);
    const xs=points.map(([x,y])=>x*c+y*s), ys=points.map(([x,y])=>x*s-y*c);
    const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...ys), bottom=Math.max(...ys);
    scale=.938*Math.min(canvas.width/(right-left),canvas.height/(bottom-top));
    matrix=new DOMMatrix([c*scale,s*scale,s*scale,-c*scale,
      (canvas.width-scale*(left+right))/2,(canvas.height-scale*(top+bottom))/2]);
    inverse=matrix.inverse();
  }
  function position(event) {
    const rect=canvas.getBoundingClientRect();
    return inverse.transformPoint({x:(event.clientX-rect.left)*canvas.width/rect.width,
                                  y:(event.clientY-rect.top)*canvas.height/rect.height});
  }

  function shade(z) {
    const p=pixels.data;
    for(let i=0;i<N;i++) {
      const l=((z[i-1]||0)-(z[i+1]||0))*6+((z[i+W]||0)-(z[i-W]||0))*5;
      const elevation=clamp(.47+z[i]*8+l), k=4*i;
      p[k]=12+134*elevation**2; p[k+1]=44+128*elevation;
      p[k+2]=38+51*elevation; p[k+3]=255;
    }
    paint.putImageData(pixels,0,0);
  }
  // Half-centimetre contours, interpolated through the cells of the same
  // field that feeds the landscape. Offset by half a step to leave flat areas clear.
  function lines(z) {
    const dz=.005;
    ctx.beginPath();
    for(let v=0;v<H-1;v++)for(let u=0;u<W-1;u++) {
      const i=v*W+u;
      const a=z[i], b=z[i+1], c=z[i+W+1], d=z[i+W];
      const low=Math.min(a,b,c,d), high=Math.max(a,b,c,d);
      if(low===high) continue;
      for(let h=(Math.floor(low/dz+.5)+.5)*dz;h<=high;h+=dz) {
        let count=0;
        const point=(x,y)=>{
          const px=(u-halfX+x)*step, py=(v-halfY+y)*step;
          if(count++%2)ctx.lineTo(px,py);else ctx.moveTo(px,py);
        };
        if((a<h)!==(b<h)) point((h-a)/(b-a),0);
        if((b<h)!==(c<h)) point(1,(h-b)/(c-b));
        if((c<h)!==(d<h)) point((h-d)/(c-d),1);
        if((d<h)!==(a<h)) point(0,(h-a)/(d-a));
      }
    }
    ctx.strokeStyle='rgba(247,244,208,.71)';
    ctx.lineWidth=.028;
    ctx.stroke();
  }
  function render(z,cursor,brush,dirty) {
    if(!scale)return;
    if(dirty)shade(z);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();
    ctx.setTransform(matrix);
    ctx.clip(outline);
    ctx.drawImage(texture,-W*step/2,-H*step/2,W*step,H*step);
    ctx.strokeStyle='#173929'; ctx.lineWidth=.18; ctx.stroke(outline);
    ctx.beginPath();
    for(let i=-12;i<=12;i++) {
      const v=i*.55;
      ctx.moveTo(-5,v);ctx.lineTo(5,v);ctx.moveTo(v,-7);ctx.lineTo(v,7);
    }
    ctx.strokeStyle='rgba(255,255,230,.15)';ctx.lineWidth=.016;ctx.stroke();
    lines(z);
    ctx.restore();
    const pin=matrix.transformPoint({x:0,y:3.3}),ball=matrix.transformPoint({x:0,y:-3.74});
    ctx.save();
    ctx.translate(pin.x,pin.y);ctx.scale(scale,scale);
    ctx.fillStyle='#12271b';ctx.beginPath();ctx.ellipse(0,0,.19,.10,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#fff5d5';ctx.lineWidth=.042;ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-.91);ctx.stroke();
    ctx.fillStyle='#fae8b0';
    ctx.beginPath();ctx.moveTo(.02,-.91);ctx.lineTo(.65,-.70);ctx.lineTo(.02,-.51);ctx.fill();
    ctx.restore();
    ctx.save();ctx.setTransform(matrix);
    ctx.fillStyle='rgba(7,21,12,.5)';ctx.beginPath();ctx.arc(.035,-3.80,.16,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-3.74,.145,0,Math.PI*2);ctx.fill();
    ctx.restore();
    if(cursor) {
      const p=matrix.transformPoint(cursor);
      ctx.save();
      ctx.translate(p.x,p.y);ctx.scale(scale,scale);
      ctx.fillStyle='#f6f3dc40';ctx.strokeStyle='#fffde8';ctx.lineWidth=.055;
      ctx.shadowColor='#18261c';ctx.shadowBlur=3;
      ctx.beginPath();ctx.arc(0,0,.62,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-.2,0);ctx.lineTo(.2,0);
      if(brush==='raise'){ctx.moveTo(0,-.2);ctx.lineTo(0,.2);}
      if(brush==='soften'){ctx.moveTo(-.2,-.11);ctx.lineTo(.2,-.11);ctx.moveTo(-.2,.11);ctx.lineTo(.2,.11);}
      ctx.stroke();ctx.restore();
    }
  }
  return {resize,position,render};
}

export function initSculpt(showInScene) {
  const section=document.getElementById('sculpt');
  if(!section)return;
  const find=selector=>section.querySelector(selector);
  const map=find('#sculpt-map'), model=find('#sculpt-model'), feedback=find('#sculpt-feedback');
  const undo=find('[data-edit=undo]'), reset=find('[data-edit=reset]');
  const tools=section.querySelectorAll('[data-brush]');
  const go=find('.sculpt-view');
  const heightNow=find('#height-now');
  const picker=find('[data-browse="sculpt"]'), stepper=find('.preset-steps');
  const note=find('#preset-note'), instructions=find('#sculpt-instructions');
  let preset=null;
  function identify(shape) {
    preset=shape;
    instructions.hidden=!!shape;
    stepper.hidden=note.hidden=!shape;
    picker.dataset.preset=shape?.id || '';
    picker.setAttribute('aria-label',shape ? 'Change preset, currently '+shape.name : 'Choose from 13 presets');
    if(shape) {
      note.querySelector('strong').textContent=shape.name+'.';
      note.querySelector('span').textContent=tips[shape.id];
    }
  }
  const plan=makePlan(map);
  const {mask,values}=createField();
  const history=[];
  let brush='raise', updateModel, cursor=null, stroke=null, raf=0, dirty=true;
  let keyPoint={x:0,y:0};
  function schedule(change=false) {
    dirty=dirty||change;
    if(!raf)raf=requestAnimationFrame(()=>{
      raf=0;
      plan.render(values,cursor,brush,dirty);
      if(dirty)heightNow.textContent=(span(values)/.0254).toFixed(1)+'″';
      if(dirty&&updateModel)updateModel(surface(values),true);
      dirty=false;
    });
  }
  const initModel=new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting)return;
    initModel.disconnect();
    updateModel=createRelief(model,surface(values));
  },{rootMargin:'300px'});
  initModel.observe(section);
  new ResizeObserver(([entry])=>{
    const {width,height}=entry.contentRect;
    if(!width||!height)return;
    plan.resize(width,height);
    schedule();
  }).observe(map);
  function announce(message) {
    const inches=(span(values)/.0254).toFixed(1);
    feedback.textContent=message+' Height difference '+inches+' inches.';
    undo.disabled=!history.length;
  }
  function remember(snapshot=values.slice()) {
    if(history.length>=30)history.shift();
    history.push({values:snapshot,preset});
  }
  function stamp({x,y}) {
    const cx=x/step+halfX, cy=y/step+halfY;
    const r=1.30/step;
    const startX=Math.max(0,Math.floor(cx-r)),stopX=Math.min(W-1,cx+r);
    const startY=Math.max(0,Math.floor(cy-r)),stopY=Math.min(H-1,cy+r);
    for(let v=startY;v<=stopY;v++)for(let u=startX;u<=stopX;u++) {
      const i=v*W+u;
      if(!mask[i])continue;
      const weight=Math.max(0,1-((u-cx)**2+(v-cy)**2)/(r*r))**2;
      if(weight<=stroke.strength[i])continue;
      stroke.strength[i]=weight;
      const delta=weight*mask[i];
      const start=stroke.original[i];
      const z=brush==='soften'?start+(stroke.smooth[i]-start)*delta:start+(brush==='raise'?1:-1)*.037*delta;
      stroke.draft[i]=clamp(z,-limit,limit);
    }
  }
  function apply(next) {
    const from=stroke.last||next;
    const count=Math.max(1,Math.ceil(Math.hypot(next.x-from.x,next.y-from.y)/.17));
    for(let k=1;k<=count;k++)stamp({x:from.x+(next.x-from.x)*k/count,y:from.y+(next.y-from.y)*k/count});
    const scale=limit/Math.max(limit,span(stroke.draft));
    for(let i=0;i<N;i++)values[i]=stroke.draft[i]*scale;
    cursor=stroke.last=next;
    schedule(true);
  }
  function begin(id,point) {
    stroke={id,original:values.slice(),draft:values.slice(),strength:new Float32Array(N),
      smooth:brush==='soften'?smoothed(values):null};
    apply(point);
  }
  function finish() {
    if(!stroke)return;
    if(stroke.original.some((v,i)=>v!==values[i])) {
      remember(stroke.original);
      identify(null);
    }
    stroke=null;
    announce('Contour updated.');
  }
  function useUndo() {
    finish();
    if(!history.length)return;
    const prior=history.pop();
    values.set(prior.values);
    identify(prior.preset);
    schedule(true);announce(preset ? preset.name+' restored.' : 'Last change undone.');
  }
  undo.onclick=useUndo;
  reset.onclick=()=>{
    finish();
    if(span(values)>0||preset)remember();
    identify(null);
    values.fill(0);schedule(true);announce('The green is level.');
  };
  for(const tool of tools)tool.onclick=()=>{
    finish();
    brush=tool.dataset.brush;
    for(const candidate of tools)candidate.setAttribute('aria-pressed',candidate===tool);
    schedule();
  };
  go.onclick=()=>{
    finish();
    showInScene(preset || surface(values.slice()),go);
  };
  map.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0||stroke)return;
    map.setPointerCapture(event.pointerId);
    begin(event.pointerId,plan.position(event));
  });
  map.addEventListener('pointermove',event=>{
    if(!event.isPrimary)return;
    const point=plan.position(event);
    if(event.pointerId===stroke?.id)apply(point);
    else if(!stroke&&event.pointerType!=='touch'){cursor=point;schedule();}
  });
  map.addEventListener('pointerleave',()=>{if(!stroke){cursor=null;schedule();}});
  map.addEventListener('pointerup',event=>{
    if(event.pointerId===stroke?.id)apply(plan.position(event));
  });
  map.addEventListener('lostpointercapture',event=>{
    if(event.pointerId!==stroke?.id)return;
    finish();cursor=null;schedule();
  });
  map.addEventListener('focus',()=>{
    if(map.matches(':focus-visible')){cursor=keyPoint;schedule();}
  });
  map.addEventListener('blur',()=>{finish();cursor=null;schedule();});
  map.addEventListener('keydown',event=>{
    if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){
      event.preventDefault();useUndo();return;
    }
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown',' ','Enter'].includes(event.key))return;
    event.preventDefault();event.stopPropagation();
    if(stroke&&stroke.id!=='key')return;
    if(event.key===' '||event.key==='Enter') {
      if(!stroke)begin('key',keyPoint);
      return;
    }
    const bounds=map.getBoundingClientRect();
    const dx=Number(event.key==='ArrowRight')-Number(event.key==='ArrowLeft');
    const dy=Number(event.key==='ArrowDown')-Number(event.key==='ArrowUp');
    const a=bounds.width>bounds.height?1.32:0;
    const x=keyPoint.x+.28*(dx*Math.cos(a)+dy*Math.sin(a));
    const y=keyPoint.y+.28*(dx*Math.sin(a)-dy*Math.cos(a));
    if(Math.hypot(x/3.5,y/5.5)>radius(Math.atan2(y/5.5,x/3.5)))return;
    cursor=keyPoint={x,y};
    if(stroke)apply(keyPoint);else schedule();
  });
  map.addEventListener('keyup',event=>{
    if((event.key===' '||event.key==='Enter')&&stroke?.id==='key')finish();
  });
  function loadPreset(shape) {
    finish();
    if(shape===preset)return;
    remember();
    identify(shape);
    for(let i=0;i<N;i++) {
      const x=(i%W-halfX)*step/3.5, y=(Math.floor(i/W)-halfY)*step/5.5;
      values[i]=shape.height(x,y)*mask[i];
    }
    limitRange(values);
    schedule(true);
    announce(shape.name+'. '+tips[shape.id]);
  }
  for(const button of stepper.querySelectorAll('button'))button.onclick=()=>{
    const next=contours.indexOf(preset)+Number(button.dataset.step);
    loadPreset(contours[(next+contours.length)%contours.length]);
  };
  return loadPreset;
}
