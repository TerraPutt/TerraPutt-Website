import {limitRange} from './height.js';
import { contours } from './contours.js';
import { putts } from './putt.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => document.querySelectorAll(selector);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(max-aspect-ratio: 10/11)');
const hero = $('#home'), dialog = $('dialog'), mast = $('.mast');
const status = $('#status'), locations = $('#places'), camera = $('.camera');
const pad = index => String(index+1).padStart(2,'0');
const current = () => contours[selected];
const displayed = () => shot ? putts[shot.index] : design || current();
let shot=null, design=null, priorPlayback, tracking=0, arrival;
let selected=0, place='coast', model, scene, elapsed=0, phase=1, light=0, time=0;
let immersive=false, cycle=!reduce.matches, playing=cycle, inView=false, last=0, raf;
let previous=0, pending=0, motionSpeed=3.7, returnTo, gallerySource;

function menu(open) {
  mast.classList.toggle('open',open);
  $('.burger').setAttribute('aria-expanded',open);
}
function revealPlaces(open) {
  locations.hidden=!open;
  $('.location').setAttribute('aria-expanded',open);
}
$('.location').onclick=()=>revealPlaces(locations.hidden);
$('.burger').onclick=()=>menu(!mast.classList.contains('open'));
document.addEventListener('click',e=>{
  if(!e.target.closest('.burger')) menu(false);
  if(!e.target.closest('.location')) revealPlaces(false);
});
document.addEventListener('focusin',e=>{
  if(!mast.contains(e.target)) menu(false);
  if(!e.target.closest('.view-select')) revealPlaces(false);
});
function scroll() {
  mast.classList.toggle('solid',scrollY>48);
}
scroll();
addEventListener('scroll',scroll,{passive:true});

const audio=$('.audio');
audio.onclick=async()=>{
  const requested=audio.getAttribute('aria-pressed')!=='true';
  audio.disabled=true;
  try {
    const {setSound}=await import('../ambience.js');
    const enabled=await setSound(requested);
    audio.setAttribute('aria-pressed',enabled);
    audio.lastElementChild.textContent=enabled?'Sound on':'Sound off';
    if(enabled!==requested) throw new Error();
  } catch {
    status.textContent='Sound could not start. Check your browser audio settings.';
  } finally {
    audio.disabled=false;
  }
};

