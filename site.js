import { contours, profile, smooth } from './contours.js';
import { garden } from './garden.js';

const $ = selector => document.querySelector(selector);
const all = selector => document.querySelectorAll(selector);
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const nav = $('#nav'), menu = $('.menu'), hero = $('.hero');
const img = $('#vista'), scene = $('#scene'), dialog = $('dialog');
const shape = $('#profile'), lineButton = $('.lines');
const frame = {time:0, phase:1, focus:0, detail:0, lookX:0, lookY:0};
let index = 0, previous = 0, idle = 0;
let paused = reduce.matches, viewing = false, showLines = true;
let stage, exhibit, visible = true, ready = false, first = true;
let pointerX = 0, pointerY = 0, request, last = 0, resumeFocus, resumeScroll;
let manualTransition = false;
let budget = 6400000, slowFrames = 0;
let still, detail;
const current = () => contours[index];
const number = i => String(i + 1).padStart(2, '0');

function expand(value) {
  nav.classList.toggle('expanded', value);
  menu.setAttribute('aria-expanded', value);
}
menu.onclick = () => expand(!nav.classList.contains('expanded'));
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) expand(false);
});
let lastScroll = 0;
function navigation() {
  const y = Math.max(scrollY,0);
  nav.classList.toggle('solid', y > 64);
  if (Math.abs(y-lastScroll)>6 || y<70) {
    nav.classList.toggle('hidden', y>120 && y>lastScroll && !nav.classList.contains('expanded'));
    lastScroll = y;
  }
}
window.addEventListener('scroll',navigation,{passive:true});
nav.onfocusin = () => nav.classList.remove('hidden');
navigation();

function schedule() {
  if (!request && !document.hidden && visible && !dialog.open && ready) request = requestAnimationFrame(draw);
}
function wake() {
  last=0;
  schedule();
}
function fit() {
  stage?.fit(budget);
  wake();
}
function pause(value) {
  paused=value;
  $('.cycle').setAttribute('aria-label', value ? 'Play animation' : 'Pause animation');
  $('.cycle use').setAttribute('href', value ? '#play' : '#pause');
  wake();
}
function choose(i, manual=false) {
  if (ready) first=false;
  manualTransition=manual;
  previous=index;
  index=(i+contours.length)%contours.length;
  const contour=current();
  if (manual) {
    $('#feedback').textContent=contour.name;
    pause(true);
  }
  stage?.select(contour,frame.phase);
  frame.phase=reduce.matches || !visible ? 1 : 0;
  idle=0;
  for(const node of all('.name')) node.textContent=contour.name;
  for(const node of all('.num')) node.textContent=number(index);
  $('#family').textContent=contour.group;
  $('#reading').textContent=contour.read;
  $('.current').setAttribute('aria-label','Choose a contour. Current selection, '+contour.name);
  profile(shape,contour);
  exhibit?.select(contour);
  schedule();
}

function draw(stamp) {
  request=0;
  if (!visible || dialog.open || document.hidden || !ready) return;
  const dt=last ? Math.min(.09,(stamp-last)/1000) : 0;
  last=stamp;
  const active=!paused && !reduce.matches;
  if (!paused) {
    idle+=dt;
    if (idle>(first ? 3.2 : viewing ? 5.8 : 8)) choose(index+1);
  }
  const moving=frame.phase<1 && (manualTransition || !paused);
  if (moving) {
    frame.phase=Math.min(1,frame.phase+dt/(paused?1.9:3.6));
    profile(shape,current(),'#fff',0,contours[previous],smooth(frame.phase));
  }
  if (active) frame.time+=dt;
  function follow(prop,target,rate) {
    const gap=target-frame[prop];
    frame[prop]+=Math.abs(gap)<.001 || reduce.matches ? gap : gap*(1-Math.exp(-dt*rate));
    return frame[prop]!==target;
  }
  const zooming=follow('focus',Number(viewing),3.4);
  const tracing=follow('detail',Number(viewing && showLines),5);
  if (active) {
    follow('lookX',pointerX,3);
    follow('lookY',pointerY,3);
  }
  stage?.draw(frame);
  if (stage) {
    scene.classList.add('ready');
    if (!detail) refineScene();
  }
  // Isolate slow renderers from high-DPI fill cost, without scaling page text.
  if (dt>.039 && active && ++slowFrames===18 && budget>1000000) {
    budget=Math.max(1000000,budget*.66);
    slowFrames=0;
    stage?.fit(budget);
  }
  if (!paused || moving || zooming || tracing) schedule();
}

const observer=new IntersectionObserver(([entry])=>{
  visible=entry.isIntersecting;
  if (visible) wake();
  else {
    frame.phase=1;
    profile(shape,current());
  }
});
observer.observe(hero);
new ResizeObserver(fit).observe(hero);
document.addEventListener('visibilitychange', wake);
reduce.addEventListener('change',()=>{
  frame.phase=1;
  pause(reduce.matches);
});
hero.addEventListener('pointermove', e=>{
  pointerX=e.clientX/innerWidth*2-1;
  pointerY=e.clientY/innerHeight*2-1;
},{passive:true});
hero.onpointerleave=()=>{ pointerX=pointerY=0; };

