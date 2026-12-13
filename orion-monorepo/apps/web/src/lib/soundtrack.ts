import { create } from "zustand";
import type { HunterRank } from "@orion/types";

/* ═══════════════════════════════════════════════════════════════════
   NEXUS · Trilha sonora viva

   Música gerada na hora com WebAudio (nenhum arquivo de áudio).
   Camadas:
     drone   — duas ondas levemente desafinadas, filtro que respira
     acordes — pad que troca a cada ~9s dentro do modo atual
     caixinha — notas soltas com eco; a densidade sobe com o progresso do dia
   O modo musical acompanha o rank e a hora:
     rank E–D: pentatônica · C–B: dórico · A–S: lídio · SS+: frígio maior
     noite (21h–5h): tudo uma oitava abaixo, mais lento
   Modo foco: só drone grave e acordes longos, sem notas soltas.
   Eventos tocam vinhetas curtas (missão, nível, portão).
═══════════════════════════════════════════════════════════════════ */

export interface Mood {
  rank: HunterRank;
  hour: number;
  /** 0..1 progresso do dia */
  progress: number;
  focus: boolean;
}

const SCALES: Record<string, number[]> = {
  penta: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygdom: [0, 1, 4, 5, 7, 8, 10],
};

function scaleFor(rank: HunterRank): number[] {
  if (rank === "E" || rank === "D") return SCALES.penta!;
  if (rank === "C" || rank === "B") return SCALES.dorian!;
  if (rank === "A" || rank === "S") return SCALES.lydian!;
  return SCALES.phrygdom!;
}

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

class Engine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  delay: DelayNode | null = null;
  droneFilter: BiquadFilterNode | null = null;
  drones: OscillatorNode[] = [];
  timers: number[] = [];
  mood: Mood = { rank: "E", hour: 12, progress: 0, focus: false };
  root = 50; // D3

  start(): void {
    if (this.ctx) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    master.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 3);
    this.master = master;

    // eco com filtro (a "sala")
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const dl = ctx.createBiquadFilter();
    dl.type = "lowpass";
    dl.frequency.value = 2200;
    delay.connect(dl).connect(fb).connect(delay);
    delay.connect(master);
    this.delay = delay;

    // drone
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 420;
    f.Q.value = 2;
    const dg = ctx.createGain();
    dg.gain.value = 0.32;
    f.connect(dg).connect(master);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 180;
    lfo.connect(lfoAmt).connect(f.frequency);
    lfo.start();
    this.droneFilter = f;
    for (const det of [-6, 5]) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.detune.value = det;
      o.connect(f);
      o.start();
      this.drones.push(o);
    }
    this.retune();
    this.loopChords();
    this.loopPlucks();
  }

  stop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setValueAtTime(this.master.gain.value, ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
    window.setTimeout(() => void ctx.close(), 1400);
    this.ctx = null;
    this.master = null;
    this.drones = [];
  }

  setMood(m: Mood): void {
    const changed = m.rank !== this.mood.rank || (m.hour >= 21 || m.hour < 5) !== (this.mood.hour >= 21 || this.mood.hour < 5);
    this.mood = m;
    if (changed) this.retune();
    if (this.droneFilter && this.ctx) this.droneFilter.frequency.setTargetAtTime(m.focus ? 260 : 420, this.ctx.currentTime, 2);
  }

  private night(): boolean {
    return this.mood.hour >= 21 || this.mood.hour < 5;
  }

  private retune(): void {
    if (!this.ctx) return;
    this.root = this.night() ? 38 : 50;
    const [a, b] = this.drones;
    a?.frequency.setTargetAtTime(midi(this.root), this.ctx.currentTime, 1.5);
    b?.frequency.setTargetAtTime(midi(this.root + 7), this.ctx.currentTime, 1.5);
  }

  /** Nota com envelope. */
  private note(freq: number, at: number, dur: number, gain: number, type: OscillatorType, wet = false): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.02 + dur * 0.15, 1.2));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.master);
    if (wet && this.delay) g.connect(this.delay);
    o.start(at);
    o.stop(at + dur + 0.05);
  }

  private loopChords(): void {
    if (!this.ctx) return;
    const sc = scaleFor(this.mood.rank);
    const degree = Math.floor(Math.random() * sc.length);
    const pick = (k: number): number => {
      const i = degree + k;
      return this.root + 12 + sc[i % sc.length]! + 12 * Math.floor(i / sc.length);
    };
    const t = this.ctx.currentTime + 0.05;
    const len = this.mood.focus ? 14 : this.night() ? 12 : 9;
    for (const k of [0, 2, 4]) this.note(midi(pick(k)), t, len, 0.045, "sine");
    this.timers.push(window.setTimeout(() => this.loopChords(), (len - 1.5) * 1000));
  }

  private loopPlucks(): void {
    if (!this.ctx) return;
    const { focus, progress } = this.mood;
    if (!focus) {
      const sc = scaleFor(this.mood.rank);
      const octave = this.root + 24 + (Math.random() < 0.3 ? 12 : 0);
      const n = octave + sc[Math.floor(Math.random() * sc.length)]!;
      this.note(midi(n), this.ctx.currentTime + 0.02, 2.4, 0.05 + progress * 0.03, "sine", true);
    }
    // mais progresso no dia → caixinha mais animada
    const gap = (focus ? 6000 : 4200 - progress * 2600) * (this.night() ? 1.5 : 1) * (0.6 + Math.random() * 0.8);
    this.timers.push(window.setTimeout(() => this.loopPlucks(), gap));
  }

  /** Vinheta curta para eventos. */
  stinger(kind: "quest" | "level" | "gate" | "rank"): void {
    if (!this.ctx) return;
    const sc = scaleFor(this.mood.rank);
    const t = this.ctx.currentTime + 0.03;
    const base = this.root + 24;
    const seq = kind === "quest" ? [0, 2] : kind === "gate" ? [0, 1, 4] : kind === "rank" ? [0, 2, 4, 5, 7, 9] : [0, 2, 4, 7];
    seq.forEach((d, i) => {
      const step = sc[d % sc.length]! + 12 * Math.floor(d / sc.length);
      this.note(midi(base + step), t + i * (kind === "rank" ? 0.11 : 0.09), 1.6, 0.08, kind === "gate" ? "triangle" : "sine", true);
    });
  }
}

const engine = new Engine();

interface SoundStore {
  on: boolean;
  toggle: () => void;
  setMood: (m: Mood) => void;
  stinger: (k: "quest" | "level" | "gate" | "rank") => void;
}

export const useSoundtrack = create<SoundStore>((set, get) => ({
  on: false,
  toggle: () => {
    const on = !get().on;
    if (on) engine.start();
    else engine.stop();
    try { localStorage.setItem("nx-soundtrack", on ? "1" : "0"); } catch { /* sem storage */ }
    set({ on });
  },
  setMood: (m) => engine.setMood(m),
  stinger: (k) => { if (get().on) engine.stinger(k); },
}));

/** O navegador só toca áudio depois de um toque; lembramos a escolha e religamos no 1º toque. */
export function wantsSoundtrack(): boolean {
  try { return localStorage.getItem("nx-soundtrack") === "1"; } catch { return false; }
}
