#!/usr/bin/env node
// Original synthesized audio for The Last Signal.
// Every file listed in src/config/audio.json is rendered here from code (no samples, no
// third-party recordings) and encoded to MP3 with ffmpeg. These are production-usable
// placeholders: drop a recorded file with the same name into public/ to replace any of them.
// Usage: node scripts/generate-audio.mjs [--only key1,key2] [--force]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/config/audio.json'), 'utf8')).sounds;
const SR = 44100;
const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const FORCE = args.includes('--force');

// ---------- deterministic RNG ----------
let seed = 1337;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const reseed = (s) => { seed = s >>> 0 || 1; };
const noise = () => rnd() * 2 - 1;

// ---------- building blocks ----------
const buf = (sec) => new Float32Array(Math.max(1, Math.floor(sec * SR)));
const TAU = Math.PI * 2;
function lp(x, fc) { const out = new Float32Array(x.length); const a = 1 - Math.exp(-TAU * fc / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); out[i] = y; } return out; }
function hp(x, fc) { const l = lp(x, fc); return x.map((v, i) => v - l[i]); }
function bp(x, f0, q = 4) { // RBJ biquad band-pass
  const w = TAU * f0 / SR, al = Math.sin(w) / (2 * q), c = Math.cos(w);
  const b0 = al, b2 = -al, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  const out = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const y = (b0 * x[i] + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] = y; }
  return out;
}
function env(n, a, d, s = 0, r = 0, curve = 3) { // attack, decay seconds; s sustain level held until release
  const e = new Float32Array(n); const A = a * SR, D = d * SR, R = r * SR;
  for (let i = 0; i < n; i++) {
    let v;
    if (i < A) v = i / A; else if (i < A + D) v = s + (1 - s) * Math.pow(1 - (i - A) / D, curve); else v = s;
    if (R > 0 && i > n - R) v *= (n - i) / R;
    e[i] = v;
  }
  return e;
}
const mul = (a, b) => a.map((v, i) => v * (typeof b === 'number' ? b : b[i] ?? 0));
function mixInto(dst, src, at = 0, gain = 1) { const o = Math.floor(at * SR); for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += src[i] * gain; return dst; }
function sine(n, f, ph = 0) { const o = new Float32Array(n); let p = ph; for (let i = 0; i < n; i++) { const fr = typeof f === 'function' ? f(i / SR) : f; p += TAU * fr / SR; o[i] = Math.sin(p); } return o; }
function saw(n, f) { const o = new Float32Array(n); let p = rnd(); for (let i = 0; i < n; i++) { const fr = typeof f === 'function' ? f(i / SR) : f; p += fr / SR; p -= Math.floor(p); o[i] = 2 * p - 1; } return o; }
function white(n) { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = noise(); return o; }
function brown(n) { const o = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y = (y + 0.02 * noise()) * 0.998; o[i] = y * 3.5; } return o; }
function reverb(x, mix = 0.3, size = 1) { // Schroeder: 4 combs + 2 allpass
  const combs = [1557, 1617, 1491, 1422].map((d) => Math.floor(d * size));
  const tail = new Float32Array(x.length + Math.floor(SR * 1.5 * size));
  const wet = new Float32Array(tail.length);
  for (const d of combs) { const line = new Float32Array(d); let idx = 0, f = 0; for (let i = 0; i < tail.length; i++) { const inp = i < x.length ? x[i] : 0; const out = line[idx]; f = out * 0.7 + f * 0.3; line[idx] = inp + f * 0.84; idx = (idx + 1) % d; wet[i] += out * 0.25; } }
  for (const d of [225, 556]) { const line = new Float32Array(d); let idx = 0; for (let i = 0; i < wet.length; i++) { const b = line[idx]; const v = -wet[i] + b; line[idx] = wet[i] + b * 0.5; idx = (idx + 1) % d; wet[i] = v; } }
  for (let i = 0; i < tail.length; i++) tail[i] = (i < x.length ? x[i] * (1 - mix) : 0) + wet[i] * mix;
  return tail;
}
function normalize(x, peak = 0.89) { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); return m ? x.map((v) => (v / m) * peak) : x; }
function fadeEdges(x, sec = 0.01) { const n = Math.floor(sec * SR); for (let i = 0; i < n && i < x.length; i++) { x[i] *= i / n; x[x.length - 1 - i] *= i / n; } return x; }
function loopable(x, xf = 1.0) { // crossfade tail into head for seamless loops
  const n = Math.floor(xf * SR); const out = x.slice(0, x.length - n);
  for (let i = 0; i < n; i++) { const t = i / n; out[i] = out[i] * t + x[x.length - n + i] * (1 - t); }
  return out;
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
function tanh(x, drive = 1) { return x.map((v) => Math.tanh(v * drive)); }

// ---------- sound designs ----------
function footstep(kind, v) {
  reseed(1000 + v * 17 + kind.length * 101);
  const n = Math.floor(SR * 0.32); let x = new Float32Array(n);
  if (kind === 'grass') { const nz = hp(white(n), 900); x = mul(bp(nz, 2500 + v * 300, 0.8), env(n, 0.005, 0.18, 0, 0, 2)); mixInto(x, mul(lp(white(n), 300), env(n, 0.002, 0.06)), 0, 0.6); }
  if (kind === 'wood') { const th = mul(sine(n, (t) => 110 - 60 * t + v * 6), env(n, 0.001, 0.09)); const kn = mul(bp(white(n), 900 + v * 120, 3), env(n, 0.001, 0.05)); x = th.map((s, i) => s * 0.9 + kn[i] * 0.7); mixInto(x, mul(bp(white(n), 3200, 6), env(n, 0.02, 0.1)), 0.04, 0.08); }
  if (kind === 'concrete') { const cl = mul(bp(white(n), 1800 + v * 250, 1.2), env(n, 0.001, 0.05)); const sc = mul(hp(white(n), 3000), env(n, 0.03, 0.08)); x = cl.map((s, i) => s + sc[i] * 0.25); mixInto(x, mul(lp(white(n), 200), env(n, 0.001, 0.04)), 0, 0.8); }
  if (kind === 'metal') { const parts = [420, 1130, 1870, 2950].map((f, k) => mul(sine(n, f * (1 + v * 0.03)), env(n, 0.001, 0.25 / (k + 1)))); x = new Float32Array(n); parts.forEach((p) => mixInto(x, p, 0, 0.3)); mixInto(x, mul(bp(white(n), 2500, 2), env(n, 0.001, 0.03)), 0, 0.8); }
  if (kind === 'water') { x = mul(bp(white(n), 1200 + v * 200, 0.7), env(n, 0.01, 0.22, 0, 0, 1.5)); for (let b = 0; b < 4; b++) { const m = Math.floor(SR * 0.05); const bub = mul(sine(m, (t) => 600 + rnd() * 900 + 3000 * t), env(m, 0.001, 0.04)); mixInto(x, bub, 0.02 + rnd() * 0.15, 0.25); } }
  return normalize(fadeEdges(x), 0.8);
}

function rain(sec, indoor = false) {
  reseed(42); const n = Math.floor(sec * SR);
  let x = indoor ? lp(brown(n), 900) : bp(white(n), 3500, 0.5);
  x = mul(x, 0.6); mixInto(x, lp(brown(n), 600), 0, 0.5);
  for (let i = 0; i < sec * (indoor ? 90 : 220); i++) { const m = Math.floor(SR * 0.02); const d = mul(bp(white(m), indoor ? 1500 + rnd() * 1200 : 3000 + rnd() * 5000, 3), env(m, 0.0005, 0.012)); mixInto(x, d, rnd() * sec, 0.25 + rnd() * 0.4); }
  return normalize(loopable(x), 0.7);
}
function wind(sec) { reseed(7); const n = Math.floor(sec * SR); const b = brown(n); const out = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { const t = i / SR; const fc = 250 + 220 * Math.sin(t * 0.37) + 120 * Math.sin(t * 1.13); const a = 1 - Math.exp(-TAU * fc / SR); y += a * (b[i] - y); out[i] = y * (0.6 + 0.4 * Math.sin(t * 0.21)); } return normalize(loopable(out), 0.7); }
function thunder(dist) { reseed(dist ? 99 : 77); const sec = dist ? 6 : 7; const n = Math.floor(sec * SR); const x = new Float32Array(n); if (!dist) mixInto(x, mul(hp(white(Math.floor(SR * 0.25)), 1500), env(Math.floor(SR * 0.25), 0.001, 0.2)), 0, 0.9); for (let k = 0; k < 14; k++) { const m = Math.floor(SR * (0.6 + rnd() * 2.5)); const r = mul(lp(brown(m), dist ? 140 : 260), env(m, 0.05 + rnd() * 0.2, 0.5 + rnd() * 2, 0, 0, 2)); mixInto(x, r, (dist ? 0.2 : 0.05) + rnd() * (sec - 3), 0.5 + rnd() * 0.6); } return normalize(fadeEdges(lp(x, dist ? 400 : 2500), 0.05), dist ? 0.7 : 0.95); }
function forestNight(sec) { reseed(11); const n = Math.floor(sec * SR); const x = mul(lp(brown(n), 400), 0.3); for (let c = 0; c < sec * 3; c++) { const f = 4200 + rnd() * 900; const m = Math.floor(SR * 0.6); const chirp = mul(sine(m, f), new Float32Array(m).map((_, i) => (Math.sin(i / SR * TAU * 28) > 0.2 ? 1 : 0) * Math.exp(-i / m * 3))); mixInto(x, chirp, rnd() * (sec - 1), 0.04 + rnd() * 0.04); } return normalize(loopable(x), 0.6); }
function owl() { reseed(5); const n = Math.floor(SR * 2.2); const x = new Float32Array(n); [[0, 0.35], [0.5, 0.25], [0.8, 0.6]].forEach(([at, d]) => { const m = Math.floor(d * SR); mixInto(x, mul(sine(m, (t) => 390 - 40 * t), env(m, 0.05, d, 0, 0, 1.2)), at, 0.8); }); return normalize(reverb(x, 0.45, 1.3), 0.7); }
function electrical(sec) { reseed(3); const n = Math.floor(sec * SR); const hum = new Float32Array(n); [60, 120, 180, 300].forEach((f, k) => mixInto(hum, sine(n, f), 0, 0.3 / (k + 1))); const crack = new Float32Array(n); for (let i = 0; i < sec * 6; i++) { const m = Math.floor(SR * (0.02 + rnd() * 0.15)); mixInto(crack, mul(hp(white(m), 2000), env(m, 0.001, m / SR)), rnd() * sec, 0.3 + rnd() * 0.5); } return normalize(loopable(hum.map((v, i) => v * (0.7 + 0.3 * Math.sin(i / SR * 3)) + crack[i] * 0.5)), 0.7); }
function staticLoop(sec) { reseed(8); const n = Math.floor(sec * SR); const x = bp(white(n), 2200, 0.4); const mod = new Float32Array(n).map((_, i) => 0.6 + 0.4 * Math.sin(i / SR * TAU * 0.7) * Math.sin(i / SR * TAU * 3.1)); const whine = sine(n, (t) => 1200 + 300 * Math.sin(t * 0.9)); return normalize(loopable(x.map((v, i) => v * mod[i] + whine[i] * 0.04)), 0.6); }
function generatorLoop(sec) { reseed(4); const n = Math.floor(sec * SR); const f = 29; const x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const p = (t * f) % 1; x[i] = Math.exp(-p * 9) * (0.8 + 0.2 * noise()); } const body = lp(x, 500); const rattle = mul(bp(white(n), 1600, 2), 0.15); return normalize(loopable(body.map((v, i) => v + rattle[i] + Math.sin(i / SR * TAU * 58) * 0.15)), 0.75); }
function machinery(sec) { reseed(14); const n = Math.floor(sec * SR); const x = mul(lp(brown(n), 200), 0.7); mixInto(x, mul(sine(n, 47), 0.25), 0); const clank = new Float32Array(n); for (let i = 0; i < sec / 1.5; i++) { const m = Math.floor(SR * 0.6); mixInto(clank, mul(bp(white(m), 700 + rnd() * 600, 8), env(m, 0.001, 0.4)), i * 1.5 + rnd() * 0.3, 0.3); } mixInto(x, reverb(clank, 0.6, 1.4).slice(0, n), 0, 0.6); return normalize(loopable(x), 0.7); }
function alarm(sec) { const n = Math.floor(sec * SR); const x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const f = 620 + 280 * Math.abs(Math.sin(t * Math.PI * 0.8)); x[i] = Math.sign(Math.sin(TAU * f * t)) * 0.3 + Math.sin(TAU * f * t) * 0.5; } return normalize(loopable(lp(x, 2500), 0.3), 0.6); }
function mysterious() { reseed(21); const n = Math.floor(SR * 6); const x = new Float32Array(n); [mtof(50), mtof(53.4), mtof(57.1)].forEach((f) => mixInto(x, mul(sine(n, (t) => f * (1 + 0.02 * Math.sin(t * 2))), env(n, 2, 4, 0, 0, 1.5)), 0, 0.3)); mixInto(x, mul(bp(white(n), 900, 10), env(n, 1.5, 4)), 0, 0.3); return normalize(reverb(x, 0.6, 1.6), 0.6); }
function drip(sec) { reseed(31); const n = Math.floor(sec * SR); const x = new Float32Array(n); for (let t = 0.3; t < sec - 0.3; t += 0.9 + rnd() * 1.6) { const m = Math.floor(SR * 0.08); mixInto(x, mul(sine(m, (tt) => 1100 + rnd() * 400 + 2500 * tt), env(m, 0.001, 0.05)), t, 0.6); } return normalize(reverb(x, 0.5, 1.2).slice(0, n), 0.6); }
function facilityHum(sec) { reseed(2); const n = Math.floor(sec * SR); const x = new Float32Array(n); [50, 100, 150, 250, 350].forEach((f, k) => mixInto(x, sine(n, f), 0, 0.35 / (k + 1))); mixInto(x, lp(brown(n), 300), 0, 0.3); return normalize(loopable(x), 0.6); }