// Tiny oblique line drawings, calculated from the same samples as the green.
const mapGains = new WeakMap();
function mapHeight(shape,x,y) {
  if(!mapGains.has(shape)){
    const grid=new Float32Array(81*81);
    for(let i=0;i<grid.length;i++) grid[i]=shape.height((i%81)/40-1,Math.floor(i/81)/40-1);
    mapGains.set(shape,limitRange(grid).gain);
  }
  return shape.height(x,y)*mapGains.get(shape);
}
function drawMap(canvas, shape, color, from=shape, t=1) {
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,240,132);
  ctx.lineWidth=1.45;
  ctx.strokeStyle=color;
  ctx.beginPath();
  function point(x,y,move) {
    const z=t*mapHeight(shape,x,y)+(1-t)*mapHeight(from,x,y);
    const a=120+y*76+x*36, b=68-y*22+x*23-z*107;
    if(move) ctx.moveTo(a,b);
    else ctx.lineTo(a,b);
  }
  for(let i=0;i<=12;i++)
    for(let j=0;j<=40;j++) point(i/6-1,j/20-1,!j);
  for(let i=0;i<=18;i++)
    for(let j=0;j<=24;j++) point(j/12-1,i/9-1,!j);
  ctx.stroke();
}
function caption() {
  const {name,description,group}=current();
  for(const node of $$('.name')) node.textContent=name;
  for(const node of $$('.num')) node.textContent=pad(selected);
  $('.reading p').textContent=description;
  $('.tour-copy p').textContent=description;
  $('.reading .group').textContent=group;
  $('.selected').setAttribute('aria-label','Choose a contour, currently '+name);
  drawMap($('#profile'),current(),'#fff');
}
caption();
function pause(paused, stopScene=true) {
  cycle=!paused;
  if(stopScene) playing=cycle;
  const label=cycle?'Pause animation':'Play animation';
  $('.cycle').setAttribute('aria-label',label);
  $('.cycle').title=label;
  $('.cycle use').setAttribute('href',cycle?'#pause':'#play');
  elapsed=0;
  wake();
}
function select(index,manual=true) {
  previous=selected;
  selected=(index+contours.length)%contours.length;
  if(manual) {
    pause(true,false);
    status.textContent=current().name;
  }
  scene?.select(current(),phase);
  elapsed=0;
  motionSpeed=manual?1.65:3.6;
  phase=(!inView || reduce.matches || !scene)?1:0;
  caption();
  model?.(selected);
  wake();
}
for(const el of $$('.next')) el.onclick=()=>select(selected+1);
for(const el of $$('.prev')) el.onclick=()=>select(selected-1);
$('.cycle').onclick=()=>pause(cycle);
$('.lines').onclick=e=>{
  const toggle=e.currentTarget;
  toggle.setAttribute('aria-pressed',toggle.getAttribute('aria-pressed')!=='true');
  wake();
};
// Keep the library selection independent of the demonstration and hand-drawn green.
const shotControls=$('.shot-player'), shotToggle=$('.shot-toggle');
const shotCopy=$('.putt-copy'), mapLink=$('.design-link');
function reportShot() {
  const {index,done,running}=shot;
  const {name,description}=putts[index];
  $('#shot-number').textContent=done?'':' · '+pad(index)+' / 03';
  $('#shot-title').textContent=done?'Three lines.':name+'.';
  $('#shot-note').textContent=done?'Same aim. Same pace. Only the contours changed.':description;
  status.textContent=$('#shot-title').textContent+' '+$('#shot-note').textContent;
  for(const el of $$('[data-shot]'))el.setAttribute('aria-pressed',done||Number(el.dataset.shot)===index);
  mapLink.hidden=!done;
  shotToggle.setAttribute('aria-label',done?'Replay all three putts':running?'Pause putts':'Resume putts');
  shotToggle.title=shotToggle.getAttribute('aria-label');
  shotToggle.querySelector('use').setAttribute('href',done?'#replay':running?'#pause':'#play');
}
function startShot(index,first=false) {
  // One physical stroke, replayed at the same speed on three surfaces.
  shot={index,progress:0,compare:0,clock:0,delay:first?1.42:1.16,done:false,running:true};
  scene.select(displayed(),phase);
  motionSpeed=1.05;
  phase=reduce.matches ? 1 : 0;
  reportShot();
  wake();
}
function advanceShot(dt) {
  if(!shot.running)return;
  shot.clock+=dt;
  const t=shot.clock-shot.delay;
  shot.progress=Math.min(1,Math.max(0,t/3));
  if(shot.index===2) {
    shot.compare=Math.min(1,Math.max(0,(t-3.12)/.55));
    if(shot.compare===1) {
      shot.done=true;
      shot.running=false;
      reportShot();
    }
  } else if(t>(shot.index===0?2.62:3.43))startShot(shot.index+1);
}
for(const el of $$('[data-shot]'))el.onclick=()=>startShot(Number(el.dataset.shot));
shotToggle.onclick=()=>{
  if(shot.done)return startShot(0);
  shot.running=!shot.running;
  reportShot();
  wake();
};
function openTour(mode,trigger,custom=null) {
  if(!scene) {
    $('#contours').scrollIntoView();
    return;
  }
  if(immersive)return;
  const comparing=mode==='compare';
  returnTo=trigger;
  priorPlayback={cycle,playing};
  window.scrollTo({top:0,behavior:'instant'});
  immersive=true;
  document.body.classList.add('tour');
  document.body.classList.toggle('putting',comparing);
  document.body.classList.toggle('designing',!!custom);
  shotCopy.hidden=shotControls.hidden=!comparing;
  $('.edit-link').hidden=!custom;
  $('.lines').setAttribute('aria-pressed',!comparing);
  for(const section of $$('main > section:not(#home),footer,.mast,.opening')) section.inert=true;
  $('.exit').focus({preventScroll:true});
  pause(true,false);
  if(comparing) startShot(0,true);
  if(custom) {
    design=custom;
    scene.select(design,phase);
    motionSpeed=1.35;
    phase=reduce.matches?1:0;
    $('.tour-copy h2').textContent=design.name;
    $('.tour-copy p').textContent=design.description;
  }
  fitScene();
  wake();
}
function endTour(destination) {
  const restore=shot||design;
  shot=design=null;
  immersive=false;
  document.body.classList.remove('tour','putting','designing');
  shotCopy.hidden=shotControls.hidden=$('.edit-link').hidden=true;
  if(restore) {
    scene?.select(current(),phase);
    caption();
    phase=1;
    pause(!priorPlayback.cycle,false);
    playing=priorPlayback.playing;
  }
  fitScene();
  for(const el of $$('main > section:not(#home),footer,.mast,.opening')) el.inert=false;
  revealPlaces(false);
  const target=destination || returnTo?.closest('section');
  const focus=destination?destination.querySelector('button'):returnTo;
  focus?.focus({preventScroll:true});
  if(target && target!==hero) {
    tracking=0;
    target.scrollIntoView({behavior:'instant'});
    if(!destination && focus?.getBoundingClientRect().bottom>innerHeight)focus.scrollIntoView({block:'center',behavior:'instant'});
  }
  wake();
}
$('.watch').onclick=$('.see-putts').onclick=async e=>{
  const trigger=e.currentTarget;
  if(!scene)await arrival;
  openTour('compare',trigger);
};
$('.on-green').onclick=e=>openTour('library',e.currentTarget);
$('.exit').onclick=$('.edit-link').onclick=()=>endTour();
mapLink.onclick=()=>endTour($('#sculpt'));
$('.visit-estate').onclick=async e=>{
  const trigger=e.currentTarget;
  trigger.disabled=true;
  try {
    if(place!=='houston')await loadView('houston');
    if(place==='houston')openTour('library',trigger);
  } finally {trigger.disabled=false;}
};

