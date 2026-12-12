import { describe, it, expect } from 'vitest';
import { checkRealPhoto } from '../src/lib/photos';

const file = (bytes, name, type) => new File([bytes], name, { type });
const pad = (s, n = 9000) => s + 'x'.repeat(Math.max(0, n - s.length));

describe('checkRealPhoto', () => {
  it('rejects missing, wrong type, too small, too big', async () => {
    await expect(checkRealPhoto(null)).rejects.toThrow(/choose a photo/);
    await expect(checkRealPhoto(file(pad(''), 'a.gif', 'image/gif'))).rejects.toThrow(/normal photo/);
    await expect(checkRealPhoto(file('tiny', 'a.jpg', 'image/jpeg'))).rejects.toThrow(/too small/);
    const big = { type: 'image/jpeg', name: 'a.jpg', size: 26 * 1024 * 1024 };
    await expect(checkRealPhoto(big)).rejects.toThrow(/too large/);
  });
  it.each(['Midjourney', 'trainedAlgorithmicMedia', 'Negative prompt: x', 'Stable Diffusion', 'Adobe Firefly'])(
    'rejects AI marker %s',
    async (m) => {
      await expect(checkRealPhoto(file(pad(`JFIF ${m}`), 'a.jpg', 'image/jpeg'))).rejects.toThrow(/AI-generated/);
    },
  );
  it('accepts by extension when type is empty (then fails decode, not type check)', async () => {
    const err = await checkRealPhoto(file(pad(''), 'a.jpg', '')).catch((e) => e);
    expect(err.message).not.toMatch(/normal photo/);
  });
});
