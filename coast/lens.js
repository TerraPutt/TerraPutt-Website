import {makeSession} from './session.js';
import {makeBrush} from './brush.js';
import {createShape} from './shape.js';
import {measure} from './motion.js';
import {makeNine} from './roll.js';
import {drawShoes} from './shoes.js';
import {drawBlade} from './blade.js';
import {drawHold} from './hold.js';
import {calibrate,makeRuler} from "./ruler.js";
import {stance,strokeScale} from './stance.js';
import {speedOverlay} from './velocity.js';
import {catalog} from './catalog.js';
import {makePicker} from './picker.js';
import {drawPartner} from './partner.js';
import {fairway,clamp,ease} from './fairway.js';
import {props,golfBall} from './objects.js';
import {stroke,sample} from './stroke.js';
import {drawCupCam,cupExamples} from './cupcam.js';

const zero={x:0,y:0,t:0},mint='#a8ffe1';
const angleLabel=a=>Math.abs(a)<.05?'Straight':Math.abs(a).toFixed(1)+'° '+(a<0?'left':'right');
function unit(x){
  const inches=Math.max(1,Math.round(Math.abs(x)/.0254));
  return inches<36?inches+' in':Math.floor(inches/12)+' ft'+(inches%12?' '+inches%12+' in':'')
}
const speed=v=>v.toFixed(2)+' m/s';
function outcome(p) {
  if(p.made)return p.contact?.kind==='rattle'?'Rattled in':'Holed';
  if(p.contact?.kind==='lip')return 'Lip-out · '+unit(p.miss)+' away';
  const lr=Math.abs(p.side)>Math.abs(p.long)*.78;
  const leave=lr?unit(p.side)+(p.side<0?' left':' right'):unit(p.long)+(p.long<0?' short':' long');
  return p.contact?.kind==='skip'?'Skipped over · '+leave:leave;
}
const resultTitle=p=>p.made?(p.contact?.kind==='rattle'?'Rattled in.':'In the cup.'):outcome(p);
// Live play is real time. Slow just the contact in replay. The two
// mappings let the slider move either way without reintegrating a shot.
function highlight(path){
  const c=path.contact;
  return c?[Math.max(0,c.t-.12),Math.min(path.duration,c.end+.12)]:[0,0]
}
function replayTime(path,seconds){
  const [a,b]=highlight(path);
  return seconds/.74+clamp(seconds-a,0,b-a)*(1/.2-1/.74)
}
function ballTime(path,t){
  const [a,b]=highlight(path);
  return .74*t-(.74-.2)*clamp(t-a/.74,0,(b-a)/.2)
}
import {soundscape} from './sound.js';
import {comparison} from './change.js';

function coach(hit,hole){
  const cup=hit.path.contact;
  if(cup?.kind==='rattle')return 'Caught the rim at '+speed(cup.speed)+' and dropped in.';
  if(hit.coastMm&&hit.path.made)return 'Momentum carried the last '+(hit.coastMm/10).toFixed(1)+' cm at '+speed(hit.speed)+' average.';
  if(hit.path.made)return 'Holed at an average of '+speed(hit.speed);
  const a=hole.ideal-hit.angle;
  const line=Math.abs(a)>.27?'Aim '+angleLabel(a)+' of your last line':'';
  const target=speed(hit.speed/hit.pace);
  const adjust=Math.max(1,Math.round(Math.abs(1/Math.max(hit.pace,.01)-1)*100));
  const correction=hit.pace<.55?'Swing through at '+target:'Swing '+adjust+'% '+(hit.pace>1?'slower':'faster')+' for '+target;
  if(cup?.kind==='lip'){
    const edge=cup.offset>0?'right':'left';
    return 'Caught the '+edge+' edge. '+(line||correction)+'.'
  }
  if(Math.abs(hit.pace-1)>.016)return (line?line+'  ·  ':'Keep your line. ')+correction;
  return line||'Keep this pace and follow the dotted line.';
}