// The shared library can also supply a starting point for an editable green.
let loadPreset;
function browse(source) {
  gallerySource=source;
  if(!$('.choices').children.length) {
    contours.forEach((shape,i)=>{
      const button=document.createElement('button');
      button.innerHTML='<span class="cap"></span><canvas width="240" height="132" aria-hidden="true"></canvas>';
      button.firstChild.textContent=pad(i)+' / '+shape.group;
      button.append(shape.name);
      drawMap(button.querySelector('canvas'),shape,'#21402f');
      button.onclick=()=>{
        dialog.close();
        if(gallerySource.dataset.browse==='sculpt')return loadPreset(contours[i]);
        select(i);
        if(gallerySource.classList.contains('browse')) $('#contours').scrollIntoView();
      };
      $('.choices').append(button);
    });
  }
  for(const [i,button] of [...$$('.choices button')].entries()) {
    if(source.dataset.browse==='sculpt')button.removeAttribute('aria-pressed');
    else button.setAttribute('aria-pressed',selected===i);
  }
  dialog.showModal();
  dialog.scrollTop=0;
}
for(const el of $$('[data-browse]')) el.onclick=()=>browse(el);
$('.dismiss').onclick=()=>dialog.close();
dialog.onclick=e=>{
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
};
dialog.onclose=wake;
document.addEventListener('keydown',e=>{
  if(dialog.open) return;
  if(e.key==='Escape') {
    if(!locations.hidden) {
      revealPlaces(false);
      $('.location').focus();
    } else if(mast.classList.contains('open')) {
      menu(false);
      $('.burger').focus();
    } else if(immersive) endTour();
  } else if(immersive && ['ArrowRight','ArrowLeft'].includes(e.key)) {
    e.preventDefault();
    const d=e.key==='ArrowRight'?1:-1;
    if(shot)startShot((shot.index+d+3)%3);
    else if(!design)select(selected+d);
  }
});

