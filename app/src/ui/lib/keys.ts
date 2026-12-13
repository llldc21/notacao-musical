import type { Key, Letter } from '../../domain/model/types';
import { keyName, makeKey } from '../../domain/music/key';

/** Grafias com bemol preferidas na exibição quando a nota tem as duas formas. */
const FLAT_PREFERRED: Record<string, string> = {
  'A#': 'Bb',
  'D#': 'Eb',
  'G#': 'Ab',
};

/** Key do domínio -> nome exibido ("C", "Bb"). */
export function keyToName(key: Key): string {
  const name = keyName(key);
  return FLAT_PREFERRED[name] ?? name;
}

/** Nome exibido ("C", "F#", "Eb") -> Key do domínio. */
export function nameToKey(name: string): Key {
  const letter = (name[0] ?? 'C') as Letter;
  const accidental = name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0;
  return makeKey(
    { letter, accidental },
    name[1] === 'b' ? 'flat' : 'sharp',
  );
}
