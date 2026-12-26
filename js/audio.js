// 简单的合成音效（WebAudio），不需要任何音频文件
(function () {
  'use strict';
  const FH = window.FH;
  const A = (FH.Audio = { ctx: null, master: null, muted: false, vol: 0.22 });

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain();
      A.master.gain.value = A.muted ? 0 : A.vol;
      A.master.connect(A.ctx.destination);
    } catch (e) { A.ctx = null; }
  };
  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) A.master.gain.value = m ? 0 : A.vol;
  };

  function tone(type, f0, f1, dur, vol, delay) {
    const c = A.ctx;
    if (!c || A.muted) return;
    const t = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(A.master);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(dur, vol, f0, f1, delay) {
    const c = A.ctx;
    if (!c || A.muted) return;
    const t = c.currentTime + (delay || 0);
    const n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(A.master);
    src.start(t); src.stop(t + dur + 0.03);
  }

  A.play = function (name) {
    if (!A.ctx || A.muted) return;
    switch (name) {
      case 'shoot': noise(0.22, 1.0, 2200, 240); tone('square', 170, 45, 0.14, 0.5); break;
      case 'reload': tone('square', 900, 700, 0.04, 0.25); tone('square', 1200, 1000, 0.05, 0.25, 0.16); break;
      case 'empty': tone('square', 300, 260, 0.05, 0.25); break;
      case 'net': noise(0.3, 0.5, 500, 1800); break;
      case 'catch': tone('sine', 520, 780, 0.12, 0.5); tone('sine', 780, 1040, 0.16, 0.5, 0.1); break;
      case 'hit': tone('sawtooth', 220, 90, 0.1, 0.4); break;
      case 'pickup': tone('sine', 660, 660, 0.06, 0.4); tone('sine', 990, 990, 0.09, 0.4, 0.06); break;
      case 'tame': tone('sine', 523, 523, 0.09, 0.4); tone('sine', 659, 659, 0.09, 0.4, 0.09); tone('sine', 784, 784, 0.16, 0.4, 0.18); break;
      case 'pat': tone('sine', 440, 520, 0.08, 0.3); break;
      case 'feed': tone('triangle', 330, 440, 0.08, 0.4); tone('triangle', 440, 550, 0.1, 0.4, 0.08); break;
      case 'eat': noise(0.07, 0.5, 900, 500); noise(0.07, 0.5, 900, 500, 0.12); noise(0.07, 0.5, 900, 500, 0.24); break;
      case 'sleep': tone('sine', 660, 330, 0.6, 0.35); tone('sine', 440, 220, 0.8, 0.3, 0.5); break;
      case 'dawn': tone('sine', 523, 523, 0.14, 0.3); tone('sine', 659, 659, 0.14, 0.3, 0.14); tone('sine', 784, 784, 0.3, 0.3, 0.28); break;
      case 'howl': tone('sine', 300, 620, 0.5, 0.4); tone('sine', 620, 380, 0.9, 0.4, 0.5); tone('sine', 280, 560, 0.5, 0.25, 0.8); tone('sine', 560, 340, 0.8, 0.25, 1.3); break;
      case 'hurt': tone('square', 140, 60, 0.22, 0.6); noise(0.12, 0.5, 400, 150); break;
      case 'growl': tone('sawtooth', 90, 60, 0.35, 0.45); break;
      case 'error': tone('square', 180, 150, 0.12, 0.25); break;
      case 'dusk': tone('sine', 392, 392, 0.2, 0.3); tone('sine', 311, 311, 0.4, 0.3, 0.22); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => tone('sine', f, f, 0.22, 0.4, i * 0.14)); break;
      case 'over': tone('sawtooth', 220, 55, 1.1, 0.5); break;
      case 'roar': tone('sawtooth', 70, 38, 0.9, 0.6); noise(0.7, 0.5, 300, 90); tone('square', 110, 60, 0.5, 0.3, 0.2); break;
      case 'octoHit': tone('sawtooth', 150, 70, 0.16, 0.5); noise(0.14, 0.45, 900, 300); break;
      case 'gate': tone('square', 140, 90, 0.09, 0.4); noise(0.1, 0.4, 500, 200, 0.05); break;
      case 'crash': noise(0.4, 0.9, 900, 150); tone('sawtooth', 120, 50, 0.3, 0.5); break;
      case 'splash': noise(0.45, 0.7, 1400, 300); tone('sine', 420, 160, 0.25, 0.3); break;
    }
  };
})();
