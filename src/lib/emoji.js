/** Emoji stand-ins for photos: every picture in the app is an emoji, never a generated image. */
export const ACTIVITY_EMOJI = {
  coffee: '☕',
  walk: '🚶',
  pickleball: '🏓',
  sports: '🏸',
  movies: '🎬',
  food: '🍜',
  travel: '✈️',
  music: '🎵',
  gaming: '🎮',
  books: '📚',
};

const FACES = ['😊', '😄', '😎', '🤗', '🥳', '🙂', '😁', '🤓', '😌', '🤩'];

/** A stable face emoji for a person (same person → same emoji everywhere). */
export function personEmoji(person) {
  const key = String(person?.id || person?.name || '?');
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return FACES[h % FACES.length];
}