// Drive the view only while visible. Between reshapes only the water and
// flag need frames, at film cadence. Navigation uses native scrolling.
function schedule() {
  if(!raf && inView && !dialog.open && !document.hidden && scene) raf=requestAnimationFrame(frame);
}
function wake() {
  last=0;
  schedule();
}
function frame(now) {
  raf=0;
  if(document.hidden || !inView || dialog.open || !scene) return;
  const target=Number(immersive && $('.lines').getAttribute('aria-pressed')==='true');
  if(last && !shot?.running && !zooming && phase===1 && light===target && now-last<32) return schedule();
  const delta=last?Math.min(.16,(now-last)*.001):0;
  // Drop fill cost only after sustained slow frames, ignoring tab resumes.
  if(delta>0 && (playing||shot?.running) && !reduce.matches && budget>1600000) {
    const slow=phase===1 && !zooming && !shot?.running ? delta>.066 : delta>.035;
    misses=slow?misses+1:Math.max(0,misses-1);
    if(misses>14) {
      budget=Math.max(1600000,budget*.72);
      misses=0;
      fitScene();
    }
  }
  last=now;
  if(shot)advanceShot(delta);
  if(cycle) {
    elapsed+=delta;
    if(elapsed>(immersive?6.4:10)) select(selected+1,false);
  }
  const ambient=playing && !reduce.matches;
  if(ambient) time+=delta;
  if(phase<1 && (!shot || shot.running)) {
    phase=Math.min(1,phase+delta/motionSpeed);
    const mix=phase*phase*(3-2*phase);
    if(!shot&&!design)drawMap($('#profile'),current(),'#fff',contours[previous],mix);
  }
  const gap=target-light;
  light+=reduce.matches || Math.abs(gap)<.002?gap:gap*(1-Math.exp(-delta*7));
  const goal=Number(!!shot);
  const moving=tracking!==goal;
  if(moving && (!shot || shot.running)) tracking=reduce.matches?goal:Math.min(1,Math.max(0,tracking+(goal?delta/1.36:-delta/.72)));
  if(zooming || !delta || moving) frameCamera();
  scene.draw(time,phase,light,shot);
  if(zooming || ambient || (!shot && (phase<1 || moving)) || shot?.running || target!==light || cycle) schedule();
}
new IntersectionObserver(([entry])=>{
  inView=entry.isIntersecting;
  if(inView && scene) refine(pending);
  wake();
}).observe(hero);
document.addEventListener('visibilitychange',()=>{wake();refine(pending);});
reduce.addEventListener('change',()=>{ phase=1; fitScene(); pause(reduce.matches); });
pause(reduce.matches);

// Only the selected composition is fetched on first paint. A new landscape
// is decoded before crossfading to it, even on a slow connection.
const variants={
  houston:['coast/houston-base.webp','coast/houston-base.webp'],
  coast:['coast/coast-base.webp','coast/phone-base.webp'],
  alpine:['coast/alpine-base.webp','coast/alpine-tall-base.webp']
};
const detailViews={
  houston:['coast/houston-hd.webp','coast/houston-hd.webp'],
  coast:['coast/coast-hd.webp','coast/phone-hd.webp'],
  alpine:['coast/alpine-hd.webp','coast/alpine-tall-hd.webp']
};
const stills={
  houston:variants.houston,
  coast:['coast/coast.webp','coast/phone.webp'],
  alpine:['assets/alpine.webp','assets/alpine-tall.webp']
};
const ultraViews={coast:'coast/coast-uhd.webp',alpine:'coast/alpine-uhd.webp'};
let activeCamera=camera, budget=8300000, misses=0, zooming=false;
let lens, detail;

// object-fit: cover aligns the excess with object-position, then CSS scales
// the resulting image around transform-origin. Share that exact projection
// with both shaders, rasterizing only the part visible in the viewport.
function frameCamera() {
  const {img,sx,sy,x,y,ox,oy}=lens;
  const z=new DOMMatrixReadOnly(getComputedStyle(img).transform).a;
  if(!tracking)return scene.camera(sx*z,sy*z,x*z+ox*(1-z),y*z+oy*(1-z));
  const tall=img.naturalHeight>img.naturalWidth;
  // Center the run of the ball. Clamp to the bounds of the photograph.
  const portraitUI=portrait.matches||(hero.clientWidth<=760 && hero.clientWidth<=hero.clientHeight);
  const [cx,cy,span]=place==='houston'?[portraitUI?.672:.65,.773,.23]:place==='coast'?
    (tall?[.642,.8,.22]:[.719,.72,.141]):(tall?[.555,.74,.36]:[.647,.68,.248]);
  const zoom=Math.max(1,Math.min(2.54,(portraitUI?.77:.49)/(sx*span),2.7/sy));
  const f=tracking*tracking*(3-2*tracking);
  const offset=(wanted,center,scale)=>Math.min(0,Math.max(1-scale,wanted-center*scale));
  scene.camera(sx*(z+(zoom-z)*f),sy*(z+(zoom-z)*f),
    (x*z+ox*(1-z))*(1-f)+f*offset(portraitUI?.50:.69,cx,sx*zoom),
    (y*z+oy*(1-z))*(1-f)+f*offset(portraitUI?.63:.6,cy,sy*zoom));
}
function fitScene() {
  if(!scene)return;
  const img=activeCamera.querySelector('img');
  const w=hero.clientWidth,h=hero.clientHeight;
  if(!w || !h || !img.naturalWidth)return;
  const css=getComputedStyle(img);
  const [px,py]=css.objectPosition.split(' ').map(parseFloat);
  const [ox,oy]=css.transformOrigin.split(' ').map(parseFloat);
  const cover=Math.max(w/img.naturalWidth,h/img.naturalHeight);
  const sx=img.naturalWidth*cover/w,sy=img.naturalHeight*cover/h;
  lens={img,sx,sy,x:(1-sx)*px/100,y:(1-sy)*py/100,ox:ox/w,oy:oy/h,
        target:cover*devicePixelRatio*(shot?2.54:Number(css.getPropertyValue('--zoom')))};
  const ratio=Math.max(Math.min(1.35,2560/w),devicePixelRatio);
  scene.viewport(w*ratio,h*ratio,budget);
  frameCamera();
  if(detail.started)refine(pending);
  wake();
}
new ResizeObserver(fitScene).observe(hero);
navigator.connection?.addEventListener?.('change',()=>refine(pending));
window.addEventListener('resize',fitScene);
for(const event of ['transitionrun','transitionend','transitioncancel']) {
  hero.addEventListener(event,e=>{
    if(e.target!==lens?.img || e.propertyName!=='transform')return;
    zooming=e.type==='transitionrun';
    wake(); // Even a paused scene needs the last exact frame on exit.
  });
}

