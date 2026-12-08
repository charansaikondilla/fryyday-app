import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { BadgeCheck, Briefcase, Heart, Info, MapPin, MessageCircle, RotateCcw, Sparkles, Star, X } from 'lucide-react';
import { ACTIVITIES } from '../data/catalog';
import { DECK_IDS, personDetails } from '../data/profiles';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useNav } from '../lib/nav';
import { cx, firstName } from '../lib/utils';
import { Avatar } from './ui';
import { ACTIVITY_ICONS } from './icons';

const SWIPE_X = 110;
const SWIPE_Y = 120;
const FLY = { like: { x: 560, y: 40 }, nope: { x: -560, y: 40 }, super: { x: 0, y: -760 } };

/* --------------------------------------------------------------------------
   One card
   -------------------------------------------------------------------------- */

function PhotoBars({ count, index }) {
  if (count < 2) return null;
  return (
    <div className="swipe-bars">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cx('swipe-bar', i === index && 'on')} />
      ))}
    </div>
  );
}

function SwipeCard({ person, top, depth, onSwipe, onInfo }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-260, 0, 260], [-16, 0, 16]);
  const likeOpacity = useTransform(x, [30, SWIPE_X], [0, 1]);
  const nopeOpacity = useTransform(x, [-SWIPE_X, -30], [1, 0]);
  const superOpacity = useTransform(y, [-SWIPE_Y, -40], [1, 0]);
  const [photo, setPhoto] = useState(0);
  const dragged = useRef(false);

  const onDragEnd = (_, info) => {
    const { offset, velocity } = info;
    if (offset.x > SWIPE_X || velocity.x > 650) onSwipe('like');
    else if (offset.x < -SWIPE_X || velocity.x < -650) onSwipe('nope');
    else if (offset.y < -SWIPE_Y || velocity.y < -750) onSwipe('super');
  };

  // Tap the left / right side of the photo to flip through photos.
  const onTap = (e) => {
    if (dragged.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const left = e.clientX - rect.left < rect.width / 2;
    setPhoto((i) => Math.max(0, Math.min(person.photos.length - 1, i + (left ? -1 : 1))));
  };

  const interests = (person.interests || []).slice(0, 3);

  return (
    <motion.article
      className={cx('swipe-card', top && 'is-top')}
      style={{ x, y, rotate, zIndex: 10 - depth }}
      initial={{ scale: 0.9, y: 30, opacity: 0 }}
      animate={top ? { scale: 1, y: 0, opacity: 1 } : { scale: 1 - depth * 0.05, y: depth * 14, opacity: depth > 1 ? 0 : 1 }}
      exit={(dir) => ({ ...(FLY[dir] || FLY.nope), zIndex: 20, opacity: 0, transition: { duration: 0.38, ease: [0.32, 0.72, 0, 1] } })}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      drag={top}
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragSnapToOrigin
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(e, info) => {
        onDragEnd(e, info);
        setTimeout(() => (dragged.current = false), 60);
      }}
      whileDrag={{ cursor: 'grabbing' }}
      aria-hidden={!top}
    >
      <div className="swipe-photo" onClick={top ? onTap : undefined}>
        {person.photos.map((src, i) => (
          <img key={src} src={src} alt={i === photo ? `${person.name}, photo ${i + 1}` : ''} draggable={false} className={cx(i === photo && 'on')} />
        ))}
        <PhotoBars count={person.photos.length} index={photo} />
        <div className="swipe-scrim" />
      </div>

      {top && (
        <>
          <motion.span className="swipe-stamp like" style={{ opacity: likeOpacity }}>
            Like
          </motion.span>
          <motion.span className="swipe-stamp nope" style={{ opacity: nopeOpacity }}>
            Nope
          </motion.span>
          <motion.span className="swipe-stamp super" style={{ opacity: superOpacity }}>
            Super like
          </motion.span>
        </>
      )}

      <div className="swipe-info">
        <div className="row between" style={{ alignItems: 'flex-end', gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <h2 className="swipe-name">
              {firstName(person.name)}
              {person.age ? <span className="swipe-age">{person.age}</span> : null}
              {person.verified && <BadgeCheck size={22} strokeWidth={2.4} className="swipe-verified" aria-label="Verified" />}
            </h2>
            {person.job && (
              <p className="swipe-line">
                <Briefcase size={15} strokeWidth={2.3} /> <span className="ellipsis">{person.job}</span>
              </p>
            )}
            <p className="swipe-line">
              <MapPin size={15} strokeWidth={2.3} /> {person.area} · {person.km} km away
            </p>
          </div>
          <button
            type="button"
            className="swipe-info-btn"
            aria-label={`See ${firstName(person.name)}’s full profile`}
            onClick={(e) => {
              e.stopPropagation();
              onInfo(person.id);
            }}
          >
            <Info size={22} strokeWidth={2.4} />
          </button>
        </div>
        <p className="swipe-looking">
          <Sparkles size={14} strokeWidth={2.4} /> {person.lookingFor}
        </p>
        <div className="swipe-tags">
          {interests.map((i) => {
            const Icon = ACTIVITY_ICONS[i];
            return (
              <span key={i} className="swipe-tag">
                {Icon && <Icon size={13} />}
                {ACTIVITIES[i]?.label || i}
              </span>
            );
          })}
        </div>
      </div>
    </motion.article>
  );
}

/* --------------------------------------------------------------------------
   "It's a match" overlay
   -------------------------------------------------------------------------- */

function MatchOverlay({ person, me, onMessage, onClose }) {
  const host = typeof document !== 'undefined' ? document.getElementById('app') : null;
  if (!host) return null;
  return createPortal(
    <AnimatePresence>
      {person && (
        <motion.div key="match" className="match-overlay" role="dialog" aria-modal="true" aria-label="It’s a match" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="match-inner" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 22 }}>
            <motion.p className="match-kicker" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
              <Heart size={16} fill="currentColor" /> New connection
            </motion.p>
            <h2 className="match-title">It’s a match!</h2>
            <p className="match-sub">You and {firstName(person.name)} liked each other.</p>
            <div className="match-avatars">
              <motion.span initial={{ x: -60, rotate: -14, opacity: 0 }} animate={{ x: 0, rotate: -8, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}>
                <Avatar person={me} size={112} ring />
              </motion.span>
              <motion.span className="match-heart" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14, delay: 0.45 }}>
                <Heart size={22} fill="currentColor" strokeWidth={0} />
              </motion.span>
              <motion.span initial={{ x: 60, rotate: 14, opacity: 0 }} animate={{ x: 0, rotate: 8, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}>
                <Avatar person={person} size={112} ring />
              </motion.span>
            </div>
            <button type="button" className="btn btn-primary btn-block btn-lg shine mt-24" onClick={onMessage}>
              <MessageCircle size={20} strokeWidth={2.4} /> Send a message
            </button>
            <button type="button" className="btn btn-ghost btn-block mt-8" onClick={onClose}>
              Keep swiping
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    host,
  );
}

/* --------------------------------------------------------------------------
   Deck
   -------------------------------------------------------------------------- */

export default function SwipeDeck() {
  const nav = useNav();
  const toast = useToast();
  const { state, swipe, undoSwipe, resetSwipes, openDirectChat } = useStore();
  const [history, setHistory] = useState([]);
  const [exitDir, setExitDir] = useState('nope');
  const [match, setMatch] = useState(null);
  const busy = useRef(false);

  const swipes = state.swipes || {};
  const deck = useMemo(
    () =>
      DECK_IDS.filter((id) => !swipes[id] && !state.blocked.includes(id))
        .map(personDetails)
        .filter(Boolean),
    [swipes, state.blocked],
  );
  const shown = deck.slice(0, 3);
  const top = shown[0];
  const me = { id: 'me', name: state.user.name || 'You', avatar: state.user.photo };

  const doSwipe = (dir) => {
    if (!top || busy.current) return;
    busy.current = true;
    setTimeout(() => (busy.current = false), 260);
    setExitDir(dir);
    const person = top;
    // Let the exit direction reach AnimatePresence before the card is removed.
    requestAnimationFrame(() => {
      const matched = swipe(person.id, dir);
      setHistory((h) => [...h, person.id].slice(-20));
      if (matched) setTimeout(() => setMatch(person), 380);
      else if (dir === 'super') toast.show({ title: 'Super like sent', body: `${firstName(person.name)} will see you first.`, avatar: person.avatar, icon: 'heart' });
    });
  };

  const undo = () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    undoSwipe(last);
  };

  const message = (id) => {
    const chatId = openDirectChat(id);
    nav.go(`/chat/${chatId}`);
  };

  return (
    <div className="deck">
      <div className="deck-stack">
        <AnimatePresence custom={exitDir} initial={false}>
          {shown
            .map((p, i) => <SwipeCard key={p.id} person={p} top={i === 0} depth={i} onSwipe={doSwipe} onInfo={(id) => nav.go(`/person/${id}`)} />)
            .reverse()}
        </AnimatePresence>

        {!top && (
          <motion.div className="deck-empty" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <span className="deck-empty-icon">
              <Sparkles size={34} strokeWidth={2} />
            </span>
            <h3 className="t-h2 mt-12">You’re all caught up</h3>
            <p className="t-sub mt-4">You’ve seen everyone nearby. Check back soon for new people.</p>
            <div className="col gap-10 mt-20" style={{ width: '100%' }}>
              {(state.matches || []).length > 0 && (
                <button type="button" className="btn btn-primary btn-block" onClick={() => nav.tab('/inbox?tab=chats')}>
                  <MessageCircle size={18} strokeWidth={2.4} /> Open your chats
                </button>
              )}
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={() => {
                  resetSwipes();
                  setHistory([]);
                }}
              >
                <RotateCcw size={18} strokeWidth={2.4} /> Start over
              </button>
            </div>
          </motion.div>
        )}
      </div>

      <div className="deck-actions" aria-label="Swipe actions">
        <motion.button type="button" className="deck-btn sm undo" aria-label="Undo last swipe" disabled={!history.length} onClick={undo} whileTap={{ scale: 0.85, rotate: -40 }}>
          <RotateCcw size={20} strokeWidth={2.6} />
        </motion.button>
        <motion.button type="button" className="deck-btn nope" aria-label="Nope" disabled={!top} onClick={() => doSwipe('nope')} whileTap={{ scale: 0.85 }}>
          <X size={30} strokeWidth={3} />
        </motion.button>
        <motion.button type="button" className="deck-btn sm super" aria-label="Super like" disabled={!top} onClick={() => doSwipe('super')} whileTap={{ scale: 0.85 }}>
          <Star size={22} strokeWidth={2.4} fill="currentColor" />
        </motion.button>
        <motion.button type="button" className="deck-btn like" aria-label="Like" disabled={!top} onClick={() => doSwipe('like')} whileTap={{ scale: 0.85 }}>
          <Heart size={30} strokeWidth={2.6} fill="currentColor" />
        </motion.button>
        <motion.button type="button" className="deck-btn sm msg" aria-label={top ? `Message ${firstName(top.name)}` : 'Message'} disabled={!top} onClick={() => top && message(top.id)} whileTap={{ scale: 0.85 }}>
          <MessageCircle size={20} strokeWidth={2.6} />
        </motion.button>
      </div>
      <p className="t-cap t-center mt-8">Swipe right to like · left to pass · up to super like</p>

      <MatchOverlay
        person={match}
        me={me}
        onClose={() => setMatch(null)}
        onMessage={() => {
          const id = match.id;
          setMatch(null);
          message(id);
        }}
      />
    </div>
  );
}