function tone(f, d, type = 'sine', a = 0.005) { const n = Math.floor(d * SR); const o = type === 'saw' ? lp(saw(n, f), f * 4) : sine(n, f); return mul(o, env(n, a, d, 0, 0, 2)); }
function seq(notes, gap, d, type, rev = 0.25) { const total = new Float32Array(Math.floor((notes.length * gap + d + 0.2) * SR)); notes.forEach((m, i) => { if (m != null) mixInto(total, tone(mtof(m), d, type), i * gap, 0.5); }); return normalize(rev ? reverb(total, rev) : total, 0.8); }

function doorOpen(close) { reseed(close ? 61 : 60); const n = Math.floor(SR * (close ? 0.9 : 1.4)); const x = new Float32Array(n); const creak = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f = close ? 180 : 140 + 90 * Math.sin(t * 3) + 40 * noise(); p += f / SR; creak[i] = (p % 1 < 0.08 ? 1 : 0) * Math.sin(t * Math.PI / (n / SR)); } mixInto(x, bp(creak, close ? 600 : 900, 3), 0, close ? 0.3 : 1); mixInto(x, mul(lp(white(Math.floor(SR * 0.3)), 250), env(Math.floor(SR * 0.3), 0.001, 0.25)), close ? 0.55 : 0, close ? 1.4 : 0.4); mixInto(x, mul(bp(white(Math.floor(SR * 0.08)), 2200, 2), env(Math.floor(SR * 0.08), 0.001, 0.06)), close ? 0.56 : 0.02, 0.5); return normalize(reverb(x, 0.2), 0.85); }
function locked() { reseed(62); const x = new Float32Array(Math.floor(SR * 0.6)); for (const at of [0, 0.16, 0.3]) { const m = Math.floor(SR * 0.12); mixInto(x, mul(bp(white(m), 1400, 5), env(m, 0.001, 0.08)), at, 0.8); mixInto(x, mul(sine(m, 180), env(m, 0.001, 0.06)), at, 0.5); } return normalize(x, 0.8); }
function drawer() { reseed(63); const n = Math.floor(SR * 0.7); const x = mul(bp(white(n), 700, 1.5), env(n, 0.05, 0.6, 0, 0, 1)); mixInto(x, mul(sine(Math.floor(SR * 0.1), 120), env(Math.floor(SR * 0.1), 0.001, 0.08)), 0.55, 0.8); return normalize(x, 0.8); }
function click(f = 2400, d = 0.05) { reseed(64); const n = Math.floor(SR * d); return normalize(mul(bp(white(n), f, 3), env(n, 0.0005, d * 0.8)).map((v, i) => v + Math.sin(TAU * f * 0.5 * i / SR) * Math.exp(-i / (SR * 0.01)) * 0.6), 0.7); }
function paper() { reseed(65); const n = Math.floor(SR * 0.6); const x = new Float32Array(n); for (let k = 0; k < 9; k++) { const m = Math.floor(SR * 0.06); mixInto(x, mul(hp(white(m), 2500), env(m, 0.005, 0.05)), rnd() * 0.5, 0.4 + rnd() * 0.4); } return normalize(x, 0.7); }
function pickup(key) { const x = key ? seq([88, 95], 0.06, 0.3, 'sine', 0.2) : seq([76, 83], 0.07, 0.25, 'sine', 0.15); reseed(66); const m = Math.floor(SR * 0.15); mixInto(x, mul(bp(white(m), 1500, 1), env(m, 0.002, 0.12)), 0, 0.3); return normalize(x, 0.75); }
function batteryReplace() { const x = new Float32Array(Math.floor(SR * 0.8)); mixInto(x, click(1800, 0.06), 0); mixInto(x, click(1300, 0.06), 0.25); mixInto(x, click(2600, 0.04), 0.5); mixInto(x, tone(1760, 0.2), 0.55, 0.3); return normalize(x, 0.8); }
function computer() { return seq([84, 91, 88], 0.07, 0.09, 'sine', 0.1); }
function cardScan() { const x = new Float32Array(Math.floor(SR * 0.9)); reseed(67); const m = Math.floor(SR * 0.35); mixInto(x, mul(bp(white(m), 3000, 2), env(m, 0.01, 0.3, 0, 0, 1)), 0, 0.4); mixInto(x, tone(1318, 0.12), 0.4, 0.6); mixInto(x, tone(1760, 0.25), 0.55, 0.6); return normalize(x, 0.8); }
function generatorStart() { reseed(68); const n = Math.floor(SR * 3.5); const x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const f = t < 1.2 ? 6 + t * 8 : Math.min(29, 15 + (t - 1.2) * 12); const ph = (t * f) % 1; x[i] = Math.exp(-ph * 8) * (t < 1.2 ? 0.6 : 1); } const body = lp(x, 600); mixInto(body, mul(hp(white(Math.floor(SR * 0.5)), 1500), env(Math.floor(SR * 0.5), 0.01, 0.45)), 0, 0.3); return normalize(fadeEdges(body, 0.05), 0.85); }
function elecSwitch() { const x = new Float32Array(Math.floor(SR * 0.7)); mixInto(x, click(1500, 0.05), 0); reseed(69); const m = Math.floor(SR * 0.6); mixInto(x, mul(sine(m, 100), env(m, 0.05, 0.6, 0, 0, 1)), 0.05, 0.4); mixInto(x, mul(hp(white(Math.floor(SR * 0.12)), 3000), env(Math.floor(SR * 0.12), 0.001, 0.1)), 0.04, 0.4); return normalize(x, 0.8); }
function radioTune() { reseed(70); const n = Math.floor(SR * 0.5); const x = bp(white(n), 2000, 0.6); const w = sine(n, (t) => 700 + 1600 * t); return normalize(mul(x.map((v, i) => v * 0.6 + w[i] * 0.3), env(n, 0.02, 0.45, 0, 0, 1)), 0.7); }
function radioVoice() { // unintelligible "voice through static" bed used under radio dialogue
  reseed(71); const n = Math.floor(SR * 3); const x = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f0 = 120 + 25 * Math.sin(t * 5) + 15 * Math.sin(t * 13); p += f0 / SR; x[i] = (p % 1) * 2 - 1; }
  const syl = new Float32Array(n).map((_, i) => Math.max(0, Math.sin(i / SR * TAU * 3.7)) * (0.5 + 0.5 * Math.sin(i / SR * TAU * 0.9)));
  const f1 = bp(x, 700, 3), f2 = bp(x, 1300, 4); const v = f1.map((s, i) => (s + f2[i] * 0.7) * syl[i]);
  const st = mul(bp(white(n), 2500, 0.5), 0.25); return normalize(fadeEdges(tanh(bp(v.map((s, i) => s + st[i]), 1500, 0.5), 2), 0.1), 0.6);
}
function successJingle() { return seq([72, 76, 79, 84], 0.09, 0.5, 'sine', 0.35); }
function failJingle() { return seq([67, 63], 0.15, 0.35, 'saw', 0.2); }
function missionComplete() { return seq([74, 81, 86], 0.12, 0.8, 'sine', 0.4); }
function checkpoint() { return seq([81, 88], 0.1, 0.35, 'sine', 0.3); }
function chapterComplete() { const x = seq([62, 69, 74, 78, 81], 0.22, 1.8, 'sine', 0.5); return x; }
function achievementJ() { return seq([79, 83, 86, 91], 0.07, 0.6, 'sine', 0.35); }
function adReward() { return seq([84, 88, 91], 0.06, 0.4, 'sine', 0.3); }
function victoryJ() { return seq([62, 66, 69, 74, null, 74, 78, 81], 0.18, 1.2, 'saw', 0.45); }
function gameOverJ() { return seq([62, 61, 58, 53], 0.35, 1.4, 'saw', 0.5); }

