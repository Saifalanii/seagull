export interface Save { v: 1; quality: 'auto' | 'high' | 'low'; look: number; fps: boolean; seen: { move: boolean; fly: boolean; land: boolean; look: boolean } }
const KEY = 'beach-bandit', fresh = (): Save => ({ v: 1, quality: 'auto', look: 1, fps: false, seen: { move: false, fly: false, land: false, look: false } });
export function load(): Save { try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s?.v === 1) return { ...fresh(), ...s, seen: { ...fresh().seen, ...s.seen } }; } catch {} return fresh(); }
export function store(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
