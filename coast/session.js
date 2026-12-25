import {insights} from './insights.js';
import {stroke} from './stroke.js';
const speed=v=>v.toFixed(2)+' m/s';
const number=x=>+x.toFixed(4);
const angle=v=>Math.abs(v)<.05?'On line':Math.abs(v).toFixed(1)+'° '+(v<0?'L':'R');
const cap=(v,a,b)=>Math.max(a,Math.min(b,v));

export function makeSession(modal,$,api){
  const dialog=modal.querySelector('#putts'),progress=modal.querySelector('.rec-progress');
  const title=dialog.querySelector('h2'),record=$('record'),rows=[],hits=[];
  let active=false,base=null,cancels=0,viewing=false,finished=false,replace=false,resetting=false;
  // This private preview uses the ratio of the reference to the median
  // mouse speed. The neutral setting stays available for comparison.
  let preset=.772,gain=matchMedia('(pointer:fine)').matches?preset:1,proposal=null;
  const shortStops=[],stops=[];
  const message=text=>{$('shareStatus').textContent=text};
  const full=()=>rows.length>=5;
  const info=()=>api.state();
  const canContinue=()=>!full()&&rows[0]?.sensitivity===gain&&rows[0]?.assisted===info().assisted;
  function draw(){
    const {mode,phase,canPick}=info();
    const switcher=$('sensitivity');
    switcher.hidden=active||phase!=='ready';
    switcher.firstChild.nodeValue=gain.toFixed(2)+'× ';
    switcher.title='Swing sensitivity. Switch to '+(gain===1?preset:1).toFixed(2)+'×';
    switcher.setAttribute('aria-label','Sensitivity '+gain.toFixed(2)+'×. '+switcher.title);
    $('landscape').disabled=!canPick||active||viewing;
    modal.classList.toggle('recording',active);
    modal.classList.toggle('shot-viewing',viewing);
    progress.hidden=!active;
    record.hidden=active||mode!=='solo'||!['ready','result','preview','review'].includes(phase);
    record.lastElementChild.textContent=rows.length?'My putts ('+rows.length+')':'Record 5 putts';
    if(active){
      $('count').textContent=(rows.length===5?'5 putts recorded':'Recording · '+rows.length+' of 5');
      $('dots').replaceChildren(...Array.from({length:5},(_,i)=>{
        const dot=document.createElement('i');
        if(i<rows.length)dot.dataset.state=rows[i].made?'made':'played';
        return dot
      }));
      $('stopSet').textContent=full()?'Results':'Stop';
    }
  }
  function reset(){
    rows.length=hits.length=shortStops.length=stops.length=0;cancels=0;base=null;
    active=finished=viewing=replace=resetting=false;
  }
  function activate(){
    reset();active=true;
    dialog.close();
    api.begin();base=info();draw()
  }
  function cancel(gap,d){
    if(active&&!full()){
      cancels++;
      if(gap>0)shortStops.push(Math.round(gap*1000));
      stops.push({beforePutt:rows.length+1,backMm:Math.round(d.peak*1000),
        gapMm:Math.round(d.history.at(-1)[1]*1000),avgMps:d.mean||0,returning:d.locked})
    }
  }
  function capture(d,hit){
    if(!active||full()||!d||d.id==null)return;
    finished=false;
    const {hole,target,place}=info();
    const raw=Math.max(0,hit.coastMm?hit.speed:d.mean||0);
    const row={
      putt:rows.length+1,shot:hole.label,landscape:place,input:d.device||'mouse',
      speed:raw,target,paceRatio:raw/target,aim:hit.angle,ideal:hole.ideal,
      back:d.peak,durationMs:Math.round(hit.samples.at(-1).ms),coastMm:hit.coastMm||0,
      contact:d.release||'through',coastMs:Math.round(hit.lead*1000),
      sensitivity:gain,assisted:!!hit.assisted,made:hit.path.made,
      missM:hit.path.miss,lateralM:hit.path.side,beyondCupM:hit.path.long,
      launchMps:hit.path.speed,outcome:api.outcome(hit.path)
    };
    rows.push(row);hits.push(hit);draw()
  }
  function finish(){
    active=false;finished=false;draw();api.update();
    if(rows.length)open();
    else api.focus()
  }
  function onResult(hit){
    if(active&&hits.at(-1)===hit)finished=true;
    if(viewing){viewing=false;draw();open()}
  }
  function tick(t){
    if(!active||!finished||dialog.open||t<1.32)return;
    finished=false;
    if(full())finish();else api.retry()
  }
  // Use exactly the original launch line and the same physics. A proposed
  // gain must improve the recorded set before we offer it to the player.
  function fit(){
    const r=insights(rows);
    const initial=rows[0]?.sensitivity??gain;
    const adjusted=+cap(initial*r.scale,.65,1.5).toFixed(3);
    if(!r.eligible||rows.some(s=>s.sensitivity!==initial||s.assisted!==rows[0].assisted)||Math.abs(adjusted-initial)<.02)return {r};
    const paths=rows.map(s=>{
      const p=api.response(s.paceRatio*adjusted/initial,s.assisted,base.lo,base.hi);
      return stroke(base.hole,s.aim,p*(base.hole.targetPace||1))
    });
    const count=paths.filter(p=>p.made).length,made=rows.filter(s=>s.made).length;
    const mean=paths.reduce((s,p)=>s+p.miss,0)/rows.length;
    const recorded=rows.reduce((s,p)=>s+p.missM,0)/rows.length;
    if(count<made||mean>=recorded-.01&&count<=made)return {r};
    const improvement=count>made?'Replaying those swings predicts '+count+' makes instead of '+made+'.':
      'Replay predicts an average finish '+Math.max(1,Math.round((recorded-mean)/.0254))+' in closer.';
    return {r,adjusted,improvement}
  }
  function rowButton(s,i){
    const el=document.createElement('button');
    el.className='rec-columns';el.dataset.play=String(i);
    el.setAttribute('aria-label','Replay putt '+(i+1)+', '+s.outcome);
    el.innerHTML='<span><svg aria-hidden="true"><use href="#play"/></svg></span><span></span><span></span><span></span>';
    const [name,pace,aim,result]=el.children;
    name.append(String(i+1));
    pace.textContent=s.speed.toFixed(2);
    pace.style.setProperty('--pace',100*cap(.5+(s.paceRatio-1)*.82,.02,.98)+'%');
    aim.textContent=angle(s.aim-s.ideal);
    result.textContent=s.outcome;
    if(s.made)result.className='holed';
    el.onclick=()=>{viewing=true;dialog.close();api.review(base,hits[i]);draw()};
    return el
  }
  function recap(){
    const {r,adjusted,improvement}=fit();
    proposal=adjusted;
    const made=rows.filter(s=>s.made).length;
    $('setKicker').textContent=base.hole.label+'  /  '+made+' of '+rows.length+' holed';
    title.textContent=rows.length<3?'Your putts':r.headline;
    const suggested=proposal!=null&&Math.abs(gain-proposal)>.001;
    $('advice').textContent=rows.length<3?'Select a putt to watch it again. Three or more swings give a better read on your pace.':
      r.eligible&&!suggested?(proposal?'Your pace setting is active. Try the same putt again.':'Try a steady return at the speed of the mint bar.'):r.advice;
    $('rows').replaceChildren(...rows.map(rowButton));
    const carried=rows.filter(s=>s.coastMm>0).length;
    $('bench').textContent='Target '+speed(rows[0].target)+'   ·   Tap to replay'+(carried?'   ·   '+carried+' coasted':'')+(shortStops.length?'   ·   '+shortStops.length+' stopped short':'')+(cancels>shortStops.length?'   ·   '+(cancels-shortStops.length)+' canceled':'');
    $('fitArea').hidden=!suggested;
    if(suggested){
      $('fitDetails').textContent=improvement+' Your aim stays the same.';
      $('useFit').textContent='Try '+proposal.toFixed(2)+'× sensitivity';
    }
    $('resumeSet').firstChild.nodeValue=(canContinue()?'Continue recording':'Keep practicing')+' ';
    $('clearSet').textContent='Clear';
    message('Save the traces as JSON or copy a short summary to share.');
  }
  function open(){
    if(dialog.open)return;
    api.hide();
    resetting=replace=false;
    $('copyText').hidden=true;
    $('introSet').hidden=!!rows.length;
    $('recap').hidden=!rows.length;
    $('resetFit').hidden=gain===1;
    const {hole,target}=info();
    if(rows.length)recap();
    else{
      $('setKicker').textContent='TerraPutt   /   Personal practice';
      title.textContent='Find your pace.';
      $('lieName').textContent=hole.label;
      $('lieDesc').textContent=Math.round(hole.length/.3048)+' ft   ·   Target '+speed(target)
    }
    dialog.showModal();dialog.scrollTop=0;
  }
  function pack(){
    return {format:'TerraPutt shots 1',units:{speed:'m/s',angle:'degrees, positive right',back:'m',
      trace:['elapsed ms','putter travel mm behind ball','aim degrees'],roll:['elapsed ms','lateral mm','forward mm'],
      liftMm:['elapsed ms','height above turf mm'],cupContact:'SI units, relative to ball launch'},
      canceled:cancels,stoppedShortMm:shortStops,canceledSwings:stops,shots:rows.map((s,i)=>{
        const hit=hits[i],points=hit.path.points;
        return {...s,cupContact:hit.path.contact,impacts:hit.path.events,
          liftMm:points.filter(p=>Math.abs(p.z)>.0001).map(p=>[Math.round(p.t*1000),number(p.z*1000)]),
          trace:hit.samples.map(p=>[Math.round(p.ms),Math.round(-p.travel*1000),number(p.angle)]),
          roll:points.filter((p,i)=>i%5===0||i===points.length-1).map(p=>[Math.round(p.t*1000),Math.round(p.x*1000),Math.round(p.y*1000)])}
      })}
  }
  function summary(){
    return ['TerraPutt / '+rows[0].shot+' / '+rows[0].landscape+' / '+rows[0].input,
      'Target '+speed(rows[0].target)+', sensitivity '+rows[0].sensitivity.toFixed(3)+'x, canceled '+cancels+(shortStops.length?', stopped short by '+shortStops.join(', ')+' mm':''),
      ...rows.map(s=>s.putt+'. '+speed(s.speed)+' | '+angle(s.aim-s.ideal)+' | back '+Math.round(s.back*100)+' cm | '+s.outcome+(s.assisted?' | assisted':'')+(s.coastMm?' | coasted '+Math.round(s.coastMm)+' mm ('+s.contact+')':'')),
      ...stops.filter(s=>s.returning).map(s=>'Before '+s.beforePutt+' | stopped '+s.gapMm+' mm short from '+s.backMm+' mm at '+speed(s.avgMps))].join('\n')
  }
  $('sensitivity').onclick=()=>{
    if(active||info().phase!=='ready')return;
    gain=gain===1?preset:1;api.adjust(gain);draw()
  };
  record.onclick=open;
  $('startSet').onclick=activate;
  $('dismissSet').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{if(modal.open)api.focus()});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  $('stopSet').onclick=()=>{if(active){api.abort();finish()}};
  $('clearSet').onclick=()=>{
    if(!replace){replace=true;$('clearSet').textContent='Confirm clear';message('Clear the recordings from this tab? Your control setting will stay.');return}
    reset();draw();dialog.close();api.retry()
  };
  $('resumeSet').onclick=()=>{
    dialog.close();
    if(canContinue()){active=true;finished=false;api.begin(base);draw()}
    else api.retry()
  };
  $('useFit').onclick=()=>{
    if(proposal==null)return;
    gain=proposal;if(gain!==1)preset=gain;dialog.close();api.adjust(gain,base);draw()
  };
  $('resetFit').onclick=()=>{gain=1;dialog.close();api.adjust(gain);draw()};
  $('saveSet').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(pack(),(k,v)=>typeof v==='number'?number(v):v,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='TerraPutt-Shots.json';
    dialog.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    message('Attach TerraPutt-Shots.json in chat for a closer look. If the download is blocked, copy the summary.')
  };
  $('copySet').onclick=async()=>{
    const text=summary();
    try{await navigator.clipboard.writeText(text);message('Summary copied. Paste it into the chat when ready.')}
    catch{$('copyText').hidden=false;$('copyText').value=text;$('copyText').focus();$('copyText').select();message('Copy this summary and paste it into the chat.')}
  };
  return {draw,open,cancel,capture,onResult,tick,
    get active(){return active},get viewing(){return viewing},get complete(){return full()},
    get gain(){return gain},get opened(){return dialog.open},
    leave(){if(dialog.open)dialog.close();active=viewing=finished=false;draw()},
    stopReview(){viewing=false;draw()}
  }
}
