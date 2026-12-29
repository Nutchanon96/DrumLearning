// surface = the physical thing in the 3D scene; several pads (sounds) can share one.
export const PADS = {
  kick:   { th: 'กระเดื่อง', en: 'Bass drum', surf: 'kick', color: '#2f55d4', y: 7, foot: true },
  snare:  { th: 'สแนร์', en: 'Snare', surf: 'snare', color: '#cf2f2a', y: 3 },
  rim:    { th: 'ครอสสติ๊ก', en: 'Cross-stick', surf: 'snare', color: '#cf2f2a', y: 3, head: 'x' },
  hhc:    { th: 'ไฮแฮต (ปิด)', en: 'Closed hi-hat', surf: 'hh', color: '#b87400', y: -1, head: 'x' },
  hho:    { th: 'ไฮแฮต (เปิด)', en: 'Open hi-hat', surf: 'hh', color: '#0b8a8f', y: -1, head: 'x', open: true },
  hhp:    { th: 'เหยียบไฮแฮต', en: 'Hi-hat pedal', surf: 'pedal', color: '#8a5a00', y: 9, head: 'x', foot: true },
  tom1:   { th: 'ทอม 1 (สูง)', en: 'High tom', surf: 'tom1', color: '#3f8f22', y: 1 },
  tom2:   { th: 'ทอม 2 (กลาง)', en: 'Mid tom', surf: 'tom2', color: '#0f7f5e', y: 2 },
  tom3:   { th: 'ฟลอร์ทอม', en: 'Floor tom', surf: 'tom3', color: '#0b6187', y: 5 },
  crash1: { th: 'แครช 1', en: 'Crash 16"', surf: 'crash1', color: '#c2307f', y: -2, head: 'x' },
  crash2: { th: 'แครช 2', en: 'Crash 18"', surf: 'crash2', color: '#8d2f9e', y: -3, head: 'x' },
  ride:   { th: 'ไรด์', en: 'Ride 20"', surf: 'ride', color: '#6442c9', y: 0, head: 'x' },
  bell:   { th: 'ไรด์ (เบลล์)', en: 'Ride bell', surf: 'ride', color: '#6442c9', y: 0, head: 'd' },
};
export const FAMILY = { hho: 'hh', hhc: 'hh', snare: 'sn', rim: 'sn', ride: 'rd', bell: 'rd', crash1: 'cr', crash2: 'cr' };
export const family = (p) => FAMILY[p] || p;
export const DEFAULT_KEYS = {
  Space: 'kick', KeyV: 'kick', KeyF: 'snare', KeyD: 'snare', KeyG: 'rim',
  KeyS: 'hhc', KeyA: 'hho', KeyZ: 'hhp',
  KeyJ: 'tom1', KeyK: 'tom2', KeyL: 'tom3',
  KeyE: 'crash1', KeyO: 'crash2', KeyI: 'ride', KeyU: 'bell',
};
export const keyName = (c) => c === 'Space' ? '␣' : c.replace(/^Key|^Digit/, '').replace('Semicolon', ';').replace('Comma', ',').replace('Period', '.').replace('Slash', '/').replace('Quote', "'").replace('Arrow', '');
// General MIDI percussion → pads, as sent by most electronic kits
export const MIDI = { 35: 'kick', 36: 'kick', 37: 'rim', 38: 'snare', 40: 'snare', 41: 'tom3', 43: 'tom3', 58: 'tom3', 45: 'tom2', 47: 'tom2', 48: 'tom1', 50: 'tom1', 42: 'hhc', 22: 'hhc', 46: 'hho', 26: 'hho', 44: 'hhp', 49: 'crash1', 55: 'crash1', 57: 'crash2', 52: 'crash2', 51: 'ride', 59: 'ride', 53: 'bell' };
