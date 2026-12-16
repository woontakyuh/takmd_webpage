export const loungeLeather = {
  A: { color: '#d1a982', roughness: .54 },
  B: { color: '#c38a60', roughness: .50 },
  C: { color: '#b5754d', roughness: .48 },
};

export function finishOption<T extends object>(key: 'leather' | 'credenza' | 'library' | 'top', choices: T, fallback: keyof T) {
  const value = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(key);
  return value && Object.hasOwn(choices, value) ? value as keyof T : fallback;
}

export const librarySample = finishOption('library', { A: true, B: true, S0: true }, 'S0');
export const openTop = librarySample !== 'A' && finishOption('top', { open: true, doors: true }, 'open') !== 'doors';
