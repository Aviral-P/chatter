export type AppSound = "sent" | "reaction" | "notification";

let audioContext: AudioContext | null = null;

function context() {
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextCtor) return null;
  audioContext ??= new AudioContextCtor();
  if (audioContext.state === "suspended") void audioContext.resume();
  return audioContext;
}

export function playAppSound(kind: AppSound, volume = 0.22) {
  if (typeof window === "undefined") return;
  const ctx = context();
  if (!ctx) return;

  const patterns: Record<AppSound, Array<{ frequency: number; at: number; duration: number; type: OscillatorType }>> = {
    sent: [{ frequency: 660, at: 0, duration: 0.075, type: "sine" }, { frequency: 880, at: 0.055, duration: 0.095, type: "sine" }],
    reaction: [{ frequency: 523.25, at: 0, duration: 0.09, type: "triangle" }, { frequency: 659.25, at: 0.07, duration: 0.12, type: "triangle" }],
    notification: [{ frequency: 740, at: 0, duration: 0.12, type: "sine" }, { frequency: 587.33, at: 0.13, duration: 0.17, type: "sine" }]
  };

  const now = ctx.currentTime;
  for (const note of patterns[kind]) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = note.type;
    oscillator.frequency.setValueAtTime(note.frequency, now + note.at);
    gain.gain.setValueAtTime(0.0001, now + note.at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume), now + note.at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + note.at + note.duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now + note.at);
    oscillator.stop(now + note.at + note.duration + 0.02);
  }
}
