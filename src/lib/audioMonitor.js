// On-device loudness gate for hands-free audio reporting.
// Audio stays in a rolling in-memory buffer. Only when the level stays above
// the threshold for 500 ms do we cut a short clip (a few seconds before and
// after the spike), encode it as 16 kHz mono WAV and hand it to the caller.
// Nothing is sent or stored otherwise.

const CLIP_PRE_S = 3;
const CLIP_POST_S = 5;
const BUFFER_S = 12;
const SUSTAIN_MS = 500;
const COOLDOWN_MS = 20000;
const TARGET_RATE = 16000;

export class AudioMonitor {
  constructor({ onLevel, onTrigger, onState, sensitivity = 0.5 } = {}) {
    this.onLevel = onLevel || (() => {});
    this.onTrigger = onTrigger || (() => {});
    this.onState = onState || (() => {});
    this.setSensitivity(sensitivity);
    this.state = 'off';
  }

  // sensitivity 0..1 maps to a threshold between -18 dBFS (loud only) and -42 dBFS.
  setSensitivity(s) {
    this.thresholdDb = -18 - 24 * Math.max(0, Math.min(1, s));
  }

  setState(s) {
    this.state = s;
    this.onState(s);
  }

  async start() {
    if (this.state !== 'off') return;
    this.setState('starting');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch (err) {
      this.setState('off');
      throw err;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.rate = this.ctx.sampleRate;
    this.ring = new Float32Array(Math.round(this.rate * BUFFER_S));
    this.writePos = 0;
    this.filled = 0;
    this.aboveSince = null;
    this.lastTrigger = 0;
    this.pending = null;

    this.source = this.ctx.createMediaStreamSource(this.stream);
    // ScriptProcessor is deprecated but still the most widely supported option
    // on mobile Safari; it is fine for a 4096-sample level meter.
    this.proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.proc.onaudioprocess = (e) => this.handle(e.inputBuffer.getChannelData(0));
    this.source.connect(this.proc);
    this.proc.connect(this.ctx.destination);
    this.setState('listening');
    this.requestWakeLock();
  }

  async requestWakeLock() {
    try {
      this.wakeLock = await navigator.wakeLock?.request('screen');
    } catch {
      /* not supported or denied: listening still works while the screen is on */
    }
  }

  stop() {
    try {
      this.proc?.disconnect();
      this.source?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
      this.ctx?.close();
      this.wakeLock?.release?.();
    } catch {
      /* already closed */
    }
    this.ring = null;
    this.pending = null;
    this.setState('off');
  }

  handle(samples) {
    if (!this.ring) return;
    for (let i = 0; i < samples.length; i++) {
      this.ring[this.writePos] = samples[i];
      this.writePos = (this.writePos + 1) % this.ring.length;
    }
    this.filled = Math.min(this.ring.length, this.filled + samples.length);

    let sum = 0;
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    const rms = Math.sqrt(sum / samples.length);
    const db = 20 * Math.log10(rms || 1e-8);
    this.onLevel({ db, threshold: this.thresholdDb });

    const now = performance.now();
    if (this.pending) {
      if (now >= this.pending.until) {
        const reason = this.pending.reason;
        this.pending = null;
        this.emitClip(reason);
      }
      return;
    }
    if (this.state !== 'listening') return;
    if (db > this.thresholdDb) {
      this.aboveSince ??= now;
      if (now - this.aboveSince >= SUSTAIN_MS && now - this.lastTrigger > COOLDOWN_MS) {
        this.lastTrigger = now;
        this.aboveSince = null;
        this.pending = { until: now + CLIP_POST_S * 1000, reason: 'loudness' };
        this.setState('capturing');
      }
    } else {
      this.aboveSince = null;
    }
  }

  // Manual trigger (big on-screen button / demo): capture the next few seconds.
  captureNow() {
    if (!this.ring || this.pending) return;
    this.lastTrigger = performance.now();
    this.pending = { until: performance.now() + CLIP_POST_S * 1000, reason: 'manual' };
    this.setState('capturing');
  }

  emitClip(reason) {
    const len = Math.min(this.filled, Math.round(this.rate * (CLIP_PRE_S + CLIP_POST_S)));
    const out = new Float32Array(len);
    let start = (this.writePos - len + this.ring.length) % this.ring.length;
    for (let i = 0; i < len; i++) out[i] = this.ring[(start + i) % this.ring.length];
    const wav = encodeWav(downsample(out, this.rate, TARGET_RATE), TARGET_RATE);
    this.setState('listening');
    this.onTrigger({ wavBase64: wav, seconds: len / this.rate, reason });
  }
}

export function downsample(buf, from, to) {
  if (to >= from) return buf;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(buf.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const s = Math.floor(i * ratio);
    const e = Math.min(buf.length, Math.floor((i + 1) * ratio));
    let acc = 0;
    for (let j = s; j < e; j++) acc += buf[j];
    out[i] = acc / Math.max(1, e - s);
  }
  return out;
}

export function encodeWav(samples, rate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buffer);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return bytesToBase64(new Uint8Array(buffer));
}

export function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  return btoa(bin);
}

// Read an uploaded audio file (demo / testing path) into 16 kHz WAV base64.
export async function fileToWavBase64(file) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    const data = decoded.getChannelData(0).slice(0, decoded.sampleRate * 10);
    return encodeWav(downsample(data, decoded.sampleRate, TARGET_RATE), TARGET_RATE);
  } finally {
    ctx.close();
  }
}
