// Short, irregular impacts excite the blade and cup. Each pair in the
// material model gives a resonance in Hz and its decay time in seconds.
const blade=[[445,.007],[1170,.009],[2380,.012],[3640,.008],[5730,.004]];
const liner=[[287,.014],[613,.018],[1030,.012],[1810,.008],[3160,.004]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

function samples(ctx){
  const hz=ctx.sampleRate;
  let seed=3791;
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1};
  function buffer(length,fill){
    const b=ctx.createBuffer(1,Math.ceil(hz*length),hz),v=b.getChannelData(0);
    fill(v);
    let peak=.0001;
    for(const y of v)peak=Math.max(peak,Math.abs(y));
    for(let i=0;i<v.length;i++)v[i]/=peak;
    return b
  }
  function contact(data,at,level,modes,weight,pitch=1){
    const off=Math.round(at*hz),n=Math.min(data.length-off,Math.round(hz*.095));
    const excitation=new Float32Array(n);
    let low=0;
    for(let i=0;i<n;i++){
      const t=i/hz,u=noise();
      low+=.46*(u-low);
      const edge=Math.min(1,t/.00024);
      excitation[i]=(low+.2*u)*edge*Math.exp(-t/.00125);
      data[off+i]+=level*(.65*low+.07*u)*edge*Math.exp(-t/.0034)
    }
    for(let j=0;j<modes.length;j++){
      const [f,decay]=modes[j],w=2*Math.PI*f*pitch/hz,k=Math.exp(-1/(hz*decay));
      const a=2*k*Math.cos(w),b=k*k,g=Math.sin(w)*.21;
      let m=0,l=0;
      for(let i=0;i<n;i++){
        const y=g*excitation[i]+a*m-b*l;
        l=m;m=y;
        data[off+i]+=level*weight[j]*y
      }
    }
  }
  const tap=buffer(.096,d=>contact(d,0,1,blade,[.78,.67,.83,.54,.27]));
  // A soft catch on the lip, followed by a hollow landing and settling.
  const cup=buffer(.38,d=>{
    const wall=[.28,.55,.9,.64,.31],base=[1,.89,.58,.52,.31];
    contact(d,0,.21,liner,wall,1.09);
    contact(d,.051,.42,liner,wall);
    contact(d,.128,1,liner,base,.91);
    contact(d,.193,.53,liner,wall,1.05);
    contact(d,.239,.32,liner,base,.94);
    contact(d,.274,.13,liner,wall)
  });
  // Short grass brushing the dimples. Filtering noise at two scales
  // gives a soft rumble under the occasional contact with a turf fibre.
  const turf=buffer(1.16,d=>{
    let mid=0,low=0,soft=0,fibre=0,gust=0;
    for(let i=0;i<d.length;i++){
      const u=noise();
      mid+=(u-mid)*.19;low+=(mid-low)*.023;soft+=(mid-low-soft)*.115;
      if(noise()>.982)fibre=noise()*.32;
      fibre*=.951;
      gust+=(noise()-gust)*.0012;
      d[i]=(soft*1.6+mid*fibre)*clamp(1+gust*6,.56,1.55)*Math.min(1,i/128,(d.length-1-i)/128)
    }
  });
  // A glancing brush follows the cut edge. The far lip gives a shorter,
  // sharper knock. Neither plays the hollow sequence of a holed putt.
  const edge=[[328,.009],[672,.011],[1225,.006],[2540,.004]];
  const lip=buffer(.12,d=>{
    contact(d,0,.43,edge,[.9,.51,.31,.09]);
    let mid=0,soft=0,low=0;
    const a=1-Math.exp(-11200/hz),b=1-Math.exp(-1950/hz);
    for(let i=0;i<d.length;i++){
      const t=i/hz;
      mid+=a*(noise()-mid);soft+=a*(mid-soft);low+=b*(soft-low);
      d[i]+=(soft-low)*.56*Math.min(t/.008,1)*Math.exp(-t/.035)*(1-t/.12)
    }
  });
  const skip=buffer(.096,d=>contact(d,0,1,edge,[.6,.86,.95,.62],1.07));
  // Short grass damps high frequencies on landing. Each bounce is
  // triggered by a separate contact in the simulated trajectory.
  const bounce=buffer(.096,d=>{
    contact(d,0,1,[[183,.009],[389,.006],[758,.004]],[1,.69,.29]);
    const a=1-Math.exp(-7500/hz);
    let low=0;
    for(let i=0;i<d.length;i++){
      low+=a*(d[i]-low);d[i]=low
    }
  });
  return {tap,cup,turf,lip,skip,bounce}
}

export function soundscape(){
  let ctx,bank,rolling,active=true;
  const live=new Set();
  function start(){
    if(!active)return;
    try{
      const Context=window.AudioContext||window.webkitAudioContext;
      if(!Context)return;
      ctx??=new Context({latencyHint:'interactive'});
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
      bank??=samples(ctx)
    }catch{} // A blocked audio context should never prevent a stroke.
  }
  function play(buffer,volume,rate,loop=false){
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;source.loop=loop;
    source.playbackRate.value=rate;gain.gain.value=volume;
    source.connect(gain).connect(ctx.destination);
    const voice={source,gain:gain.gain};
    source.onended=()=>{
      live.delete(voice);if(rolling===voice)rolling=null;
      source.disconnect();gain.disconnect()
    };
    source.start();live.add(voice);
    return voice
  }
  function fade(v){
    if(!v||!live.delete(v))return;
    if(rolling===v)rolling=null;
    const t=ctx.currentTime;
    v.gain.cancelScheduledValues(t);
    v.gain.setTargetAtTime(0,t,.005);
    v.source.stop(t+.032)
  }
  function stop(){live.forEach(fade)}
  const ready=()=>active&&bank&&ctx.state==='running';
  function strike(speed=1.2){
    if(!ready())return;
    fade(rolling);
    const strength=clamp(speed/1.35,0,1.9);
    play(bank.tap,.38*Math.pow(strength,.77),.89+.105*strength)
  }
  function roll(speed=0){
    if(!ready()||speed<.075){fade(rolling);return}
    const v=clamp(speed/2,0,1.65),t=ctx.currentTime;
    const rate=.45+.62*v;
    rolling??=play(bank.turf,0,rate,true);
    rolling.source.playbackRate.setTargetAtTime(rate,t,.03);
    rolling.gain.setTargetAtTime(.023*v,t,.032);
    // Stop safely if the active view is hidden and animation frames cease.
    rolling.source.stop(t+.27)
  }
  function sink(){
    if(!ready())return;
    fade(rolling);play(bank.cup,.34,1)
  }
  function impact(kind,strength=.65){
    if(!ready()||!Number.isFinite(strength)||strength<=0)return;
    const level=kind==='lip' ? .15 : kind==='skip' ? .205 : kind==='bounce' ? .16 : 0;
    if(!level)return;
    const force=Math.min(strength,1);
    play(bank[kind],level*Math.pow(force,.78),.86+.2*force)
  }
  return {start,stop,strike,roll,sink,impact,toggle(on){active=on;if(on)start();else stop()}}
}
