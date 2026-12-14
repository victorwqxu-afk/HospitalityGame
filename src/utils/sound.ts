const MUTE_KEY = 'xwg_hotel_sfx_muted_v1';

let audioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (isMuted()) return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      cachedMuted = window.localStorage.getItem(MUTE_KEY) === '1';
      return cachedMuted;
    }
  } catch {
    // Ignore storage errors
  }
  cachedMuted = false;
  return false;
}

export function setMuted(muted: boolean): boolean {
  cachedMuted = muted;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    }
  } catch {
    // Ignore storage errors
  }
  return cachedMuted;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.05,
  delaySec = 0,
): void {
  const ctx = getContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // Silently ignore Web Audio playback errors in restricted environments
  }
}

export function playTick(): void {
  playTone(620, 0.045, 'triangle', 0.028);
}

export function playOpenBusiness(): void {
  playTone(523.25, 0.14, 'triangle', 0.05, 0);
  playTone(659.25, 0.18, 'triangle', 0.05, 0.08);
}

export function playRoomPop(index: number): void {
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  const freq = scale[index % scale.length];
  playTone(freq, 0.08, 'sine', 0.025);
}

export function playCashResult(isProfit: boolean): void {
  if (isProfit) {
    playTone(523.25, 0.14, 'triangle', 0.045, 0);
    playTone(659.25, 0.16, 'triangle', 0.045, 0.07);
    playTone(783.99, 0.24, 'sine', 0.05, 0.14);
  } else {
    playTone(220, 0.16, 'sawtooth', 0.028, 0);
    playTone(174.61, 0.22, 'triangle', 0.035, 0.1);
  }
}

export function playUpgradeBuilt(): void {
  playTone(587.33, 0.1, 'triangle', 0.04, 0);
  playTone(739.99, 0.1, 'triangle', 0.04, 0.06);
  playTone(880.0, 0.12, 'triangle', 0.045, 0.12);
  playTone(1174.66, 0.22, 'sine', 0.05, 0.18);
}

export function playAlert(): void {
  playTone(740, 0.09, 'square', 0.022, 0);
  playTone(587.33, 0.13, 'square', 0.022, 0.11);
}