function jumpS() { reseed(80); const n = Math.floor(SR * 0.3); return normalize(mul(lp(white(n), 700), env(n, 0.01, 0.25, 0, 0, 1.5)), 0.6); }
function landS() { reseed(81); const n = Math.floor(SR * 0.35); const x = mul(lp(white(n), 300), env(n, 0.001, 0.2)); mixInto(x, mul(sine(n, (t) => 80 - 40 * t), env(n, 0.001, 0.15)), 0, 0.9); return normalize(x, 0.85); }
function breathing() { reseed(82); const n = Math.floor(SR * 2.4); const x = new Float32Array(n); for (const [at, d, f] of [[0, 0.9, 1100], [1.1, 1.1, 800]]) { const m = Math.floor(d * SR); mixInto(x, mul(bp(white(m), f, 1.2), env(m, d * 0.4, d * 0.6, 0, 0, 1)), at, 0.7); } return normalize(x, 0.6); }
function exhausted() { reseed(83); const n = Math.floor(SR * 2); const x = new Float32Array(n); for (let k = 0; k < 4; k++) { const m = Math.floor(SR * 0.4); mixInto(x, mul(bp(white(m), 1200 + (k % 2) * 400, 1.5), env(m, 0.1, 0.3, 0, 0, 1)), k * 0.45, 0.8); } return normalize(x, 0.7); }
function damage() { reseed(84); const n = Math.floor(SR * 0.6); const x = mul(lp(white(n), 500), env(n, 0.001, 0.3)); mixInto(x, mul(sine(n, (t) => 160 - 80 * t), env(n, 0.001, 0.4)), 0, 1); mixInto(x, mul(bp(white(n), 900, 2), env(n, 0.02, 0.35)), 0.03, 0.5); return normalize(x, 0.9); }
function heal() { return seq([69, 73, 76, 81], 0.08, 0.6, 'sine', 0.4); }
function death() { reseed(85); const n = Math.floor(SR * 3); const x = mul(sine(n, (t) => 110 - 30 * t), env(n, 0.01, 2.8, 0, 0, 1)); mixInto(x, mul(lp(brown(n), 300), env(n, 0.01, 2.5)), 0, 0.7); mixInto(x, mul(sine(n, (t) => 4000 - 300 * t), env(n, 0.5, 2.4, 0, 0, 1)), 0, 0.05); return normalize(reverb(x, 0.4, 1.3), 0.9); }