export function headsetDemo(photos){
  const modal=document.getElementById('lens'),q=s=>modal.querySelector(s);
  const $=s=>q('[data-v="'+s+'"]'),canvas=q('.pov'),ctx=canvas.getContext('2d',{alpha:false});
  const readout=q('.vr-readout'),gauge=q('.vr-gauge'),flag=q('.vr-distance'),social=q('.vr-social');
  const tabs=[...modal.querySelectorAll('[data-mode]')],places=[...modal.querySelectorAll('[data-place-v]')];
  const menu=q('#vr-places'),help=q('#mr-help'),still=matchMedia('(prefers-reduced-motion: reduce)');
  const timeline=q('.vr-timeline'),scrub=$('scrub');
  cupExamples(help);
  const guides={aim:true,path:true,grid:true,swing:true},panel=q('#vr-guides'),buttons=[...panel.querySelectorAll('[data-guide]')];
  let showcase,personal=false,motionPreview=false,firstOpen=true,assist=true;
  let turn=0,fromTurn=0,returnLength=.24;
  const book=q('#shotbook'),curves=catalog(),ballTag=q('.roll-tag'),paceView=speedOverlay(ballTag,$);
  const rotation=['bowl',0,'whirlpool',6,'crater','plateau',4,'serpentine',5,'terraces','pinehurst',3,7,'goldenbell',1,'backstop',8,'sidehill','uphill',2,'downhill','flat'];
  const picker=makePicker(curves,h=>{index=rotation.indexOf(h.id);selectShot(h)});
  const overlay=()=>session.opened||book.open||!menu.hidden||!help.hidden||!panel.hidden;
  const focusGreen=()=>canvas.focus({preventScroll:true});
  let paused=false,baseHole,model,brush,keyPace=1,lessonAngle,lessonStep=0;
  const roll=(a,p)=>stroke(hole,a,p*(hole.targetPace||1));
  const sounds=soundscape(),images={};
  let w,h,ratio,place,pick,hole,ideal,round=0,index=0,mode='solo',phase='ready',guide=true,muted=false;
  let last,opponent,hit,drag,angle,travel,pace,aimspeed,guestStage,world,clock=0,begin=0,prior=0,anim=0;
  let lastPaint=0,clicked=false,clinked=false,readyWorld,loadCount=0,keyboard=false,bandMin,bandMax;
  let impactIndex=0;
  const head={x:0,y:0,roll:0},goal={x:0,y:0,roll:0};
  const ruler=makeRuler(q('.pace-guide'));
  const live=text=>{$('live').textContent=text};
  const attribute=(el,pressed)=>el.setAttribute('aria-pressed',String(pressed));
  const stage=(guest=false)=>fairway(w,h,place,images[place],hole,guest,!guest&&mode!=='shape');
  function startSet(base){
    sounds.start();hidePopovers();
    if(base&&(base.hole!==hole||base.place!==place)){
      // A recorded landscape is already decoded in this tab.
      if(base.place!==place){landscape(base.place);pick?.(base.place)}
      index=base.index;round=base.round;selectShot(base.hole)
    }
    last=null;resetView();render();focusGreen();
  }
  const session=makeSession(modal,$,{
    state:()=>({phase,mode,place,hole,target:aimspeed,index,round,lo:bandMin,hi:bandMax,canPick:!!pick,assisted:assist&&guides.swing}),
    response,outcome,abort,update:ui,focus:focusGreen,hide:hidePopovers,
    begin:startSet,
    retry(){session.stopReview();resetView();focusGreen()},
    review(base,record){
      startSet(base);reviewShot(record);focusGreen()
    },
    adjust(gain,base){
      startSet(base);
      prompt(gain===1?'Original controls restored':'Your pace is set',
        gain===1?'Match the mint bar through the ball.':'The mint bar now matches your '+gain.toFixed(2)+'× sensitivity.')
    }
  });
  function resize(force=false){
    if(!modal.open||!images[place]||!hole)return;
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    if(!force&&w===rect.width&&h===rect.height&&world)return;
    w=rect.width;h=rect.height;ratio=Math.min(devicePixelRatio,2.3,Math.sqrt(3150000/(w*h)));
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    readyWorld=guestStage=null;showcase?.reset();
    world=stage(phase==='guest');
    if(phase==='guest')guestStage=world;else readyWorld=world;
    if(drag)abort();
    prior=performance.now();render();
  }
  function hidePopovers(){
    menu.hidden=help.hidden=panel.hidden=true;
    $('lines').setAttribute('aria-expanded','false');
    $('landscape').setAttribute('aria-expanded','false');$('help').setAttribute('aria-expanded','false')
  }
  function look(x=0,y=0,r=0){goal.x=x;goal.y=y;goal.roll=r}
  function settle(){
    if(!still.matches)canvas.animate([{opacity:.32},{opacity:1}],{duration:370,easing:'ease-out'});
  }
  function beginPhase(p){
    phase=p;modal.dataset.phase=p;begin=clock;
    impactIndex=0;
    clicked=clinked=paused=false;
    timeline.hidden=p!=='review';
    if(p==='review')pauseReplay(false)
  }
  function prompt(a,b){
    $('instruction').textContent=a;$('hint').textContent=b;live(a+'. '+b)
  }
  function gaugePosition(v){return v<.7?.3*v/.7:clamp(.69+(v-1)*1.3)}
  // Scale the two sides independently using this line's playable speed
  // window. Keep the response strictly increasing, including at target.
  function response(value,guided,lo=bandMin,hi=bandMax){
    const error=value-1;
    if(!guided||Math.abs(error)>=.62)return value;
    const margin=error<0?1-lo:hi-1;
    const slope=clamp(margin/.185,.045,.86);
    return 1+error*(slope+(1-slope)*ease(.155,.62,Math.abs(error)))
  }
  function displayBand(guided){
    const edge=v=>{
      if(!guided)return v;
      let a=.5,b=1.5;
      for(let i=0;i<15;i++){
        const m=(a+b)/2;
        if(response(m,true)<v)a=m;else b=m
      }
      return (a+b)/2
    };
    const band=gauge.querySelector('em');
    band.style.left=gaugePosition(edge(bandMin))*100+'%';
    band.style.width=(gaugePosition(edge(bandMax))-gaugePosition(edge(bandMin)))*100+'%';
  }
  $('assist').onclick=()=>{
    if(phase!=='ready')return;
    assist=!assist;attribute($('assist'),assist);meter();focusGreen();
    prompt(assist?'Steady pace on':'Steady pace off',assist?'Small speed errors have less effect on your putt.':'Your average forward speed sets the pace.')
  };
  function meter(){
    const idle=phase==='ready'||phase==='read'||phase==='draw'&&!keyboard&&!pace;
    const v=idle?0:pace;
    const target=(phase==='review'||phase==='result')&&hit?.target||aimspeed;
    const pos=gaugePosition(v),actual=v*target;
    const captured=['result','review','swing','rolling'].includes(phase);
    const guided=captured?hit?.assisted:!keyboard&&phase!=='lesson'&&assist&&guides.swing;
    if(gauge.dataset.assist!==String(!!guided)){displayBand(guided);gauge.dataset.assist=String(!!guided)}
    const on=response(v,guided)>=bandMin&&response(v,guided)<=bandMax;
    const seconds=returnLength/aimspeed;
    const previous=$('previous');
    previous.hidden=!last||!['ready','draw','read'].includes(phase);
    if(!previous.hidden)previous.style.left=100*gaugePosition(last.pace)+'%';
    $('meterlabel').textContent=idle?(phase==='ready'&&last?'Last stroke':'Return in'):keyboard?'Key speed':'Avg. speed';
    $('speed').textContent=idle?(phase==='ready'&&last?speed(last.speed):seconds.toFixed(2)+' s'):speed(actual);
    $('reference').textContent=speed(target);
    const setting=captured&&hit?.gain||session.gain;
    q('.swing-goal span').textContent=phase==='ready'&&!session.active?'Target':setting===1?'Target avg. speed':'Target · '+setting.toFixed(2)+'×';
    const priorSpeed=last&&response(last.pace,guided);
    const holed=(phase==='result'||phase==='review')&&hit?.path.made;
    const verdict=on?'On pace':v<bandMin?(holed?'Soft':'Too slow'):(holed?'Firm':'Too fast');
    $('timing').textContent=idle?(phase==='ready'&&last?(priorSpeed<bandMin?'Add speed':priorSpeed>bandMax?'Ease off':'Keep pace'):'Match bar speed'):!v?'Ready':verdict;
    $('aim').textContent=(drag?.locked?'✓ ':'')+angleLabel(angle);
    readout.dataset.speed=idle?'idle':on?'on':!v?'idle':v<bandMin?'slow':'fast';
    gauge.querySelector('i').style.width=100*pos+'%';
    gauge.querySelector('b').style.left=100*pos+'%';
    gauge.querySelector('u').style.left=100*gaugePosition(1)+'%';
  }
  function ui(){
    const review=phase==='review',end=phase==='result',guest=phase==='guest',friend=mode==='friend';
    const edit=phase==='edit',lesson=phase==='lesson',looking=phase==='read';
    const preview=phase==='preview';
    $('assist').hidden=phase!=='ready'||!guides.swing;
    $('watch').hidden=phase!=='ready'||mode!=='solo';
    q('.change-panel').hidden=!preview;
    $('compare').hidden=!(end&&!friend&&(hole.id!=='flat'||mode==='shape'&&model?.changed()));
    $('library').hidden=!['preview','ready','read','result','edit','review'].includes(phase);
    $('look').hidden=phase!=='ready'&&!looking;
    attribute($('look'),looking);
    $('look').lastElementChild.textContent=looking?'Address ball':'Read green';
    $('look').title=looking?'Look down at the putter':'Look left toward the cup';
    $('lesson').hidden=$('helpLesson').hidden=phase!=='ready'&&!preview;
    $('stopLesson').hidden=!lesson;$('next').hidden=lesson;
    modal.dataset.mode=mode;
    q('.shaper').hidden=!edit;q('.vr-base').hidden=edit||preview;
    $('editShape').hidden=mode!=='shape'||edit||!['ready','result','review'].includes(phase);
    canvas.setAttribute('aria-label',edit?'Shape the green. Left-click to raise and right-click to lower. Arrow keys move the brush. Plus and minus adjust height.':'Drag right to draw back. Pull down to aim right or up to aim left. Swing left through your starting point. Momentum can carry the club the last few pixels. Release at the top to cancel.');
    q('.vr-base').classList.toggle('result',end||review);
    $('review').hidden=!(end||review);$('again').hidden=!(end||review);
    $('review').lastElementChild.textContent=review?'Restart replay':'Review shot';
    $('review').setAttribute('aria-label',$('review').lastElementChild.textContent);
    flag.hidden=preview||!lesson&&!guide||end||review||edit;
    flag.firstElementChild.textContent=Math.round(hole.length/.3048)+' ft';
    flag.lastElementChild.textContent=hole.label;
    readout.hidden=preview||edit||guest||(!guides.swing&&!end&&!review&&!keyboard&&!lesson);
    for(const el of tabs)attribute(el,el.dataset.mode===mode);
    social.hidden=!friend||end;
    if(friend)social.textContent=guest?'Sam  ·  Simulated friend':'Sam  ·  '+outcome(opponent);
    if(preview){canvas.setAttribute('aria-label','The same stroke on flat and shaped turf. Choose Try this putt to start.');ruler.hide();ballTag.hidden=true}
    if(guest)prompt('Sam plays first','Watch the break. You’ll play the same putt.');
    if(edit)live('Point at the green. Left-click to raise, right-click to lower. Choose Play this putt to try it.');
    if(lesson)lessonPrompt(lessonStep);
    if(looking)prompt('Read the break',hole.id==='whirlpool'&&guides.grid?'Gold follows the ridges. Teal traces the low ground.':'Watch the ball speed change. Choose Address ball to putt.');
    if(phase==='ready')prompt(friend?'Your turn':'Pull right, swing left',friend?(opponent.made?'Match Sam’s putt. Pull right and swing left.':'Beat Sam’s putt. Pull right and swing left.'):guides.swing?'Hold on the turf and match the mint bar’s speed.':'Hold to swing. Move up or down to aim.');
    if(phase==='draw')prompt(keyboard?'Press ← to strike':drag?.armed?'Swing left through the ball':'Hold and drag right',keyboard?'Adjust speed with + or -. Release Space to cancel.':drag?.armed?(guides.swing?'Match the bar’s speed over the whole forward swing.':'Release early to cancel.'):'Pull down to aim right, up to aim left.');
    if(phase==='swing'||phase==='rolling')prompt('','');
    if(review)prompt('Shot review',outcome(hit.path)+'  ·  Your roll in gold, ideal line in mint');
    if(end){
      let title=resultTitle(hit.path);
      if(friend){
        const m=hit.path.miss-opponent.miss;
        title=Math.abs(m)<.0127?'All square.':m<0?'You win the hole.':'Sam wins the hole.';
      }
      prompt(title,friend?'You · '+outcome(hit.path)+'   /   Sam · '+outcome(opponent):coach(hit,hole));
    }
    session.draw();
    if(session.active){
      if(phase==='ready')prompt('Pull right, swing left',guides.aim||guides.path?'Your line is set. Swing naturally through the ball.':'Set your line on the backswing, then swing left.');
      if(end){
        $('again').textContent=session.complete?'See results':'Putt again';
        prompt(resultTitle(hit.path),
          session.complete?'Your five putts are ready to review.':hit.path.made?'Keep that rhythm. The ball will reset.':coach(hit,hole))
      }
    }else $('again').textContent='Retry';
    meter()
  }
  function clearInput(){
    const id=drag?.id;drag=null;keyboard=false;
    brush?.leave();
    if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id)
  }
  function resetView(defer=false){
    sounds.stop();showcase=null;
    ruler.hide();turn=fromTurn=0;returnLength=.24;clearInput();look();Object.assign(head,goal);hidePopovers();
    angle=guides.aim||guides.path?hole.ideal:0;travel=-.009;pace=0;
    aimSpeedSetup();beginPhase('ready');hit=null;
    if(readyWorld)world=readyWorld;
    if(!defer)ui()
  }
  function aimSpeedSetup(preview=false){
    ideal=roll(hole.ideal,1);aimspeed=ideal.speed/(1.56*session.gain);if(preview)return;
    // Show the actual speed window for a centred line on this break.
    for(bandMin=1;bandMin>.84&&roll(hole.ideal,bandMin-.004).made;bandMin-=.004){}
    for(bandMax=1;bandMax<1.16&&roll(hole.ideal,bandMax+.004).made;bandMax+=.004){}
    delete gauge.dataset.assist;
  }
  function partner(){
    const bias=[3.7,-2.4,.4,2.8,-1.7,.1,1.9,-2.9,.6][index%9];
    const p=[.972,1.05,1.01,.932,1.06,.973,.976,.95,1.01][index%9];
    const a=hole.ideal+bias;opponent=roll(a,p);
    hit={angle:a,pace:p,path:opponent};beginPhase('guest');ui()
  }
  function refreshSurface(){
    hole.revision=(hole.revision||0)+1;world.eye=null;world.relight();angle=hole.ideal;aimSpeedSetup(true)
  }
  function editShape(){
    clearInput();hidePopovers();look();Object.assign(head,goal);
    hit=last=null;travel=pace=turn=0;angle=hole.ideal;
    beginPhase('edit');brush.show();ui();focusGreen();if(world)render()
  }
  function showChange(record=null,rebuild=false){
    if(hole.id==='flat'&&mode!=='shape')return;
    hidePopovers();clearInput();sounds.stop();look();
    personal=!!record;motionPreview=!still.matches;
    showcase=comparison(hole,record||{angle:hole.ideal,path:ideal,speed:aimspeed},personal,$,outcome);
    beginPhase('preview');ui();
    if(!rebuild){render();focusGreen()}
  }
  function address(){
    if(phase!=='preview')return;
    sounds.start();resetView();render();settle();focusGreen()
  }
  $('address').onclick=address;
  $('compare').onclick=()=>showChange(last);
  $('repeatChange').onclick=()=>{motionPreview=true;begin=clock;showcase.replay();hidePopovers();focusGreen()};
  function loadShot(friendFirst=false,preview=false){
    clearInput();
    if(mode==='shape'&&!model){
      model=createShape(baseHole);
      model.hole.original=baseHole;
      brush=makeBrush(model,canvas,$,refreshSurface,still)
    }
    hole=mode==='shape'?model.hole:baseHole;
    world=readyWorld=guestStage=null;
    resetView(true);
    if(friendFirst)partner();
    else if(mode==='shape')editShape();
    else if(preview&&hole.id!=='flat')showChange(null,true);
    else ui();
    resize(true);settle();focusGreen()
  }
  $('playShape').onclick=()=>{if(phase==='edit'&&!hole.unsolved){resetView();settle();focusGreen()}};
  $('editShape').onclick=()=>{if(mode==='shape'){editShape();settle()}};
  for(const name of ['raise','lower','undo','resetShape'])$(name).onclick=()=>{
    if(phase==='edit'){hidePopovers();brush.action(name)}
  };
  function selectShot(selected){
    clearInput();model=brush=null;keyPace=1;baseHole=selected;last=null;
    loadShot(mode==='friend',phase==='preview'&&!personal)
  }
  function next(){
    index=(index+1)%rotation.length;
    if(!index)round++;
    const n=rotation[index];
    selectShot(typeof n==='number'?makeNine('visor-'+round)[n]:curves.find(h=>h.id===n))
  }
  $('library').onclick=()=>{hidePopovers();picker.open(baseHole,mode)};
  function readGreen(){
    hidePopovers();look();fromTurn=turn;
    beginPhase(phase==='ready'?'read':'ready');ui();focusGreen()
  }
  $('look').onclick=readGreen;
  function chooseMode(value){
    if(session.viewing)session.stopReview();
    hidePopovers();
    if(mode===value){if(phase==='preview')address();else if(mode==='shape'&&phase!=='edit')editShape();return}
    mode=value;last=null;clearInput();sounds.start();
    if(mode==='friend')loadShot(true);
    else loadShot(false)
  }
  async function landscape(id){
    const token=++loadCount;
    const e=places.find(t=>t.dataset.placeV===id);
    if(!e)return false;
    const img=images[id]??new Image();
    if(!images[id]){img.src=id==='houston'?'coast/estate-pov.webp':photos[id];await img.decode();images[id]=img}
    if(token!==loadCount)return false;
    place=id;
    for(const el of places)attribute(el,el===e);
    $('landscape').firstElementChild.textContent=e.textContent;
    return true;
  }
  for(const el of tabs)el.onclick=()=>chooseMode(el.dataset.mode);
  $('landscape').onclick=()=>{
    const open=menu.hidden;hidePopovers();menu.hidden=!open;
    $('landscape').setAttribute('aria-expanded',String(open))
  };
  for(const el of places)el.onclick=async()=>{
    hidePopovers();
    if(!pick||place===el.dataset.placeV)return;
    if(await landscape(el.dataset.placeV)&&modal.open){pick(place);loadShot(mode==='friend',phase==='preview'&&!personal)}
  };
  $('help').onclick=()=>{
    const open=help.hidden;hidePopovers();help.hidden=!open;
    $('help').setAttribute('aria-expanded',String(open))
  };
  $('okay').onclick=()=>{hidePopovers();$('help').focus()};
  function updateGuides(){
    guide=Object.values(guides).some(Boolean);
    for(const b of buttons)attribute(b,guides[b.dataset.guide]);
    attribute($('lines'),guide);$('guidesAll').textContent=guide?'Hide all':'Show all';
    ui();render()
  }
  $('lines').onclick=()=>{
    const open=panel.hidden;hidePopovers();panel.hidden=!open;
    $('lines').setAttribute('aria-expanded',String(open))
  };
  $('guidesAll').onclick=()=>{for(const k in guides)guides[k]=!guide;updateGuides()};
  $('guideDone').onclick=()=>{hidePopovers();focusGreen()};
  function lessonPrompt(i){
    lessonStep=i;
    if(!i)prompt('Stroke demo · Pull right','Hold as you drag right. The club follows your hand.');
    if(i===1)prompt('Stroke demo · Swing left','Watch the putter move with the mint bar.');
    if(i===2)prompt('Stroke demo · Watch the roll','The ball starts on your line, then follows the slope.');
  }
  $('watch').onclick=$('helpLesson').onclick=$('lesson').onclick=()=>{
    if(phase==='preview')address();
    if(phase!=='ready')return;
    sounds.start();hidePopovers();look();focusGreen();lessonAngle=angle;
    angle=hole.ideal;pace=0;lessonStep=0;
    hit={angle,pace:1,path:ideal,speed:aimspeed,lead:2.16+.24/aimspeed};
    beginPhase('lesson');ui()
  };
  function endLesson(){
    if(phase!=='lesson')return;
    resetView();angle=lessonAngle;meter();settle();focusGreen()
  }
  $('stopLesson').onclick=endLesson;
  for(const b of buttons)b.onclick=()=>{const k=b.dataset.guide;guides[k]=!guides[k];updateGuides()};
  $('sound').onclick=()=>{muted=!muted;sounds.toggle(!muted);attribute($('sound'),!muted)};
  $('next').onclick=next;
  $('again').onclick=()=>{
    if(session.active&&session.complete){$('stopSet').click();return}
    session.stopReview();resetView();settle();focusGreen()
  };
  $('exit').onclick=()=>modal.close();
  $('review').onclick=()=>reviewShot(last);
  function pauseReplay(value){
    paused=value;if(value)sounds.stop();
    $('hold').querySelector('use').setAttribute('href',value?'#play':'#pause');
    $('hold').setAttribute('aria-label',value?'Play replay':'Pause replay')
  }
  const lastFrame=()=>1.08+replayTime(hit.path,hit.path.duration+.38);
  $('hold').onclick=()=>{if(phase==='review')pauseReplay(!paused)};
  scrub.onpointerdown=()=>{if(phase==='review')pauseReplay(true)};
  scrub.oninput=()=>{
    if(phase!=='review')return;
    pauseReplay(true);
    begin=clock-(+scrub.value/1000)*lastFrame();
    clicked=clock-begin>=1.08;
    const at=ballTime(hit.path,clock-begin-1.08);
    clinked=at>=hit.path.duration;
    impactIndex=hit.path.events.filter(e=>e.t<=at).length;
    render()
  };
  function reviewShot(record){
    if(!record)return;
    sounds.stop();sounds.start();hit=last=record;angle=record.angle;pace=record.pace;travel=-.009;beginPhase('review');ui();settle()
  }
  function finish(){
    beginPhase('result');last=hit;travel=0;ui();session.onResult(hit);
  }
