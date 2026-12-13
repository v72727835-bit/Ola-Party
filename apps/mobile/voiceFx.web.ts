// Voice changer for the browser: a LiveKit audio track processor built from Web Audio nodes.
// Pitch shifting uses the delay-line technique from Chris Wilson's "Jungle" pitch shifter (MIT licence).
import type { AudioProcessorOptions, TrackProcessor, Track } from 'livekit-client';
import type { VoiceFx } from './voiceFxTypes';
export { VOICES } from './voiceFxTypes';
export const voiceFxSupported = true;

const DELAY = 0.1, FADE = 0.05, BUF = 0.1;
function fadeBuffer(ctx: AudioContext) {
  const sr = ctx.sampleRate, l1 = Math.floor(BUF * sr), l2 = Math.floor((BUF - 2 * FADE) * sr), n = l1 + l2;
  const b = ctx.createBuffer(1, n, sr), p = b.getChannelData(0), f = FADE * sr, i2 = l1 - f;
  for (let i = 0; i < l1; i++) p[i] = i < f ? Math.sqrt(i / f) : i >= i2 ? Math.sqrt(1 - (i - i2) / f) : 1;
  return b;
}
function rampBuffer(ctx: AudioContext, up: boolean) {
  const sr = ctx.sampleRate, l1 = Math.floor(BUF * sr), l2 = Math.floor((BUF - 2 * FADE) * sr), n = l1 + l2;
  const b = ctx.createBuffer(1, n, sr), p = b.getChannelData(0);
  for (let i = 0; i < l1; i++) p[i] = up ? (l1 - i) / n : i / l1;
  return b;
}
/** Shifts pitch: amount > 0 is higher (0.3 ≈ a few semitones), < 0 is lower. */
function pitchShifter(ctx: AudioContext, amount: number) {
  const input = ctx.createGain(), output = ctx.createGain();
  const src = (b: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; return s; };
  const down = rampBuffer(ctx, false), upB = rampBuffer(ctx, true), fade = fadeBuffer(ctx);
  const m1 = src(down), m2 = src(down), m3 = src(upB), m4 = src(upB);
  const g = (v: number) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const up = amount > 0;
  const m1g = g(up ? 0 : 1), m2g = g(up ? 0 : 1), m3g = g(up ? 1 : 0), m4g = g(up ? 1 : 0);
  m1.connect(m1g); m2.connect(m2g); m3.connect(m3g); m4.connect(m4g);
  const mg1 = g(.5 * DELAY * Math.abs(amount)), mg2 = g(.5 * DELAY * Math.abs(amount));
  m1g.connect(mg1); m3g.connect(mg1); m2g.connect(mg2); m4g.connect(mg2);
  const d1 = ctx.createDelay(1), d2 = ctx.createDelay(1); mg1.connect(d1.delayTime); mg2.connect(d2.delayTime);
  const f1 = src(fade), f2 = src(fade), x1 = g(0), x2 = g(0); f1.connect(x1.gain); f2.connect(x2.gain);
  input.connect(d1); input.connect(d2); d1.connect(x1); d2.connect(x2); x1.connect(output); x2.connect(output);
  const t = ctx.currentTime + .05, t2 = t + BUF - FADE;
  m1.start(t); m2.start(t2); m3.start(t); m4.start(t2); f1.start(t); f2.start(t2);
  return { input, output, stop: () => [m1, m2, m3, m4, f1, f2].forEach(s => { try { s.stop(); } catch {} }) };
}
function distortion(ctx: AudioContext, k: number) {
  const ws = ctx.createWaveShaper(), n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = (i * 2) / n - 1; c[i] = ((3 + k) * x * 20 * Math.PI / 180) / (Math.PI + k * Math.abs(x)); }
  ws.curve = c; ws.oversample = '4x'; return ws;
}
function ringMod(ctx: AudioContext, hz: number, type: OscillatorType) {
  const carrier = ctx.createOscillator(); carrier.type = type; carrier.frequency.value = hz;
  const vca = ctx.createGain(); vca.gain.value = 0; carrier.connect(vca.gain); carrier.start();
  return { node: vca, stop: () => { try { carrier.stop(); } catch {} } };
}
function reverb(ctx: AudioContext, seconds: number) {
  const len = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  const c = ctx.createConvolver(); c.buffer = b; return c;
}

/** Builds the effect chain between `input` and `output`. Returns a cleanup. */
function build(ctx: AudioContext, fx: VoiceFx, input: AudioNode, output: AudioNode): () => void {
  const stops: (() => void)[] = [];
  const pitch = (a: number, from: AudioNode, to: AudioNode) => { const p = pitchShifter(ctx, a); stops.push(p.stop); from.connect(p.input); p.output.connect(to); };
  switch (fx) {
    case 'female': pitch(.42, input, output); break;
    case 'childish': pitch(.75, input, output); break;
    case 'male': { const lp = ctx.createBiquadFilter(); lp.type = 'lowshelf'; lp.frequency.value = 250; lp.gain.value = 6; pitch(-.35, input, lp); lp.connect(output); break; }
    case 'ethereal': { const dry = ctx.createGain(); dry.gain.value = .55; const wet = ctx.createGain(); wet.gain.value = .9; const rv = reverb(ctx, 3); pitch(.2, input, dry); dry.connect(output); dry.connect(rv); rv.connect(wet); wet.connect(output); break; }
    case 'heavy-metal': { const pre = ctx.createGain(); pre.gain.value = 2.2; const ds = distortion(ctx, 60); const tone = ctx.createBiquadFilter(); tone.type = 'peaking'; tone.frequency.value = 900; tone.gain.value = 8; const post = ctx.createGain(); post.gain.value = .5; pitch(-.18, input, pre); pre.connect(ds); ds.connect(tone); tone.connect(post); post.connect(output); break; }
    case 'machinery': { const r = ringMod(ctx, 55, 'sine'); stops.push(r.stop); const ds = distortion(ctx, 10); input.connect(r.node); r.node.connect(ds); ds.connect(output); break; }
    case 'electric': { const r = ringMod(ctx, 28, 'square'); stops.push(r.stop); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 400; const ds = distortion(ctx, 25); input.connect(hp); hp.connect(r.node); r.node.connect(ds); ds.connect(output); break; }
    default: input.connect(output);
  }
  return () => stops.forEach(s => s());
}

export function makeVoiceProcessor(fx: VoiceFx): TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  let ctx: AudioContext | null = null; let cleanup: (() => void) | null = null; let srcNode: MediaStreamAudioSourceNode | null = null;
  const proc: TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> = {
    name: 'voice-fx-' + fx,
    async init(opts) {
      ctx = opts.audioContext; srcNode = ctx.createMediaStreamSource(new MediaStream([opts.track]));
      const dest = ctx.createMediaStreamDestination(); cleanup = build(ctx, fx, srcNode, dest);
      proc.processedTrack = dest.stream.getAudioTracks()[0];
    },
    async restart(opts) { await proc.destroy(); await proc.init(opts); },
    async destroy() { cleanup?.(); cleanup = null; try { srcNode?.disconnect(); } catch {} srcNode = null; proc.processedTrack?.stop(); proc.processedTrack = undefined; },
  };
  return proc;
}
