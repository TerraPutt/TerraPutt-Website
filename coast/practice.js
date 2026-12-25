import {makeNine,roll,targetedSet} from './roll.js';
import {catalog} from './catalog.js';
import {green} from './lawn.js';
import {headsetDemo} from './lens.js';

const icon=(made)=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(made?'M4 12l5.5 5.5L20 6.5':'M6 12h12')+'"/></svg>';
const degrees=n=>n===0?'Straight':Math.abs(n).toFixed(1)+'° '+(n<0?'left':'right');
const two=x=>String(x).padStart(2,'0');
export async function initPractice(root,photos,opening) {
  const get=name=>root.querySelector('[data-role="'+name+'"]');
  const lawn=get('lawn'),aim=get('aim'),button=get('putt'),guide=get('guide'),share=get('copy');
  const outcome=get('outcome'),marks=get('marks'),target=get('target'),live=get('live');
  const stops=[...get('stops').children];
  const slope=get('slope');
  const stage=await green(lawn,photos);
  const shots=new Map(catalog().map(shot=>[shot.id,shot]));
  const features=['pinehurst','plateau','goldenbell','bowl','backstop'];
  const entry=document.createElement('span'),exit=document.createElement('span');
  const paceRow=(name,node)=>{
    const line=document.createElement('span');
    line.append(name,node);
    return line;
  };
  const initial=paceRow('Start',entry),arrival=paceRow('Cup',exit);
  const aimHint=document.createElement('b');
  target.replaceChildren(aimHint,initial,arrival);
  const rate=speed=>speed.toFixed(2)+' m/s';
  let current=stops.find(s=>s.dataset.stop===opening)||stops[0];
  let session=0,focus=null,recentMiss=null;
  const names={left:'Left breaks',right:'Right breaks',double:'Double breaks'};
  const headset=headsetDemo(photos);
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  let holes,hole,index=0,results=[],bestLine,path,clock=0,start=0,tip=false;
  let pointer=null,copyTimer,usedLine=false,assists=0;
  const count=()=>results.reduce((sum,made)=>sum+Number(made),0);
  const phase=()=>root.dataset.phase;
  function settings(){
    const locked=results.length>0||phase()==='rolling';
    root.dataset.place=current.dataset.stop;
    root.dataset.locked=String(locked);
    for(const el of stops){
      el.setAttribute('aria-pressed',String(el===current));
      el.disabled=locked;
    }
    get('reset').hidden=!locked||phase()==='complete';
    get('reset').disabled=get('headset').disabled=phase()==='rolling';
    get('headset').firstElementChild.textContent=recentMiss?'Review my last miss in headset view':'Step onto the green';
    document.getElementById('setting-label').textContent=locked?'Your landscape':'Choose your landscape';
    get('confirm').hidden=true;
  }
  for(const el of stops)el.onclick=()=>{
    if(el===current||phase()!=='ready'||results.length)return;
    current=el;
    load(0);
  };
  get('reset').onclick=()=>{get('confirm').hidden=false;get('cancel').focus({preventScroll:true})};
  get('cancel').onclick=()=>{get('confirm').hidden=true;get('reset').focus({preventScroll:true})};
  get('clear').onclick=()=>{restart();current.focus({preventScroll:true})};
  get('tailor').onclick=()=>{restart(focus);aim.focus({preventScroll:true});lawn.scrollIntoView({block:'center',behavior:still.matches?'instant':'smooth'})};
  get('headset').onclick=()=>headset.open(current.dataset.stop,current.textContent,recentMiss,
    results.length?null:key=>stops.find(el=>el.dataset.stop===key)?.click(),hole);
  function render() {
    stage.draw(+aim.value,tip?bestLine:null,path,clock,phase()==='result'||phase()==='complete');
  }
  function refresh(){
    stage.prepare(hole,index,root.dataset.place);
    render();
  }
  function showGuide(on) {
    tip=on;
    guide.setAttribute('aria-pressed',String(tip));
    guide.lastElementChild.textContent=tip?'Hide guide':'Show guide';
    target.hidden=!tip;
    if(tip){
      aimHint.textContent='Aim '+degrees(hole.ideal);
      entry.textContent=rate(bestLine.speed);
      exit.textContent=rate(bestLine.contact?.speed??bestLine.points.at(-1).v);
    }
  }
  function setAim(value) {
    aim.value=String(Math.min(12,Math.max(-12,value)));
    get('angle').textContent=degrees(+aim.value);
    aim.setAttribute('aria-valuetext',degrees(+aim.value));
    render();
  }
  function scorecard() {
    const score=count();
    root.dataset.score=score;
    get('tally').textContent=score+' of 9 made';
    marks.replaceChildren();
    for(let i=0;i<9;i++){
      const slot=document.createElement('li'),made=results[i];
      slot.setAttribute('aria-label',current.textContent+', putt '+(i+1)+(made==null?'':made?', made':', missed'));
      if(made==null){
        slot.textContent=i+1;
        if(index===i)slot.setAttribute('aria-current','true');
      } else {
        slot.dataset.made=made?'yes':'no';
        slot.innerHTML=icon(made);
      }
      marks.append(slot);
    }
  }
  function load(i) {
    pointer=null;usedLine=false;
    index=i;hole=holes[index];path=null;clock=0;
    root.dataset.phase='ready';
    settings();
    lawn.setAttribute('aria-label',current.textContent+'. Drag left or right to aim, or use the aim slider below.');
    root.dataset.hole=index+1;
    get('label').textContent=hole.label;
    get('position').textContent='Putt '+two(index+1)+' / 09   ·   '+Math.round(hole.length/.3048)+' ft';
    bestLine=roll(hole,hole.ideal);
    showGuide(false);
    aim.disabled=guide.disabled=button.disabled=slope.disabled=false;
    button.firstElementChild.textContent='Putt';
    outcome.hidden=true;aim.closest('.nine-aim').hidden=false;
    share.hidden=get('fallback').hidden=true;
    scorecard();
    stage.prepare(hole,index,root.dataset.place);
    setAim(0);
    live.textContent=current.textContent+'. Putt '+(index+1)+' of 9. '+hole.label+'. Aim straight.';
  }
  function restart(training=null){
    const seed='session-'+(++session);
    holes=training?targetedSet(seed,training):makeNine(seed);
    if(!training){
      // Alternate named contours with generated breaks. The training
      // follow-up still gives the player five variants of a missed break.
      const feature=features[(session-1)%features.length];
      for(const [slot,id] of [[1,'crater'],[2,feature],[4,'whirlpool'],[6,'terraces'],[8,'serpentine']]){
        holes[slot]=shots.get(id);
      }
    }
    results=[];assists=0;recentMiss=null;
    get('set').textContent=training?names[training]+' focus':'Mixed practice';
    get('follow').hidden=true;
    clearTimeout(copyTimer);
    share.lastElementChild.textContent='Copy scorecard';
    load(0);
  }
  function recommend(){
    const stats=Object.keys(names).map(key=>{
      const all=holes.filter(h=>h.category===key).length;
      const missed=results.filter((m,i)=>!m&&holes[i].category===key).length;
      return {key,all,missed};
    });
    const top=stats.sort((a,b)=>b.missed-a.missed||b.missed/b.all-a.missed/a.all)[0];
    focus=top.missed?top.key:'double';
    const note=top.missed?'You missed '+top.missed+' of '+top.all+' '+names[focus].toLowerCase()+'.':
      count()===9?'You made all nine.':'You made '+count()+' of nine.';
    get('lesson').textContent=note+' Try a fresh set with five '+names[focus].toLowerCase()+'.';
    get('follow').hidden=false;
  }
  function finish(){
    const complete=index===8;
    root.dataset.phase=complete?'complete':'result';
    results.push(path.made);scorecard();
    if(!path.made)recentMiss={hole,index,path,angle:+aim.value};
    if(complete)recommend();
    settings();
    if(usedLine)assists++;
    get('assists').textContent=assists===0?'No guides used':assists+' guided putt'+(assists===1?'':'s');
    const kind=path.contact?.kind;
    const across=Math.abs(path.side)>Math.abs(path.long)*.78;
    const inches=Math.max(1,Math.round(Math.abs(across?path.side:path.long)/.0254));
    const side=across?(path.side<0?'left':'right'):(path.long<0?'short':'long');
    const message=path.made?(kind==='rattle'?'Rattled in!':'Holed!'):
      kind==='lip'?'Lip-out':kind==='skip'?'Skipped over':inches+' in '+side;
    const detail=complete?message+' · Round complete':'Suggested aim '+degrees(hole.ideal);
    outcome.firstElementChild.textContent=complete?count()+' of 9 made':message;
    outcome.lastElementChild.textContent=detail;
    outcome.hidden=false;aim.closest('.nine-aim').hidden=true;
    button.firstElementChild.textContent=complete?'Play again':'Next putt';
    guide.disabled=slope.disabled=false;
    button.removeAttribute('aria-disabled');
    share.hidden=!complete;
    live.textContent=message+'. '+count()+' of 9 made. '+(complete?'Round complete.':'Suggested aim '+degrees(hole.ideal)+'.');
    render();
  }
  function frame(now) {
    const {duration,contact}=path;
    clock=still.matches?duration+.25:Math.max(0,(now-start)*.001*1.33);
    // Briefly slow the picture around a rim collision. The recorded path
    // and the speed display continue to use physical time.
    if(!still.matches&&contact&&contact.kind!=='drop'){
      const from=Math.max(0,contact.t-.065);
      const span=Math.min(duration,contact.end+.11)-from;
      const ratio=1.33/.42;
      clock-=(ratio-1)*Math.min(span,Math.max(0,clock-from)/ratio);
    }
    if(clock>=duration+(path.made?.19:0))return finish();
    render();requestAnimationFrame(frame);
  }
  button.onclick=()=>{
    if(phase()==='result')return load(index+1);
    if(phase()==='complete')return restart();
    if(phase()!=='ready')return;
    stage.settle();
    path=roll(hole,+aim.value);
    root.dataset.phase='rolling';
    settings();
    aim.disabled=guide.disabled=slope.disabled=true;
    // Retain keyboard focus through the roll. The phase guard blocks extra strokes.
    button.setAttribute('aria-disabled','true');
    pointer=null;
    button.firstElementChild.textContent='Rolling…';
    showGuide(false);
    start=performance.now();
    requestAnimationFrame(frame);
  };
  slope.onclick=()=>{
    if(phase()==='rolling')return;
    if(stage.playing())stage.settle();
    else stage.replay();
  };
  guide.onclick=()=>{
    stage.settle();
    showGuide(!tip);render();
    if(tip && phase()==='ready')usedLine=true;
    live.textContent=tip?'Suggested aim '+degrees(hole.ideal)+'. Ball speed '+entry.textContent+' at launch, '+exit.textContent+' at the cup.':'Guide hidden.';
  };
  aim.oninput=()=>{stage.settle();setAim(+aim.value)};
  lawn.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||phase()!=='ready')return;
    stage.settle();
    lawn.setPointerCapture(e.pointerId);
    pointer={id:e.pointerId,initial:+aim.value,x:e.clientX};
  };
  lawn.onpointermove=e=>{
    if(e.pointerId!==pointer?.id||phase()!=='ready')return;
    setAim(pointer.initial+38*(e.clientX-pointer.x)/lawn.clientWidth);
  };
  lawn.onlostpointercapture=()=>{pointer=null};
  share.onclick=async()=>{
    const summary='TerraPutt | '+current.textContent+' | '+get('set').textContent+'   '+results.map(m=>m?'\u2713':'\u2013').join('')+'   '+count()+'/9 | '+get('assists').textContent;
    try {
      await navigator.clipboard.writeText(summary);
      share.lastElementChild.textContent='Scorecard copied';
      clearTimeout(copyTimer);
      copyTimer=setTimeout(()=>share.lastElementChild.textContent='Copy scorecard',2500);
    } catch {
      const field=get('fallback');field.value=summary;field.hidden=false;
      field.focus();field.select();live.textContent='Scorecard ready to copy.';
    }
  };
  restart();
  new ResizeObserver(refresh).observe(lawn);
  if(location.hash==='#headset'||(!location.hash&&window.tpOpenHeadset)){
    stops.find(el=>el.dataset.stop==='houston')?.click();
    get('headset').click();
  }
}
