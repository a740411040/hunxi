(() => {
  'use strict';
  const cache = new WeakMap();
  const handled = new Set(['light', 'heavy', 'swing', 'bossHit', 'playerHit', 'roll', 'footstep']);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const materials = [
    { f: 235, r: [1, 1.431, 2.173], d: .48, g: .030 }, // 铜灯：温暖、短钝
    { f: 510, r: [1, 1.527, 2.319], d: .34, g: .024 }, // 金链：细碎、高而短
    { f: 760, r: [1, 1.417, 2.071], d: .72, g: .018 }, // 晶体：清亮、长尾
    { f: 185, r: [1, 1.389, 2.237], d: .42, g: .032 }  // 龙甲：低沉、宽厚
  ];

  function noiseBuffer(ctx, kind) {
    let buffers = cache.get(ctx);
    if (!buffers) cache.set(ctx, buffers = new Map());
    if (buffers.has(kind)) return buffers.get(kind);
    const data = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const out = data.getChannelData(0);
    let seed = ({ air: 0x51f15eED, cloth: 0x2c9277B5, grit: 0x73a4c921 }[kind] || 1);
    let smooth = 0;
    for (let i = 0; i < out.length; i++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      const white = (seed >>> 0) / 2147483648 - 1;
      if (kind === 'cloth') {
        smooth = smooth * .86 + white * .14;
        out[i] = smooth * 2.4;
      } else {
        out[i] = kind === 'grit' && Math.abs(white) < .55 ? white * .18 : white * .8;
      }
    }
    buffers.set(kind, data);
    return data;
  }

  function makeBus(ctx, x) {
    const input = ctx.createGain();
    input.gain.value = .65;
    let pan = null;
    if (typeof ctx.createStereoPanner === 'function') {
      pan = ctx.createStereoPanner();
      pan.pan.value = Number.isFinite(x) ? clamp((x - 480) / 480, -1, 1) * .8 : 0;
      input.connect(pan); pan.connect(ctx.destination);
    } else input.connect(ctx.destination);
    return { input, pan, n: 0 };
  }

  function envelope(param, at, peak, duration, attack) {
    param.setValueAtTime(.0001, at);
    param.linearRampToValueAtTime(peak, at + Math.min(attack, duration * .45));
    param.exponentialRampToValueAtTime(.0001, at + duration);
  }

  function cleanup(bus, source, nodes) {
    source.onended = () => {
      source.disconnect(); nodes.forEach(node => node.disconnect());
      if (--bus.n === 0) {
        bus.input.disconnect();
        if (bus.pan) bus.pan.disconnect();
      }
    };
  }

  function noise(ctx, bus, o) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noiseBuffer(ctx, o.kind || 'air');
    source.playbackRate.value = o.rate || 1;
    filter.type = o.type || 'bandpass';
    filter.frequency.setValueAtTime(o.freq, o.at);
    if (o.end) filter.frequency.exponentialRampToValueAtTime(o.end, o.at + o.dur);
    filter.Q.value = o.q || .7;
    envelope(gain.gain, o.at, o.gain, o.dur, o.attack || .005);
    source.connect(filter); filter.connect(gain); gain.connect(bus.input);
    cleanup(bus, source, [filter, gain]); bus.n++;
    source.start(o.at, o.offset || 0, o.dur + .03);
    source.stop(o.at + o.dur + .04);
  }

  function tone(ctx, bus, o) {
    const source = ctx.createOscillator(), gain = ctx.createGain();
    source.type = o.type || 'sine';
    source.frequency.setValueAtTime(o.freq, o.at);
    if (o.end) source.frequency.exponentialRampToValueAtTime(o.end, o.at + o.dur);
    envelope(gain.gain, o.at, o.gain, o.dur, o.attack || .003);
    source.connect(gain); gain.connect(bus.input);
    cleanup(bus, source, [gain]); bus.n++;
    source.start(o.at); source.stop(o.at + o.dur + .02);
  }

  function play(ctx, event, stage) {
    if (!ctx || ctx.state !== 'running' || !event || !handled.has(event.type)) return false;
    const t = ctx.currentTime + .004, heavy = !!event.heavy;
    const off = .07 + Math.abs((event.leg ?? event.variant ?? 0) % 7) * .137;
    const bus = makeBus(ctx, event.x);
    const n = o => noise(ctx, bus, { at: t, offset: off, ...o });
    const osc = o => tone(ctx, bus, { at: t, ...o });

    switch (event.type) {
      case 'light':
        n({ dur: .12, gain: .065, freq: 900, end: 3300, q: 1.2, attack: .025 });
        break;
      case 'heavy':
        n({ dur: .27, gain: .10, freq: 650, end: 2800, q: 2.4, attack: .10 });
        n({ at: t + .04, dur: .18, gain: .035, kind: 'grit', freq: 2600, end: 1100, q: 5, attack: .04 });
        break;
      case 'swing': {
        const up = event.variant === 1;
        n({ dur: heavy ? .25 : .15, gain: heavy ? .14 : .09, freq: up ? 700 : heavy ? 1400 : 2600,
          end: up ? 3950 : heavy ? 320 : 540, q: heavy ? 1.8 : 1.1, attack: .012 });
        if (heavy) n({ dur: .18, gain: .045, kind: 'grit', freq: 1800, end: 700, q: 2, attack: .018 });
        break;
      }
      case 'bossHit': {
        const m = materials[clamp(stage | 0, 0, materials.length - 1)];
        n({ dur: heavy ? .068 : .038, gain: heavy ? .36 : .24, type: 'highpass', freq: 4600, end: 1700, q: .8, attack: .001 });
        n({ dur: heavy ? .13 : .065, gain: heavy ? .30 : .16, kind: 'grit', freq: heavy ? 820 : 1500, end: 290, q: 1.4, attack: .002 });
        osc({ dur: heavy ? .23 : .12, gain: heavy ? .27 : .14, freq: heavy ? 137 : 150, end: heavy ? 40 : 65, type: 'triangle', attack: .002 });
        m.r.forEach((ratio, i) => osc({ at: t + .007, dur: m.d * (heavy ? 1 : .63), gain: (heavy ? 1.6 : 1) * m.g / (i + 1),
          freq: m.f * ratio * (heavy ? .85 : 1.13), type: i ? 'sine' : 'triangle', attack: .002 }));
        break;
      }
      case 'playerHit':
        n({ dur: .18, gain: .11, kind: 'grit', freq: 1300, end: 320, q: .8, attack: .002 });
        osc({ dur: .24, gain: .12, freq: 170, end: 58, type: 'triangle' });
        break;
      case 'roll':
        n({ dur: .46, gain: .075, kind: 'cloth', freq: 850, end: 190, q: .65, attack: .035 });
        n({ at: t + .09, dur: .25, gain: .025, kind: 'grit', freq: 1100, end: 450, q: 1.2, attack: .04 });
        break;
      case 'footstep':
        n({ dur: .09, gain: heavy ? .075 : .045, kind: 'grit', freq: heavy ? 700 : 1050, end: 260, q: .9, attack: .002 });
        osc({ dur: .1, gain: heavy ? .055 : .025, freq: heavy ? 95 : 125, end: 55, type: 'sine' });
        break;
    }
    return true;
  }

  globalThis.ArchiveCombatSound = { play };
})();