function whoosh() { reseed(90); const n = Math.floor(SR * 1.4); const x = new Float32Array(n); const w = white(n); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; const fc = 300 + 3500 * Math.sin(t * Math.PI); const a = 1 - Math.exp(-TAU * fc / SR); y += a * (w[i] - y); x[i] = y * Math.sin(t * Math.PI); } return normalize(x, 0.75); }
function stinger() { reseed(91); const n = Math.floor(SR * 4); const x = new Float32Array(n); mixInto(x, mul(lp(brown(n), 120), env(n, 0.001, 2.5)), 0, 1.2); [38, 45, 50, 51].forEach((m) => mixInto(x, mul(lp(saw(n, mtof(m)), 900), env(n, 0.01, 3.5, 0, 0, 1.5)), 0, 0.25)); mixInto(x, mul(hp(white(n), 4000), env(n, 0.001, 0.8)), 0, 0.15); return normalize(reverb(x, 0.45, 1.5), 0.92); }
function engineFail() { reseed(92); const n = Math.floor(SR * 4); const x = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / SR; const f = Math.max(4, 32 - t * 9 + (t > 1.6 && t < 2.2 ? 10 : 0)); const ph = (t * f) % 1; x[i] = Math.exp(-ph * 7) * Math.max(0, 1 - t / 3.6) * (1 + 0.5 * noise()); } const b = lp(x, 400); mixInto(b, mul(bp(white(Math.floor(SR * 0.5)), 1800, 3), env(Math.floor(SR * 0.5), 0.01, 0.4)), 2.8, 0.25); return normalize(b, 0.85); }
function theSignal() { reseed(93); const n = Math.floor(SR * 5); const x = new Float32Array(n); const carrier = sine(n, (t) => 1000 + 40 * Math.sin(t * 7)); const morse = [0, 0.15, 0.3, 0.6, 1.0, 1.2, 1.6, 1.75, 1.9]; for (const at of morse) { const m = Math.floor(SR * 0.1); mixInto(x, mul(carrier.slice(0, m), env(m, 0.005, 0.1, 0.8, 0.01)), at, 0.5); } mixInto(x, mul(bp(white(n), 2300, 0.4), env(n, 0.2, 4.5, 0.4, 0.5)), 0, 0.35); mixInto(x, mul(sine(n, (t) => 55 + 3 * Math.sin(t)), env(n, 1.5, 3.5, 0, 0, 1)), 0, 0.4); return normalize(reverb(x, 0.35, 1.2), 0.85); }