// Select a tier from the crop's physical pixel demand, including the final
// zoom. Keep the current texture live until the higher tier has decoded.
function refine(token) {
  if(token!==pending || !scene || !inView || document.hidden || !lens)return;
  const state=detail;
  state.started=true;
  const net=navigator.connection;
  if(net?.saveData || /2g/.test(net?.effectiveType))return;
  if(state.loading || state.level===2 || lens.target<.90)return;
  const tall=lens.img.naturalHeight>lens.img.naturalWidth;
  const ultra=!!ultraViews[place] && !tall && !state.failedUHD && scene.maxTexture>=5344 &&
    hero.clientWidth>=1024 && lens.target*lens.img.naturalWidth>3344;
  const level=ultra?2:1;
  if(state.level>=level || (!ultra && state.failedHD))return;
  const image=new Image();
  state.loading=true;
  image.fetchPriority='low';
  image.src=ultra?ultraViews[place]:detailViews[place][Number(tall)];
  image.decode().then(()=>{
    if(state!==detail || !scene)return;
    if(Math.max(image.naturalWidth,image.naturalHeight)>scene.maxTexture)
      throw Error('Texture exceeds available GPU dimensions');
    scene.upgrade(image);
    state.level=level;
    activeCamera.dataset.detail=ultra?'uhd':'ready';
    wake();
  }).catch(()=>{
    if(ultra)state.failedUHD=true;
    else state.failedHD=true;
  }).finally(()=>{
    state.loading=false;
    // Re-evaluate after a resize during loading or fall back from UHD to HD.
    if(state===detail)refine(token);
  });
}

async function loadView(next,existing=false) {
  const token=++pending;
  const mount=existing?camera:document.createElement('div');
  const img=existing?$('picture img'):new Image();
  if(!existing) {
    mount.className='camera';
    mount.dataset.place=next;
    mount.style.opacity=0;
    img.src=variants[next][Number(portrait.matches)];
    img.alt=next==='houston'?'A private green beneath a live oak at a Houston home':next==='coast'?'A private green above the Pacific at sunset':'A putting green beside an alpine lake at sunset';
    mount.append(img);
  }
  try {
    await img.decode();
  } catch {
    if(token===pending) {
      if(!scene) showStill();
      status.textContent='The landscape could not load. Try selecting it again.';
    }
    return;
  }
  if(token!==pending) return;
  let renderer;
  try {
    const {createScene}=await import('./scene.js');
    if(token!==pending) return;
    renderer=createScene(mount,img,next,displayed());
  } catch(error) { console.warn('Using the still landscape.',error); }
  const old=activeCamera, prior=scene;
  activeCamera=mount;
  detail={level:0};
  zooming=false;
  if(!existing) {
    $('.stage').append(mount);
    mount.getBoundingClientRect();
    mount.style.opacity=1;
    setTimeout(()=>{old.remove(); prior?.destroy();},920);
  }
  place=next;
  const choice=$('[data-view="'+place+'"]');
  $('.location span').textContent=choice.textContent;
  $('.location').setAttribute('aria-label','Landscape, '+choice.textContent);
  for(const el of $$('[data-view]')) el.setAttribute('aria-pressed',el===choice);
  scene=renderer;
  mount.addEventListener('lost',()=>{
    if(activeCamera===mount) {
      scene=null;
      if(immersive) endTour();
      showStill();
    }
  },{once:true});
  if(!scene) {
    if(immersive) endTour();
    showStill();
    return;
  }
  document.body.classList.remove('still');
  $('.watch').lastChild.textContent='Watch it reshape';
  phase=1;
  fitScene();
  setTimeout(()=>refine(token),450);
}
function showStill() {
  const fallback=new Image();
  fallback.alt=activeCamera.querySelector('img')?.alt || 'TerraPutt putting green at sunset';
  fallback.src=stills[place][Number(portrait.matches)];
  activeCamera.replaceChildren(fallback);
  document.body.classList.add('still');
  $('.watch').lastChild.textContent='Explore contours';
}
for(const el of $$('[data-view]')) el.onclick=()=>{
  $('.location').focus();
  loadView(el.dataset.view);
};
portrait.addEventListener('change',()=>{arrival=loadView(place);});
arrival=loadView(place,true);

