import type { Look } from '../world/looks.ts';

/** Where a present comes from. gift: nobody minds it. guard: a lifeguard carries it. wind: it blows about. any: whoever is left. Or somebody's name. */
export type Source = 'gift' | 'guard' | 'wind' | 'any' | 'easy' | 'bruno' | 'otto' | 'rosa' | 'finn' | 'maya' | 'lena';
export interface Lunch { id: Look; name: string; /** the one rule that is different, shown first */ line: string; from: Source[]; cooler: [number, number, number]; start: [number, number, number]; /** what the opening shot looks at */ show: 'present' | 'guard' | 'cooler' }
/** Seven lunches on one beach. Each has its own light, its own rule and its own route. */
export const LUNCHES: Lunch[] = [
  { id: 'morning', name: 'Sunny morning', line: 'Everyone guards one thing. Trick them!', from: ['gift', 'bruno', 'otto', 'rosa', 'finn'], cooler: [2.1, -4.3, 0.35], start: [0.4, 1.2, Math.PI], show: 'cooler' },
  { id: 'siesta', name: 'Siesta', line: 'Everyone is asleep. Land softly and tiptoe!', from: ['any', 'any', 'any', 'any', 'any'], cooler: [11.5, 5.5, 2.6], start: [33, 7.5, -1.7], show: 'present' },
  { id: 'lost', name: 'Lost property', line: 'The lifeguards took everything. Drop one on them!', from: ['guard', 'guard', 'guard', 'guard', 'guard'], cooler: [-28.5, 2, 1.2], start: [6, 3, Math.PI], show: 'guard' },
  { id: 'mist', name: 'Morning mist', line: 'Nobody can see far. Not even you!', from: ['maya', 'lena', 'easy', 'easy', 'easy'], cooler: [29, 6, -2.4], start: [-28, 0, 1.6], show: 'cooler' },
  { id: 'storm', name: 'Stormy wind', line: 'The wind took everything. Catch it!', from: ['wind', 'wind', 'wind', 'wind', 'wind'], cooler: [-10, 0.5, 0.6], start: [3, 4, Math.PI], show: 'present' },
  { id: 'night', name: 'Campfire night', line: 'They only see you in their torchlight. Stay out of it!', from: ['any', 'any', 'any', 'any', 'any'], cooler: [31, 1, -1.8], start: [8, 4, 2], show: 'guard' },
  { id: 'feast', name: 'The big feast', line: 'Last one: a bit of everything. Then they fly!', from: ['wind', 'guard', 'guard', 'maya', 'lena'], cooler: [6.5, 3.5, 2.8], start: [-6, 2, Math.PI], show: 'cooler' },
];