// ---------- music ----------
// Each cue: chord progression (midi roots + intervals), tempo of change, timbre, extras.
function pad(n, freqs, cutoff, detune = 0.006) { const x = new Float32Array(n); for (const f of freqs) for (const d of [-detune, 0, detune]) mixInto(x, saw(n, f * (1 + d)), 0, 0.12); return lp(x, cutoff); }
function music({ sec, chords, chordLen, root, cutoff = 900, pulse = 0, bells = 0, sub = true, dark = 0, seedv = 1, tremolo = 0, loop = true }) {
  reseed(seedv); const n = Math.floor(sec * SR); const out = new Float32Array(n);
  const cn = Math.floor(chordLen * SR);
  for (let c = 0; c * chordLen < sec; c++) {
    const ch = chords[c % chords.length]; const freqs = ch.map((iv) => mtof(root + iv));
    const seg = pad(cn + Math.floor(SR * 1.5), freqs, cutoff); const e = env(seg.length, chordLen * 0.35, chordLen, 0.6, 1.4, 1.2);
    mixInto(out, mul(seg, e), c * chordLen, 0.8);
    if (sub) mixInto(out, mul(sine(seg.length, mtof(root + ch[0] - 12)), e), c * chordLen, 0.35);
  }
  if (pulse) { const beat = 60 / pulse; for (let t = 0; t < sec; t += beat) { const m = Math.floor(SR * 0.4); mixInto(out, mul(sine(m, (tt) => 55 * (1 + 0.5 * Math.exp(-tt * 30))), env(m, 0.002, 0.35)), t, 0.35); } }
  if (bells) { const scale = [0, 3, 5, 7, 10, 12, 15]; for (let t = 1; t < sec - 3; t += bells * (0.6 + rnd() * 0.8)) { const m = root + 24 + scale[Math.floor(rnd() * scale.length)]; const bn = Math.floor(SR * 2.5); const b = mul(sine(bn, mtof(m)), env(bn, 0.002, 2.3, 0, 0, 2)); mixInto(b, mul(sine(bn, mtof(m) * 2.76), env(bn, 0.001, 0.6)), 0, 0.2); mixInto(out, b, t, 0.18); } }
  if (dark) { mixInto(out, mul(bp(white(n), 600, 6), new Float32Array(n).map((_, i) => 0.5 + 0.5 * Math.sin(i / SR * 0.4))), 0, dark); }
  if (tremolo) for (let i = 0; i < n; i++) out[i] *= 1 - tremolo * (0.5 + 0.5 * Math.sin(TAU * 4.5 * i / SR));
  let x = reverb(out, 0.35, 1.4).slice(0, n + (loop ? 0 : Math.floor(SR * 2)));
  if (loop) x = loopable(x, 2.5); else x = fadeEdges(x, 0.5);
  return normalize(x, 0.8);
}
const minorProg = [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 3]];
const MUSIC = {
  music_menu: () => music({ sec: 64, chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [-7, -3, 0, 5], [-5, -2, 2, 7]], chordLen: 8, root: 50, cutoff: 1100, bells: 3, seedv: 3 }),
  music_forest: () => music({ sec: 72, chords: minorProg, chordLen: 9, root: 45, cutoff: 700, bells: 5, seedv: 4 }),
  music_village: () => music({ sec: 72, chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 5]], chordLen: 9, root: 47, cutoff: 650, bells: 4, dark: 0.05, seedv: 5 }),
  music_underground: () => music({ sec: 64, chords: [[0, 1, 7], [0, 6], [-1, 3, 6], [0, 1, 6]], chordLen: 8, root: 40, cutoff: 500, pulse: 52, dark: 0.08, seedv: 6 }),
  music_lab: () => music({ sec: 64, chords: [[0, 3, 6], [1, 4, 8], [0, 3, 6], [-1, 2, 6]], chordLen: 4, root: 43, cutoff: 900, pulse: 76, tremolo: 0.25, seedv: 7 }),
  music_final: () => music({ sec: 64, chords: [[0, 3, 7], [-4, 0, 3], [-7, -3, 0], [-5, -1, 2]], chordLen: 4, root: 45, cutoff: 1300, pulse: 96, bells: 2, seedv: 8 }),
  music_victory: () => music({ sec: 20, chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7, 12]], chordLen: 4.5, root: 50, cutoff: 1800, bells: 1.5, loop: false, seedv: 9 }),
  music_gameover: () => music({ sec: 14, chords: [[0, 3, 7], [-1, 3, 6], [-5, -2, 3]], chordLen: 4.5, root: 41, cutoff: 600, dark: 0.06, loop: false, seedv: 10 }),
  music_credits: () => music({ sec: 80, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 5]], chordLen: 10, root: 48, cutoff: 1400, bells: 3, seedv: 11 }),
};