// Defer the editor until the visitor approaches it.
const lazySculpt=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting)return;
  lazySculpt.disconnect();
  import('./sculpt.js').then(({initSculpt})=>{
    loadPreset=initSculpt((shape,button)=>openTour('custom',button,shape));
    $('[data-browse="sculpt"]').disabled=false;
  });
},{rootMargin:'900px'});
lazySculpt.observe($('#sculpt'));

const lazyModel=new IntersectionObserver(([entry])=>{
  if(!entry.isIntersecting) return;
  lazyModel.disconnect();
  import('./relief.js').then(({createRelief})=>{model=createRelief($('#relief'),selected);});
},{rootMargin:'440px'});
lazyModel.observe($('#contours'));

// The installation panel shares the estate's flag, canopy and reflections.
// Leave the photograph in place on unsupported hardware. Defer this second
// view until it is visible, and stop rendering as soon as it leaves the page.
function estatePanel(panel) {
  const image=panel.querySelector('img');
  let visible=false, estate, request=0, started=false, previous=0, seconds=0;
  function animate(now) {
    request=0;
    if(!visible || !estate || document.hidden || dialog.open)return;
    if(!previous || now-previous>=40) {
      if(previous)seconds+=Math.min(.12,(now-previous)/1000);
      previous=now;
      estate.draw(seconds,1,0);
    }
    if(!reduce.matches)request=requestAnimationFrame(animate);
  }
  function sync() {
    if(!estate || !visible)return;
    const w=panel.clientWidth,h=panel.clientHeight;
    if(!w || !h)return;
    const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const sx=image.naturalWidth*scale/w,sy=image.naturalHeight*scale/h;
    const [x,y]=getComputedStyle(image).objectPosition.split(' ').map(parseFloat);
    estate.viewport(w*devicePixelRatio,h*devicePixelRatio,3600000);
    estate.camera(sx,sy,(1-sx)*x/100,(1-sy)*y/100);
    previous=0;
    if(!request)request=requestAnimationFrame(animate);
  }
  const bounds=new ResizeObserver(sync);
  const observer=new IntersectionObserver(async ([entry])=>{
    visible=entry.isIntersecting;
    if(!visible || started)return sync();
    started=true;
    try {
      const [{createScene}]=await Promise.all([import('./scene.js'),image.decode()]);
      estate=createScene(panel,image,'houston',contours[0]);
      if(!estate)return;
      bounds.observe(panel);
      document.addEventListener('visibilitychange',sync);
      reduce.addEventListener('change',sync);
      dialog.addEventListener('close',sync);
      sync();
      if(navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType))return;
      if(Math.max(panel.clientWidth,panel.clientHeight*1.78)*devicePixelRatio>image.naturalWidth) {
        const hd=new Image();
        hd.fetchPriority='low';
        hd.src=detailViews.houston[0];
        await hd.decode();
        estate?.upgrade(hd);
        sync();
      }
    } catch { /* The poster or base texture remains available. */ }
  });
  panel.addEventListener('lost',()=>{
    estate=null;
    bounds.disconnect();
    observer.disconnect();
    document.removeEventListener('visibilitychange',sync);
    reduce.removeEventListener('change',sync);
    dialog.removeEventListener('close',sync);
  },{once:true});
  observer.observe(panel);
}
estatePanel($('#installation'));
