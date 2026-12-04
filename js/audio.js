/* 究極大富豪 - 効果音（WebAudio合成） */
(function () {
  const UD = (window.UD = window.UD || {});
  let ctx = null, master = null;
  const SFX = (UD.SFX = { muted: localStorage.getItem('ud_mute') === '1' });
  function ac() {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return null;
      ctx = new A();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    const c = ac(); if (!c || SFX.muted) return;
    const t = c.currentTime + (when || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol, when, f1, f2, q) {
    const c = ac(); if (!c || SFX.muted) return;
    const t = c.currentTime + (when || 0);
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f1 || 2000, t);
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol || 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t);
  }
  SFX.unlock = () => ac();
  SFX.toggle = () => { SFX.muted = !SFX.muted; localStorage.setItem('ud_mute', SFX.muted ? '1' : '0'); return SFX.muted; };
  SFX.play = function (name) {
    if (SFX.muted) return;
    switch (name) {
      case 'card': noise(0.08, 0.35, 0, 3000, 1200, 0.8); tone(180, 0.08, 'triangle', 0.15); break;
      case 'select': tone(880, 0.05, 'square', 0.06); break;
      case 'deal': noise(0.05, 0.2, 0, 4000, 2000, 1); break;
      case 'pass': tone(330, 0.15, 'triangle', 0.15); tone(247, 0.2, 'triangle', 0.12, 0.1); break;
      case 'turn': tone(1046, 0.12, 'sine', 0.15); tone(1318, 0.18, 'sine', 0.12, 0.08); break;
      case 'clear': noise(0.45, 0.25, 0, 800, 6000, 0.6); break;
      case 'cut': noise(0.35, 0.45, 0, 6000, 300, 2); tone(1600, 0.25, 'sawtooth', 0.08, 0, 200); break;
      case 'revolution':
        [0, 0.12, 0.24, 0.36].forEach((w, i) => tone([196, 247, 294, 392][i], 0.6, 'sawtooth', 0.12, w));
        tone(98, 1.2, 'square', 0.15, 0, 49); noise(1.0, 0.2, 0.3, 200, 60, 0.5); break;
      case 'fx': tone(660, 0.12, 'square', 0.1); tone(990, 0.18, 'square', 0.08, 0.08); break;
      case 'finish': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, i * 0.08)); break;
      case 'bad': tone(200, 0.4, 'sawtooth', 0.15, 0, 80); tone(150, 0.5, 'sawtooth', 0.12, 0.15, 60); break;
      case 'bomb': noise(0.8, 0.5, 0, 400, 50, 0.4); tone(80, 0.6, 'sine', 0.3, 0, 30); break;
      case 'fanfare': [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.14, i * 0.13)); break;
      case 'tick': tone(1500, 0.03, 'square', 0.05); break;
    }
  };
})();