function abort(){
    brush?.stop();
    if(!drag)return;
    const canceled=drag.armed&&!keyboard;
    const gap=drag.history.at(-1)?.[1];
    const justShort=canceled&&drag.locked&&gap>0&&gap<drag.peak*.50;
    if(canceled)session.cancel(justShort?gap:0,drag);
    angle=drag.a;returnLength=.24;clearInput();look();travel=-.009;pace=0;beginPhase('ready');ui();
    if(justShort)prompt('Stopped '+(gap*100).toFixed(1)+' cm short','Swing a little farther left before letting go.');
    else if(canceled&&session.active)prompt('Stroke canceled','Swing left before releasing. The putt is still yours.')
  }
  function take(id,x,y,t){
    if(phase!=='ready'||drag)return false;
    if(id===null&&session.active){prompt('Use your mouse or touch','A keyboard shot has no swing to record.');return false}
    turn=fromTurn=0;
    sounds.start();
    drag={id,x,y,a:angle,scale:strokeScale(w,h),peak:0,locked:false,armed:false,start:t,history:[],samples:[{ms:0,angle,travel}]};
    keyboard=id===null;
    if(keyboard)pace=keyPace;
    beginPhase('draw');ui();return true;
  }
  function strike(value,coast=0){
    if(phase!=='draw'||!drag)return;
    const movement=drag,start=travel,samples=drag.samples,key=keyboard;
    clearInput();
    pace=Math.max(.006/(hole.targetPace||1),value);
    const assisted=!key&&assist&&guides.swing;
    const path=roll(angle,response(pace,assisted));
    hit={angle,pace,path,speed:pace*aimspeed,start,samples,assisted,target:aimspeed,coastMm:coast*1000,gain:session.gain};
    // Give the free stroke time on screen. This time is purely visual
    // and must never dilute the measured average or add power.
    hit.lead=key?clamp(-start/hit.speed,.045,.45):coast?clamp(.038+coast/hit.speed,.042,.115):0;
    if(!hit.lead)sounds.strike(Math.min(3,hit.speed));
    else {
      const ms=samples.at(-1).ms;
      if(coast)for(const p of [.25,.5,.75])samples.push({ms:ms+p*hit.lead*1000,angle,travel:start*remaining(p)});
      samples.push({ms:ms+hit.lead*1000,angle,travel:0});
    }
    if(!key)session.capture(movement,hit);
    beginPhase('swing');clicked=!hit.lead;ui();look()
  }
  // The club decelerates slightly once the hand stops driving it.
  function remaining(p){return (1-p)*(1-.22*p)}
  // Only a measured downswing can coast. Model the available stopping
  // distance from recent motion, separately from the speed used to roll.
  function momentum(d,v,prev){
    if(!prev||!d.locked||!d.armed||v.u<=0){d.coast=null;return}
    // A mouse button can shift the last point by a pixel or two.
    if(d.coast&&Math.abs(v.u-d.coast.gap)*d.scale<1.75&&v.t-d.coast.t<65)return;
    if(v.u===prev[1])return;
    d.coast=null;
    const run=d.forward;
    if(v.u>prev[1]||v.t-prev[0]>76||run.length<3||run.at(-1)[1]!==v.u||
      d.peak-v.u<.035||v.u>Math.min(.100,d.peak*.40)||v.speed<.25)return;
    let i=run.length-2;
    while(i>0&&v.t-run[i-1][0]<=78)i--;
    const [time,u]=run[i],dt=v.t-time;
    if(dt<3||dt>78)return;
    const recent=(u-v.u)*1000/dt;
    const inbound=Math.min(v.speed, .75*recent+.25*v.speed);
    if(recent<.24||v.u>inbound*inbound/(2*9.5))return;
    d.coast={at:performance.now(),t:v.t,gap:v.u,speed:v.speed,wait:clamp((v.t-prev[0])*1.45,26,52)}
  }
  function carry(now,up){
    const d=drag,c=d?.coast;
    if(!c||phase!=='draw'||keyboard||overlay()||!modal.open||document.hidden)return;
    if(up){
      if(up.timeStamp-c.t>120||up.clientX>d.x+c.gap*d.scale+2)return
    }else if(now-c.at<c.wait)return;
    const gap=-travel;
    if(gap<=0||Math.abs(gap-c.gap)*d.scale>2)return;
    const ms=Math.max(d.samples.at(-1).ms,c.t-d.start);
    if(d.samples.at(-1).ms<ms)d.samples.push({ms,angle,travel});
    d.release=up?'release':'hold';
    strike(c.speed/aimspeed,gap)
  }
  function move(x,y,t){
    const d=drag;if(!d||keyboard)return;
    const pull=(x-d.x)/d.scale,was=d.armed;
    if(pull>=.032)returnLength=was?Math.max(returnLength,pull):pull;
    const prev=d.history.at(-1),v=measure(d,t,pull);
    // The mouse controls the back of the stroke. Pulling the club toward
    // your feet opens the aim to the right as seen from behind the ball.
    // The return stroke sets speed. Capture the line at the turn so
    // unintentional vertical movement on the way through cannot steer it.
    if((pull>=d.peak-1.4/d.scale&&!d.locked)||pull>d.peak+3/d.scale||!d.armed){
      d.peak=Math.max(d.peak,pull);d.locked=false;
      const dy=y-d.y;
      angle=clamp(d.a+Math.sign(dy)*Math.max(0,Math.abs(dy)-5)/clamp(w*.0125,9,21),-22,22);
      if(guides.aim&&Math.abs(angle-hole.ideal)<.46)angle=hole.ideal;
    }else if(d.armed&&(d.peak-pull)*d.scale>3)d.locked=true;
    pace=Math.max(0,v.speed/aimspeed);
    travel=clamp(-v.u,-.39,d.armed?0:-.009);
    const ms=Math.max(0,v.t-d.start);
    if(ms>d.samples.at(-1).ms+4||v.crossing)d.samples.push({ms,angle,travel});
    if(!still.matches)look(0,-clamp(pull/.24,-1,1)*h*.009,0);
    if(v.crossing)return strike(pace);
    momentum(d,v,prev);
    if(!was&&d.armed)ui();
    else meter()
  }
  canvas.oncontextmenu=e=>{if(phase==='edit')e.preventDefault()};
  canvas.onpointerdown=e=>{
    if(!e.isPrimary||(e.button!==0&&!(phase==='edit'&&e.button===2)))return;
    e.preventDefault();focusGreen();
    if(overlay()){hidePopovers();return}
    if(phase==='preview'){address();return}
    if(phase==='lesson'){endLesson();return}
    if(phase==='read'){readGreen();return}
    if(phase==='edit'){brush.begin(e);return}
    if(phase==='result'&&mode==='solo'&&!(session.active&&session.complete))resetView();
    if(take(e.pointerId,e.clientX,e.clientY,e.timeStamp)){
      drag.device=e.pointerType||'mouse';canvas.setPointerCapture(e.pointerId)
    }
  };
  canvas.onpointermove=e=>{
    if(!e.isPrimary||overlay())return;
    if(phase==='edit'){brush.point(e);return}
    if(drag&&e.pointerId===drag.id){
      if(!(e.buttons&1)){if(drag.coast)carry(performance.now(),e);if(drag)abort();return}
      const batch=e.getCoalescedEvents?.()||[];
      for(const p of batch){if(!drag)break;move(p.clientX,p.clientY,p.timeStamp)}
      const p=batch.at(-1);
      if(!p||e.timeStamp>p.timeStamp&&(e.clientX!==p.clientX||e.clientY!==p.clientY))move(e.clientX,e.clientY,e.timeStamp);
    }else if(!drag&&!still.matches&&phase==='ready'){
      const x=e.clientX/w-.5,y=e.clientY/h-.5;
      look(-x*Math.min(w*.042,48),-y*h*.043,x*.017)
    }
  };
  // Some devices deliver their final movement on release. A release
  // alone never creates an inbound stroke or arms momentum.
  canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=e=>{
    if(phase==='edit'){brush.stop(e);return}
    const d=drag;
    if(!d||d.id!==e.pointerId)return;
    if(e.type==='pointerup'&&d.locked&&d.armed&&d.history.length>=2&&!overlay()){
      const [t,u]=d.history.at(-1),[prev,p]=d.history.at(-2);
      if(u>0&&(p>u||d.coast)&&e.clientX<d.x+u*d.scale&&t-prev<76&&e.timeStamp>t&&e.timeStamp-t<70){
        move(e.clientX,e.clientY,e.timeStamp);
      }
      if(drag===d)carry(performance.now(),e)
    }
    if(drag===d)abort()
  };
  canvas.onpointerleave=()=>{if(!drag)look()};
  modal.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||session.opened)return;
    if(e.key==='Escape'&&(overlay()||drag)){e.preventDefault();hidePopovers();abort();focusGreen();return}
    if((e.key==='Escape'||e.code==='Space')&&phase==='read'&&!overlay()){e.preventDefault();readGreen();return}
    if(e.key==='Escape'&&phase==='lesson'){e.preventDefault();endLesson();return}
    if(e.ctrlKey){if(phase==='edit'&&e.key==='z'){e.preventDefault();brush.action('undo')}return}
    if(e.target===scrub&&e.key.startsWith('Arrow'))return;
    if(e.target.closest('button')&&(e.code==='Space'||e.key==='Enter'))return;
    if(overlay())return;
    if(phase==='preview'&&['Enter','Space'].includes(e.code)){
      e.preventDefault();if(!e.repeat)address();return
    }
    if(phase==='edit'){brush.key(e);return}
    if(session.active&&(e.key.toLowerCase()==='n'||e.key.toLowerCase()==='r')){
      e.preventDefault();
      if(e.key.toLowerCase()==='r'&&!e.repeat&&!drag)$('again').click();
      return
    }
    if(session.viewing&&['n','r'].includes(e.key.toLowerCase())){e.preventDefault();session.stopReview();session.open();return}
    if(phase==='review'&&e.code==='Space'){e.preventDefault();if(!e.repeat)pauseReplay(!paused);return}
    if(keyboard&&(e.key==='ArrowLeft'||e.key==='ArrowUp')){
      e.preventDefault();if(!e.repeat)strike(keyPace)
    }else if(e.key.startsWith('Arrow')){
      e.preventDefault();if(phase==='ready'){angle=clamp(angle+(['ArrowDown','ArrowRight'].includes(e.key)?.25:-.25),-22,22);meter()}
    }else if(e.code==='Space'){
      e.preventDefault();if(!e.repeat)take(null,0,0,e.timeStamp);
    }else if(['+','=','-','_'].includes(e.key)&&(phase==='ready'||keyboard)){
      e.preventDefault();keyPace=clamp(keyPace+(e.key==='-'||e.key==='_'?-.02:.02),.1,1.6);
      if(keyboard){pace=keyPace;meter()}
      else prompt('Keyboard speed '+speed(keyPace*aimspeed),'Hold Space, then press ← to strike.');
    }else if(!e.repeat&&e.key.toLowerCase()==='r'&&phase!=='guest')resetView();
    else if(!e.repeat&&e.key.toLowerCase()==='n')next()
  });
  modal.addEventListener('keyup',e=>{if(keyboard&&e.code==='Space'){e.preventDefault();abort()}});
  addEventListener('blur',()=>{sounds.stop();abort()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){sounds.stop();abort()}});

  function positionLabel(P){
    if(flag.hidden)return;
    const [x,y]=P(0,hole.length,world.ground(0,hole.length));
    const side=phase!=='guest'&&turn<.6;
    flag.classList.toggle('side',side);
    const bw=flag.offsetWidth,bh=flag.offsetHeight;
    if(side){
      flag.style.transform='translate3d('+Math.round(Math.max(12,w*.044))+'px,'+Math.round(h*(w<560?.565:.531))+'px,0)';
      return
    }
    // Keep the distance clear of the pace card on the right. When both
    // callouts are on the left, leave room for the rolling speed below.
    const estate=place==='houston';
    const flip=phase!=='guest'&&(x+bw+27>w-12||
      (estate&&w>=560&&x>bw+36&&x+bw+38>w-readout.offsetWidth-w*.045));
    flag.classList.toggle('reverse',flip);
    const left=clamp(flip?x-16-bw:x+16,10,w-bw-10);
    const gap=estate&&flip?Math.min(h*.17,38+1.16*bh):
      hole.id==='whirlpool'&&guides.grid?Math.min(68,.091*h):25;
    const top=clamp(y-bh-gap,8,h-bh-20);
    flag.style.transform='translate3d('+Math.round(left)+'px,'+Math.round(top)+'px,0)';
  }
  function render(frameMs=performance.now()){
    if(!world||!modal.open||book.open)return;
    const guest=phase==='guest',review=phase==='review',end=phase==='result';
    const teaching=phase==='lesson';
    const t=clock-begin,lead=guest?3.05:review?1.08:hit?.lead||0;
    if(phase==='preview'){
      showcase.draw(ctx,w,h,place,images[place],motionPreview?t:30);
      return
    }
    const hitting=guest||review||teaching||phase==='rolling'||phase==='swing';
    const path=hit?.path;
    const elapsed=end?path.duration+1:review?ballTime(path,t-lead):hitting?t-lead:-1;
    if(teaching){
      const step=elapsed>.23?2:t>=1.43?1:0;
      if(step!==lessonStep)lessonPrompt(step);
      const v=t>=2.16?1:0;
      if(v!==pace){pace=v;meter()}
      if(elapsed>path.duration+1.1){endLesson();return}
    }
    if(review) {
      const part=clamp(t/lastFrame());
      scrub.value=String(Math.round(part*1000));scrub.style.setProperty('--elapsed',(part*100)+'%');
      $('seconds').textContent=Math.min(t,lastFrame()).toFixed(1)+' s';
      scrub.setAttribute('aria-valuetext',Math.round(100*part)+' percent')
    }
    if(hitting&&elapsed>=0&&!clicked&&!paused){clicked=true;sounds.strike(hit.speed??path.speed/1.56)}
    if(hitting&&!paused)while(impactIndex<path.events.length&&path.events[impactIndex].t<=elapsed){
      const cue=path.events[impactIndex++];sounds.impact(cue.kind,cue.strength)
    }
    if(hitting&&path.made&&elapsed>=path.duration&&!clinked&&!paused){sounds.sink();clinked=true}
    if(phase==='swing'&&elapsed>=0){phase=modal.dataset.phase='rolling'}
    if(hitting&&!teaching&&elapsed>path.duration+(guest?1.42:review?.99:.48)){
      if(guest){resetView();if(!readyWorld)resize(true);settle()}
      else finish();
      return;
    }
    const ball=path?sample(path,Math.max(0,elapsed)):zero;
    if(hitting)sounds.roll(!paused&&!overlay()&&elapsed>=0&&elapsed<path.duration&&Math.abs(ball.z)<.00045?ball.v:0);
    const drop=path?.made?ease(0,.15,elapsed-path.duration):0;
    const edit=phase==='edit';
    const drift=still.matches||edit?0:guest?.45:1;
    const gaze={x:head.x+drift*Math.sin(clock*.91)*1.56,y:head.y+drift*Math.sin(clock*1.64)*1.1,roll:head.roll+drift*Math.sin(clock*.84)*.0014};
    let P;
    if(guest||edit)P=world.frame(ctx,gaze,0,[0,0]);
    else {
      if(phase==='read')turn=still.matches?1:fromTurn+(1-fromTurn)*ease(.02,.78,t);
      else if(phase==='ready')turn=still.matches?0:fromTurn*(1-ease(0,.64,t));
      else if(hitting||end){
        const lookAt=clamp(Math.atan2(Math.max(0,ball.y-.18),1.35)/Math.atan2(hole.length-.24,1.35));
        // Lift the gaze a little as a short ball comes to rest.
        const lift=clamp((Math.atan2(Math.max(0,ball.y),1.35)+.22)/(Math.atan2(hole.length-.19,1.35)-.10),0,.82);
        const stop=Math.max(lookAt,lift);
        turn=still.matches?(end?stop:ball.y>.43*hole.length?1:0):lookAt+(stop-lookAt)*ease(-.18,.46,elapsed-path.duration);
      }
      world.eye??=stance(w,h,images[place],place,hole,world.ground,world.sun);
    }
    const s={w,h,ground:world.ground,sun:world.sun,time:still.matches?0:clock,angle,travel,side:0,opacity:1,guest,
      guide,guides,edit,sideOn:!guest&&!edit&&turn<.50,hole,ideal,path:elapsed>=0?path:null,elapsed,review:review||end,opponent:mode==='friend'?opponent:null,
      made:path?.made&&elapsed>=path.duration,done:elapsed-(path?.duration||0)};
    if(review&&elapsed<0&&hit.samples){
      const samples=hit.samples,ms=samples.at(-1).ms*t/lead;
      const j=Math.max(1,samples.findIndex(p=>p.ms>=ms));
      const a=samples[j-1],b=samples[j],u=clamp((ms-a.ms)/Math.max(1,b.ms-a.ms));
      s.travel=a.travel+u*(b.travel-a.travel);
      s.angle=a.angle+u*(b.angle-a.angle);
    }
    if(teaching){
      s.guide=true;s.guides={...guides,aim:true,path:true};
      if(elapsed<0){
        travel=-.009-.231*ease(.34,1.35,t)+.24*clamp((t-2.16)/(lead-2.16));s.travel=travel;
        s.noGhost=true
      }
    }
    if(hitting&&!(review&&hit.samples&&elapsed<0)){
      if(elapsed<0){
        if(review||guest){
          let b=t/lead;
          if(guest)b=clamp((t-1.94)/1.11);
          s.travel=-.045-.209*ease(.08,.68,b)+.254*ease(.68,1,b)
        }else if(!teaching)s.travel=hit.start*(hit.coastMm?remaining(t/lead):1-(t/lead)**1.5)
      }else{
        const v=hit.speed??path.speed/1.56,through=clamp(.168*v,.058,.285);
        s.travel=through*(1-Math.exp(-elapsed*v/through))-.48*through*ease(.48,1.28,elapsed)
      }
    }
    if(!guest&&!edit){
      const free=ease(.025,.31,turn);gaze.x*=free;gaze.roll*=free;
      P=world.eye.draw(ctx,turn,gaze)
    }
    const ref=!edit&&!guest&&turn<.02?calibrate(P,s):null;
    if(ref&&(teaching||guides.swing)&&(['draw','ready'].includes(phase)||teaching&&elapsed<0||phase==='swing'&&hit.coastMm&&elapsed<0)){
      ruler.draw(s,ref,aimspeed,returnLength,frameMs,teaching?t-2.16:null)
    }else ruler.hide();
    props(ctx,P,s);
    if(phase==='edit'){
      golfBall(ctx,P,s,ball,drop);brush.draw(ctx,P,s);
    }else if(guest){
      drawPartner(ctx,P,{...s,x:0,y:0,z:0,time:t,wave:1-ease(1.02,1.47,t),address:ease(1.42,2.12,t)*(1-ease(1.22,2.6,elapsed))});
      golfBall(ctx,P,s,ball,drop);
    }else{
      if(mode==='friend'&&turn>.84){
        const x=-1.18,y=hole.length+.51,z=world.ground(x,y);
        const tabsBottom=q('.vr-tabs').getBoundingClientRect().bottom;
        const safeTop=w/h<1.1?Math.max(tabsBottom,q('.shot-browse').getBoundingClientRect().bottom):tabsBottom;
        drawPartner(ctx,P,{...s,x,y,z,safeTop,wave:end&&hit.path.made?.75:0,address:0,opacity:.88*ease(.84,1,turn),travel:-.05})
      }
      s.opacity=end?0:(1-ease(.24,.51,elapsed))*(1-ease(0,.37,turn));
      if(s.opacity>0)drawBlade(ctx,P,{...s,shadowOnly:true});
      if(turn<.52)drawShoes(ctx,P,{...s,opacity:1-ease(.03,.5,turn)});
      if(s.opacity>0){
        const blade=drawBlade(ctx,P,{...s,noShadow:true});drawHold(ctx,P,s,blade)
      }
      golfBall(ctx,P,s,ball,drop);

    }
    paceView.roll(ctx,P,s,phase,t,turn,still.matches);
    if(hitting&&path.contact&&elapsed>=0){
      const [a,b]=highlight(path);
      drawCupCam(ctx,s,ball,drop,review&&elapsed>=a&&elapsed<b)
    }
    positionLabel(P)
  }
  function tick(now){
    anim=0;if(!modal.open||document.hidden)return;
    const coasting=phase==='swing'&&hit?.coastMm&&clock-begin<hit.lead;
    const dt=clamp((now-prior)/1000,0,coasting?.026:.095);prior=now;
    if(session.opened){anim=requestAnimationFrame(tick);return}
    if(!overlay()&&!paused){
      clock+=dt;
      if(drag?.coast)carry(now);
      if(session.active&&phase==='result')session.tick(clock-begin)
    }
    if(keyboard&&drag){
      travel=-.009-.231*ease(0,.58,clock-begin);
      if(clock-begin<.66)drag.samples.push({ms:Math.max(0,now-drag.start),angle,travel});
    }
    for(const key of ['x','y','roll'])head[key]+=(goal[key]-head[key])*(1-Math.exp(-dt*7.7));
    if(phase==='draw'||phase==='ready'||phase==='lesson'||now-lastPaint>(phase==='result'?29:9)){render(now);lastPaint=now}
    anim=requestAnimationFrame(tick)
  }
  function run(){
    cancelAnimationFrame(anim);
    if(modal.open&&!document.hidden){prior=performance.now();anim=requestAnimationFrame(tick)}
  }
  document.addEventListener('visibilitychange',run);
  modal.addEventListener('close',()=>{cancelAnimationFrame(anim);session.leave();sounds.stop();showcase=null;clearInput();world=guestStage=readyWorld=null;loadCount++;hidePopovers()});
  new ResizeObserver(()=>resize()).observe(canvas);
  return {async open(id,label,recent,choose,current){
    if(modal.open)return;
    if(!await landscape(id))return;
    pick=choose;$('landscape').disabled=!pick;
    mode='solo';round=index=0;last=null;opponent=null;
    const welcome=firstOpen&&!recent&&(!location.hash||location.hash==='#headset');
    if(!welcome)index=1;
    firstOpen=false;
    model=brush=null;keyPace=1;baseHole=welcome?curves.find(h=>h.id==='bowl'):recent?.hole||current||makeNine('visor-0')[0];
    const inspect=welcome&&id==='houston';
    modal.showModal();canvas.focus({preventScroll:true});loadShot(false,welcome&&!inspect);
    if(inspect){turn=fromTurn=1;beginPhase('read');ui();render()}
    if(recent)reviewShot({angle:recent.angle,pace:1,path:roll(recent.angle,1),speed:aimspeed});
    run()
  }}
}
