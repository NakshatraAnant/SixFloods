import type { GameEvent } from '@game/engine';
import { getSettings } from '../settings.ts';
import { TIER_BEATS } from './pacing.ts';

/** Every sound is made here from noise and simple tones. There are no recordings. */
let context: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (!getSettings().sound || typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume();
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return context;
}

function hiss(options: { from: number; to: number; length: number; volume: number; sharp: number; attack?: number; delay?: number }): void {
  const a = audio();
  if (!a || !noise) return;
  const at = a.currentTime + (options.delay ?? 0);
  const source = a.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = options.sharp;
  filter.frequency.setValueAtTime(options.from, at);
  filter.frequency.exponentialRampToValueAtTime(options.to, at + options.length);
  const gain = a.createGain();
  const attack = options.attack ?? 0.005;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(options.volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + options.length);
  source.connect(filter).connect(gain).connect(a.destination);
  source.start(at);
  source.stop(at + options.length + 0.05);
}

function knock(pitch: number, volume: number, delay = 0): void {
  const a = audio();
  if (!a) return;
  const at = a.currentTime + delay;
  const tone = a.createOscillator();
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(pitch * 1.6, at);
  tone.frequency.exponentialRampToValueAtTime(pitch, at + 0.04);
  const gain = a.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  tone.connect(gain).connect(a.destination);
  tone.start(at);
  tone.stop(at + 0.2);
}

export const sounds = {
  card: () => hiss({ from: 2600, to: 900, length: 0.09, volume: 0.16, sharp: 0.8 }),
  wood: () => {
    knock(190, 0.24);
    hiss({ from: 700, to: 300, length: 0.05, volume: 0.1, sharp: 1.5 });
  },
  water: () => {
    hiss({ from: 260, to: 900, length: 1.1, volume: 0.2, sharp: 0.7, attack: 0.25 });
    hiss({ from: 900, to: 380, length: 1.3, volume: 0.09, sharp: 1.6, attack: 0.35, delay: 0.15 });
  },
  grain: () => {
    for (let i = 0; i < 4; i++) hiss({ from: 5200, to: 3800, length: 0.04, volume: 0.06, sharp: 2.5, delay: i * 0.055 });
  },
};

export function playFor(events: GameEvent[], beat: number): void {
  if (!getSettings().sound) return;
  const has = (...types: GameEvent['type'][]) => events.some((event) => types.includes(event.type));
  if (has('tierResolved')) {
    if (beat === TIER_BEATS.turned) sounds.card();
    if (beat === TIER_BEATS.settled) sounds.water();
    return;
  }
  if (has('floodBegan', 'locked', 'cardTurned', 'commissioned', 'discarded', 'offered', 'pledged')) sounds.card();
  else if (has('settled', 'raised', 'embanked', 'placed', 'slid', 'leveeTook', 'steadingLost')) sounds.wood();
  else if (has('grain', 'gave', 'tithed')) sounds.grain();
  else if (has('silted')) sounds.water();
}
