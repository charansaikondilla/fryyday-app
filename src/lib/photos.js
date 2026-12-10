/**
 * Real-photo handling: pick from the phone's gallery / camera, reject AI-made pictures, shrink for storage.
 *
 * No browser can *prove* a picture is real, so this is a best-effort filter:
 *  1. only normal photo formats are accepted (JPEG / PNG / WebP / GIF-free),
 *  2. the file's hidden metadata is scanned for the markers AI tools write into their output
 *     (C2PA "trainedAlgorithmicMedia", Midjourney / DALL·E / Stable Diffusion / Firefly …),
 *  3. tiny or odd-shaped images (icons, avatars, stickers) are refused.
 * Real moderation (AI-detection model + report button) belongs on the server — see BACKEND.md.
 */

export const MAX_GALLERY_PHOTOS = 6;

const MAX_BYTES = 25 * 1024 * 1024;
const MIN_SIDE = 300;
const ALLOWED = /^image\/(jpe?g|png|webp)$/i;
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

/** Lower-case strings that AI generators leave in image metadata. */
const AI_MARKERS = [
  'trainedalgorithmicmedia',
  'compositewithtrainedalgorithmicmedia',
  'algorithmicmedia',
  'midjourney',
  'dall-e',
  'dall·e',
  'openai',
  'stable diffusion',
  'stablediffusion',
  'comfyui',
  'automatic1111',
  'invokeai',
  'novelai',
  'adobe firefly',
  'firefly',
  'leonardo.ai',
  'ideogram',
  'synthid',
  'made with google ai',
  'cfg scale',
  'negative prompt',
];

const text = (buf) => new TextDecoder('latin1').decode(buf).toLowerCase();

async function metadataLooksAI(file) {
  const HEAD = 768 * 1024;
  const TAIL = 128 * 1024;
  const head = text(await file.slice(0, HEAD).arrayBuffer());
  const tail = file.size > HEAD ? text(await file.slice(Math.max(HEAD, file.size - TAIL)).arrayBuffer()) : '';
  const hay = `${head}\n${tail}`;
  return AI_MARKERS.some((m) => hay.includes(m));
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That photo could not be opened. Try a JPG, PNG or WebP photo.'));
    };
    img.src = url;
  });
}

/** Throws an Error with a friendly message when the file is not an acceptable real photo. Returns the decoded image. */
export async function checkRealPhoto(file) {
  if (!file) throw new Error('Please choose a photo.');
  const typeOk = ALLOWED.test(file.type || '') || (!file.type && ALLOWED_EXT.test(file.name || ''));
  if (!typeOk) throw new Error('Please choose a normal photo (JPG, PNG or WebP) from your gallery or camera.');
  if (file.size > MAX_BYTES) throw new Error('That photo is too large. Pick one under 25 MB.');
  if (file.size < 8 * 1024) throw new Error('That picture is too small to be a real photo.');

  let ai = false;
  try {
    ai = await metadataLooksAI(file);
  } catch {
    ai = false; // could not read the bytes — the decode step below reports the real problem
  }
  if (ai) throw new Error('This looks like an AI-generated image. Fryyday only accepts real photos.');

  const img = await loadImage(file);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (Math.min(w, h) < MIN_SIDE) throw new Error('That photo is too small. Pick one that is at least 300 px wide.');
  if (Math.max(w, h) / Math.min(w, h) > 3) throw new Error('That picture is too narrow to be a normal photo.');
  return img;
}

function draw(img, sx, sy, sw, sh, dw, dh) {
  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not process that photo.');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, dw, dh);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return canvas.toDataURL('image/jpeg', 0.82);
}

/** Gallery photo: keeps the original shape, longest side shrunk to `maxSide`. Returns a JPEG data URL. */
export async function preparePhoto(file, maxSide = 960) {
  const img = await checkRealPhoto(file);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const k = Math.min(1, maxSide / Math.max(w, h));
  return draw(img, 0, 0, w, h, Math.round(w * k), Math.round(h * k));
}

/** Profile picture: centre-cropped square. Returns a JPEG data URL. */
export async function prepareAvatar(file, size = 320) {
  const img = await checkRealPhoto(file);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const s = Math.min(w, h);
  return draw(img, (w - s) / 2, (h - s) / 2, s, s, size, size);
}
