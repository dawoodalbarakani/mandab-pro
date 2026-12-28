'use client';

export type ScanTone = 'success' | 'warning' | 'error';

const MUTE_STORAGE_KEY = 'mandab_scan_sound_muted';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isScanSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setScanSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

/**
 * Plays a subtle, non-intrusive Web Audio chime for barcode/QR scan feedback
 * and triggers gentle mobile haptics when supported.
 */
export function playScanTone(tone: ScanTone): void {
  if (typeof window === 'undefined') return;

  // Tactile mobile haptic feedback (works independently of audio mute if desired, subtle duration)
  try {
    if ('vibrate' in navigator) {
      if (tone === 'success') navigator.vibrate(30);
      else if (tone === 'warning') navigator.vibrate([35, 40, 35]);
      else navigator.vibrate([50, 35, 50]);
    }
  } catch {
    // Ignore unsupported vibration APIs
  }

  if (isScanSoundMuted()) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const scheduleNote = (
      freqStart: number,
      freqEnd: number,
      startOffset: number,
      duration: number,
      peakGain: number,
      wave: OscillatorType,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, now + startOffset);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(freqEnd, now + startOffset + duration * 0.8);
      }

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(peakGain, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (tone === 'success') {
      // Crisp, warm two-note ascending Fluent chime (A5 -> D6)
      scheduleNote(880, 880, 0, 0.09, 0.075, 'sine');
      scheduleNote(1174.66, 1174.66, 0.075, 0.14, 0.085, 'sine');
    } else if (tone === 'warning') {
      // Subtle two-pulse amber alert tone (D5 -> A4)
      scheduleNote(587.33, 554.37, 0, 0.11, 0.08, 'triangle');
      scheduleNote(440, 415.3, 0.125, 0.16, 0.08, 'triangle');
    } else {
      // Soft low rejection tone
      scheduleNote(280, 220, 0, 0.14, 0.07, 'triangle');
    }
  } catch {
    // Never let audio context issues interrupt scanning workflows
  }
}
