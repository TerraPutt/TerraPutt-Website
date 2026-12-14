// Start the soundscape only from the visitor's sound control.
const rate = 22050;
const random = (lo, hi) => lo + Math.random() * (hi - lo);
const tau = 2 * Math.PI;

function landscape(ctx) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  // Different playback speeds keep the wind, needles and shore out of sync.
  const noise = ctx.createBuffer(2, 5 * rate, rate);
  for (let ch = 0; ch < 2; ch++) {
    const samples = noise.getChannelData(ch);
    for (let i = 0; i < samples.length; i++) samples[i] = random(-1, 1);
  }
  function layer(speed, low, high, volume) {
    const source = ctx.createBufferSource();
    const bottom = ctx.createBiquadFilter();
    const top = ctx.createBiquadFilter();
    const level = ctx.createGain();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = speed;
    bottom.type = 'highpass';
    bottom.frequency.value = low;
    top.frequency.value = high;
    level.gain.value = volume;
    source.connect(bottom).connect(top).connect(level).connect(master);
    source.start(0, random(0, 5));
    return { gain: level.gain, cutoff: top.frequency };
  }

  const wind = layer(0.91, 85, 320, 0.105);
  const pines = layer(1.13, 800, 3400, 0.006);
  const water = layer(0.78, 330, 1200, 0.009);
  let gust = 0, wave = 0, bird = random(4, 9);

  // Use the audio clock so that tab suspension freezes the entire scene.
  function schedule() {
    const ahead = ctx.currentTime + 1;
    if (gust < ahead) {
      gust = Math.max(gust, ctx.currentTime) + random(2.5, 6);
      const strength = Math.random();
      wind.gain.linearRampToValueAtTime(0.08 + 0.05 * strength, gust);
      wind.cutoff.linearRampToValueAtTime(250 + 220 * strength, gust);
      pines.gain.linearRampToValueAtTime(0.004 + 0.011 * strength, gust + 0.45);
    }
    if (wave < ahead) {
      const start = Math.max(wave, ctx.currentTime);
      const crest = start + random(0.28, 0.7);
      water.gain.setValueAtTime(0.009, start);
      water.gain.linearRampToValueAtTime(random(0.026, 0.045), crest);
      water.gain.exponentialRampToValueAtTime(0.009, crest + 1.3);
      water.cutoff.linearRampToValueAtTime(random(1150, 2200), crest);
      water.cutoff.exponentialRampToValueAtTime(680, crest + 1.25);
      wave = crest + random(1.4, 3.2);
    }
    if (bird < ahead) {
      const call = ctx.createBufferSource();
      call.buffer = birdsong(ctx);
      call.connect(master);
      call.start(bird);
      bird = ahead + random(14, 32);
    }
  }
  return { ctx, volume: master.gain, schedule };
}

// A short phrase with pitch bends, flutter, and a quieter reflection across
// the water. Render only when needed, without keeping oscillators running.
function birdsong(ctx) {
  const buffer = ctx.createBuffer(2, 2 * rate, rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const pan = random(0.18, 0.82);
  const pitch = random(1900, 2750);
  const notes = Math.floor(random(2, 5));
  let start = 0;
  for (let n = 0; n < notes; n++) {
    const length = Math.floor(rate * random(0.09, 0.22));
    const base = pitch * random(0.88, 1.12);
    const bend = random(-0.34, 0.32);
    const level = random(0.0035, 0.006);
    let phase = 0;
    for (let i = 0; i < length; i++) {
      const x = i / length;
      const arch = Math.sin(Math.PI * x);
      const flutter = Math.sin(31 * x);
      phase += tau * base / rate * (1 + bend * x + arch * 0.22 + flutter * 0.016);
      const sample = level * arch * (1 + flutter * 0.18) *
        (Math.sin(phase) + 0.09 * Math.sin(2 * phase));
      left[start + i] += sample * Math.sqrt(1 - pan);
      right[start + i] += sample * Math.sqrt(pan);
      left[start + i + 2850] += sample * 0.11;
      right[start + i + 3070] += sample * 0.1;
    }
    start += length + Math.floor(rate * random(0.035, 0.17));
  }
  return buffer;
}

let scene, scheduler, sleepTimer;
let enabled = false;

async function sync() {
  clearTimeout(sleepTimer);
  clearInterval(scheduler);
  const { ctx, volume, schedule } = scene;
  if (document.hidden) {
    volume.value = 0;
    await ctx.suspend();
  } else if (!enabled) {
    volume.setTargetAtTime(0, ctx.currentTime, 0.045);
    sleepTimer = setTimeout(() => ctx.suspend().catch(() => {}), 340);
  } else {
    // A blocked mobile audio session may leave resume() pending indefinitely.
    let timeout;
    try {
      await Promise.race([
        ctx.resume(),
        new Promise(resolve => { timeout = setTimeout(resolve, 2000); })
      ]);
    } finally {
      clearTimeout(timeout);
    }
    if (!enabled || document.hidden) return;
    if (ctx.state !== 'running') {
      enabled = false;
      ctx.suspend().catch(() => {});
      return;
    }
    volume.setTargetAtTime(1, ctx.currentTime, 0.35);
    schedule();
    clearInterval(scheduler);
    scheduler = setInterval(schedule, 750);
  }
}

export async function setSound(on) {
  enabled = Boolean(on);
  try {
    if (enabled && !scene) {
      const Context = window.AudioContext || window.webkitAudioContext;
      scene = landscape(new Context());
      document.addEventListener('visibilitychange', () => sync().catch(() => {}));
    }
    if (scene) await sync();
    return enabled;
  } catch {
    enabled = false;
    return false;
  }
}