const DESIGNS = {
  ...MUSIC,
  amb_rain: () => rain(24), amb_rain_indoor: () => rain(20, true), amb_wind: () => wind(30), amb_forest: () => forestNight(30),
  amb_wildlife: owl, amb_electric: () => electrical(12), amb_static: () => staticLoop(10), amb_generator: () => generatorLoop(8),
  amb_machinery: () => machinery(18), amb_alarm: () => alarm(6), amb_mystery: mysterious, amb_drip: () => drip(12), amb_hum: () => facilityHum(12),
  thunder: () => thunder(false), thunder_far: () => thunder(true),
  jump: jumpS, land: landS, breathing, exhausted, damage, heal, death,
  ui_click: () => click(2600, 0.05), ui_hover: () => click(4200, 0.03),
  door_open: () => doorOpen(false), door_close: () => doorOpen(true), door_locked: locked, drawer_open: drawer,
  key_pickup: () => pickup(true), item_pickup: () => pickup(false), paper,
  flashlight_on: () => click(3000, 0.07), flashlight_off: () => click(2000, 0.07), battery_replace: batteryReplace,
  computer, card_scan: cardScan, generator_start: generatorStart, switch: elecSwitch, radio_tune: radioTune, radio_voice: radioVoice,
  puzzle_success: successJingle, puzzle_fail: failJingle, mission_complete: missionComplete, checkpoint, chapter_complete: chapterComplete,
  achievement: achievementJ, ad_reward: adReward, victory: victoryJ, game_over: gameOverJ,
  cine_whoosh: whoosh, cine_stinger: stinger, cine_engine_fail: engineFail, cine_signal: theSignal,
};

