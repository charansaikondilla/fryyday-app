import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { MAX_GALLERY_PHOTOS, preparePhoto } from '../lib/photos';
import { uploadPhoto } from '../lib/photoStore';
import { useToast } from '../context/ToastContext';
import { cx } from '../lib/utils';

/** Full-screen photo viewer: swipe sideways through the pictures, tap ✕ to close. */
function Viewer({ photos, start, onClose, onRemove }) {
  const [host, setHost] = useState(null);
  const trackRef = useRef(null);
  const [index, setIndex] = useState(start);

  useEffect(() => {
    setHost(document.getElementById('app'));
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const el = trackRef.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, [host, start]);

  if (!host) return null;
  return createPortal(
    <motion.div className="viewer" role="dialog" aria-modal="true" aria-label="Photo viewer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="viewer-top">
        <button type="button" className="viewer-btn" onClick={onClose} aria-label="Close">
          <X size={22} strokeWidth={2.4} />
        </button>
        <span className="viewer-count">
          {Math.min(index + 1, photos.length)} / {photos.length}
        </span>
        {onRemove ? (
          <button
            type="button"
            className="viewer-btn"
            aria-label="Delete this photo"
            onClick={() => {
              const i = Math.min(index, photos.length - 1);
              onRemove(i);
              if (photos.length <= 1) onClose();
              else setIndex(Math.max(0, i - 1));
            }}
          >
            <Trash2 size={20} strokeWidth={2.3} />
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </div>
      <div
        className="viewer-track"
        ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {photos.map((src, i) => (
          <div className="viewer-slide" key={`${i}-${src.length}`}>
            <img src={src} alt={`Photo ${i + 1}`} draggable={false} />
          </div>
        ))}
      </div>
    </motion.div>,
    host,
  );
}

/**
 * A normal photo gallery: a grid of real pictures from the phone's gallery or camera.
 * `editable` shows the add tile and lets the owner delete photos.
 */
export default function PhotoGallery({ photos = [], editable = false, onAdd, onRemove, title = 'Photos', className }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(-1);
  const room = MAX_GALLERY_PHOTOS - photos.length;

  const onFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (room <= 0) {
      toast.show({ title: 'Gallery is full', body: `You can keep up to ${MAX_GALLERY_PHOTOS} photos. Delete one to add another.`, icon: 'alert' });
      return;
    }
    setBusy(true);
    const added = [];
    const problems = [];
    for (const f of files.slice(0, room)) {
      try {
        // Stored on Cloudflare R2 when signed in to the server; otherwise kept on this device.
        added.push((await uploadPhoto(await preparePhoto(f))).url);
      } catch (err) {
        problems.push(err.message);
      }
    }
    setBusy(false);
    if (added.length) {
      onAdd(added);
      toast.show({ title: added.length === 1 ? 'Photo added' : `${added.length} photos added`, icon: 'check' });
    }
    if (problems.length) toast.show({ title: 'Couldn’t use a photo', body: problems[0], icon: 'alert', tone: 'danger' });
    else if (files.length > room) toast.show({ title: 'Gallery is full', body: `Only the first ${room} fit.`, icon: 'alert' });
  };

  if (!editable && !photos.length) return null;

  return (
    <section className={cx('gal', className)} aria-label={title}>
      <div className="gal-head">
        <h3 className="gal-title">{title}</h3>
        <span className="gal-count">
          {photos.length}/{MAX_GALLERY_PHOTOS}
        </span>
      </div>
      <div className="gal-grid">
        {photos.map((src, i) => (
          <motion.button key={`${i}-${src.length}`} type="button" className="gal-tile" onClick={() => setOpen(i)} whileTap={{ scale: 0.96 }} aria-label={`Open photo ${i + 1}`} layout>
            <img src={src} alt="" loading="lazy" draggable={false} />
          </motion.button>
        ))}
        {editable && room > 0 && (
          <button type="button" className="gal-tile gal-add" onClick={() => fileRef.current?.click()} disabled={busy} aria-label="Add photos from your gallery">
            {busy ? <span className="spinner" /> : <ImagePlus size={26} strokeWidth={2} />}
            <span>{busy ? 'Checking…' : 'Add photos'}</span>
          </button>
        )}
      </div>
      {editable && (
        <p className="gal-note">
          Real photos only — pick them from your phone’s gallery or take one with the camera. AI-generated pictures are rejected.
        </p>
      )}
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={onFiles} />
      <AnimatePresence>{open >= 0 && photos.length > 0 && <Viewer key="viewer" photos={photos} start={Math.min(open, photos.length - 1)} onClose={() => setOpen(-1)} onRemove={editable ? onRemove : null} />}</AnimatePresence>
    </section>
  );
}
