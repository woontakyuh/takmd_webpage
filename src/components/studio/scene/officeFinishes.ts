export const loungeLeather = {
  A: { color: '#d1a982', roughness: .54 },
  B: { color: '#c38a60', roughness: .50 },
  C: { color: '#b5754d', roughness: .48 },
};

export function finishOption<T extends object>(key: 'leather' | 'credenza' | 'library' | 'art' | 'bar' | 'barFront', choices: T, fallback: keyof T) {
  const value = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(key);
  return value && Object.hasOwn(choices, value) ? value as keyof T : fallback;
}

export const librarySample = finishOption('library', { A: true, S0: true }, 'A');

export const artDisplay = librarySample === 'S0' ? 'shelf' : finishOption('art', { wall: true, ledge: true }, 'wall');

export const bookBar = librarySample === 'A' && finishOption('bar', { S: true, book: true }, 'S') === 'book';
export const barGlass = finishOption('barFront', { glass: true, open: true }, 'open') === 'glass';