// ---------- encode ----------
function writeWav(file, data) {
  const pcm = Buffer.alloc(data.length * 2);
  for (let i = 0; i < data.length; i++) pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(data[i] * 32767))), i * 2);
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.writeFileSync(file, Buffer.concat([h, pcm]));
}
function encode(data, outFile, isMusic) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const tmp = outFile.replace(/\.mp3$/, '.tmp.wav'); writeWav(tmp, data);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', isMusic ? '96k' : '80k', '-ac', '1', outFile]);
  fs.unlinkSync(tmp);
}

let count = 0;
for (const [key, def] of Object.entries(CFG)) {
  if (ONLY && !ONLY.includes(key)) continue;
  const out = path.join(ROOT, 'public', def.file);
  if (key.startsWith('step_')) {
    const kind = key.slice(5);
    for (let v = 1; v <= (def.variations || 1); v++) {
      const f = out.replace(/\.mp3$/, `-${v}.mp3`);
      if (!FORCE && fs.existsSync(f)) continue;
      encode(footstep(kind, v), f, false); count++;
    }
    continue;
  }
  if (!DESIGNS[key]) { console.warn('no design for', key); continue; }
  if (!FORCE && fs.existsSync(out)) continue;
  const t0 = Date.now();
  encode(DESIGNS[key](), out, key.startsWith('music_'));
  count++; console.log(`${key.padEnd(20)} -> ${def.file} (${Date.now() - t0} ms)`);
}
console.log(`generated ${count} files`);