function focusView(on, play=false) {
  if (on) {
    resumeScroll=scrollY;
    resumeFocus=document.activeElement;
    window.scrollTo({top:0,behavior:'instant'});
    visible=true;
    if (play) {
      pause(false);
      choose(index+1);
    }
  }
  viewing=on;
  document.body.classList.toggle('viewing',on);
  for (const node of all('.nav,.hero-copy,.page,footer,.scroll')) node.inert=on;
  if (on) $('.leave').focus({preventScroll:true});
  else {
    // Returning from the preview is navigation, not a downward scroll.
    lastScroll=resumeScroll;
    window.scrollTo({top:resumeScroll,behavior:'instant'});
    nav.classList.remove('hidden');
    nav.classList.toggle('solid',resumeScroll>64);
    resumeFocus?.focus({preventScroll:true});
  }
  wake();
}
$('.watch').onclick=()=>focusView(true,true);
$('.preview').onclick=()=>focusView(true);
$('.leave').onclick=()=>focusView(false);
lineButton.onclick=()=>{
  showLines=!showLines;
  lineButton.setAttribute('aria-pressed',showLines);
  wake();
};
$('.cycle').onclick=()=>{
  if (paused && frame.phase===1) choose(index+1);
  manualTransition=false;
  pause(!paused);
};
for(const button of all('.next,.prev')) button.onclick=()=>choose(index+(button.classList.contains('next')?1:-1),true);
document.addEventListener('keydown',e=>{
  if (dialog.open) return;
  if (e.key==='Escape') {
    if(viewing) focusView(false);
    else expand(false);
  }
  if(viewing && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    choose(index+(e.key==='ArrowRight'?1:-1),true);
  }
});

function openLibrary() {
  const options=$('.options');
  if (!options.children.length) {
    contours.forEach((c,i)=>{
      const button=document.createElement('button');
      button.innerHTML='<span class="label">'+number(i)+'</span><canvas aria-hidden="true" width="192" height="112"></canvas>';
      button.append(c.name);
      profile(button.querySelector('canvas'),c,'#1c402b');
      button.onclick=()=>{
        dialog.close();
        choose(i,true);
      };
      options.append(button);
    });
  }
  [...options.children].forEach((node,i)=>node.setAttribute('aria-current',index===i));
  dialog.showModal();
  options.children[index].focus({preventScroll:true});
  options.children[index].scrollIntoView({block:'center'});
}
for (const button of all('[data-catalog]')) button.onclick=openLibrary;
$('.dismiss').onclick=()=>dialog.close();
dialog.onclick=e=>{
  if (e.target!==dialog) return;
  const r=dialog.getBoundingClientRect();
  if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) dialog.close();
};
dialog.onclose=wake;

const audio=$('.audio');
audio.onclick=async()=>{
  audio.disabled=true;
  const target=audio.getAttribute('aria-pressed')!=='true';
  let on=false;
  try {
    const {setSound}=await import('./ambience.js');
    on=await setSound(target);
  } catch {
    $('#feedback').textContent='Ambient sound is unavailable.';
  } finally {
    audio.setAttribute('aria-pressed',on);
    $('.sound-label').textContent=on?'Sound on':target?'Retry sound':'Sound off';
    audio.disabled=false;
  }
};

const onApproach=new IntersectionObserver(entries=>{
  if (!entries.some(e=>e.isIntersecting)) return;
  onApproach.disconnect();
  import('./relief.js').then(({relief})=>{
    exhibit=relief($('#relief'),current(),reduce);
  });
},{rootMargin:'400px'});
onApproach.observe($('#contours'));

// Refine the texture after the first draw, without restarting the surface.
function refineScene() {
  const net=navigator.connection;
  if (net?.saveData || /2g/.test(net?.effectiveType)) {
    detail='base';
    return;
  }
  const image=new Image();
  detail=image;
  image.fetchPriority='low';
  image.src=img.naturalWidth<img.naturalHeight ? 'coast/alpine-tall-hd.webp' : 'coast/alpine-hd.webp';
  image.decode().then(()=>{
    if (detail!==image || !stage) return;
    stage.upgrade(image);
    detail='ready';
    wake();
  }).catch(()=>{ if (detail===image) detail='base'; });
}

function staticView() {
  detail=null;
  stage=null;
  if (!still) {
    still=img.parentElement.cloneNode(true);
    still.querySelector('source').srcset='assets/alpine-tall.webp';
    const fallback=still.querySelector('img');
    fallback.removeAttribute('id');
    fallback.src='assets/alpine.webp';
    img.parentElement.after(still);
  }
  scene.classList.remove('ready');
  $('.watch').lastChild.textContent=' Explore contours';
  $('.watch').onclick=()=>$('#contours').scrollIntoView();
  $('.preview').hidden=true;
  $('.watch use').setAttribute('href','#arrow');
  if (viewing) focusView(false);
  ready=true;
  wake();
}

function loadScene() {
  if (!img.naturalWidth) return staticView();
  try {
    stage??=garden(scene,img);
    if ($('.preview').hidden) {
      $('.preview').hidden=false;
      $('.watch').lastChild.textContent='Watch it reshape';
      $('.watch use').setAttribute('href','#play');
      $('.watch').onclick=()=>focusView(true,true);
    }
    stage.load(current());
    detail=null;
    still?.remove();
    still=null;
    ready=true;
    frame.phase=1;
    fit();
  } catch(err) {
    console.warn('Using still landscape',err);
    staticView();
  }
}
scene.addEventListener('webglcontextlost', e=>{e.preventDefault();staticView();});
scene.addEventListener('webglcontextrestored',loadScene);
img.addEventListener('load',loadScene);
img.addEventListener('error',staticView);
document.documentElement.classList.add('js');
pause(paused);
choose(0);
frame.phase=1;
if(img.complete) loadScene();
