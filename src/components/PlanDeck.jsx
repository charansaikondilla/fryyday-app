import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion';
import { BadgeCheck, CalendarDays, Check, Info, MapPin, Navigation, RotateCcw, Sparkles, Star, Users, X } from 'lucide-react';
import { ACTIVITIES } from '../data/catalog';
import { personDetails } from '../data/profiles';
import { discoverPlans, getPerson, myRole, spotsLeft, useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { formatWhen } from '../lib/dates';
import { useNav } from '../lib/nav';
import { cx, firstName } from '../lib/utils';
import { Avatar, AvatarStack, Img } from './ui';
import { ACTIVITY_ICONS } from './icons';

const SWIPE_X = 110;
const FLY = { join: { x: 560, y: 40 }, skip: { x: -560, y: 40 } };
const key = (planId) => `plan:${planId}`;

/** "near KBR Park" style subtitle: activity + venue. */
function nearLine(plan) {
  const act = ACTIVITIES[plan.activity]?.label || 'Plan';
  return `${act} near ${plan.venue}`;
}

/* --------------------------------------------------------------------------
   One plan card: plan on top, host + members below
   -------------------------------------------------------------------------- */

function PlanCard({ plan, top, depth, onSwipe, onOpen, onHost }) {
  const { state } = useStore();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 0, 260], [-14, 0, 14]);
  const joinOpacity = useTransform(x, [30, SWIPE_X], [0, 1]);
  const skipOpacity = useTransform(x, [-SWIPE_X, -30], [1, 0]);
  const dragged = useRef(false);

  const host = personDetails(plan.hostId) || getPerson(state, plan.hostId);
  const members = plan.attendees.map((id) => getPerson(state, id));
  const going = plan.attendees.length + 1; // + host
  const left = spotsLeft(plan);
  const Icon = ACTIVITY_ICONS[plan.activity];

  const tapGuard = (fn) => (e) => {
    e.stopPropagation();
    if (!dragged.current) fn();
  };

  return (
    <motion.article
      className={cx('swipe-card plan-card', top && 'is-top')}
      style={{ x, rotate, zIndex: 10 - depth }}
      initial={{ scale: 0.9, y: 30, opacity: 0 }}
      animate={{ scale: 1 - depth * 0.05, y: depth * 14, opacity: depth > 1 ? 0 : 1 }}
      exit={(dir) => ({ ...(FLY[dir] || FLY.skip), zIndex: 20, opacity: 0, transition: { duration: 0.38, ease: [0.32, 0.72, 0, 1] } })}
      transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      drag={top ? 'x' : false}
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      dragSnapToOrigin
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(_, info) => {
        if (info.offset.x > SWIPE_X || info.velocity.x > 650) onSwipe('join');
        else if (info.offset.x < -SWIPE_X || info.velocity.x < -650) onSwipe('skip');
        setTimeout(() => (dragged.current = false), 60);
      }}
      aria-hidden={!top}
    >
      {/* ---- Plan ---- */}
      <div className="pc-hero" onClick={top ? tapGuard(() => onOpen(plan.id)) : undefined}>
        <Img src={plan.heroImage || plan.image} alt="" activity={plan.activity} className="pc-img" eager={top} />
        <div className="pc-scrim" />
        <span className="pc-activity">
          {Icon && <Icon size={14} />}
          {ACTIVITIES[plan.activity]?.label || 'Plan'}
        </span>
        <span className={cx('pc-spots', left <= 2 && 'hot')}>{left > 0 ? `${left} spot${left === 1 ? '' : 's'} left` : 'Full · waitlist'}</span>
        <div className="pc-hero-text">
          <h2 className="pc-title">{plan.title}</h2>
          <p className="pc-near">
            <MapPin size={15} strokeWidth={2.4} /> {nearLine(plan)}
          </p>
        </div>
      </div>

      {top && (
        <>
          <motion.span className="swipe-stamp like" style={{ opacity: joinOpacity }}>
            Join
          </motion.span>
          <motion.span className="swipe-stamp nope" style={{ opacity: skipOpacity }}>
            Skip
          </motion.span>
        </>
      )}

      <div className="pc-body">
        <div className="pc-facts">
          <span>
            <CalendarDays size={15} strokeWidth={2.3} /> {formatWhen(plan.start)}
          </span>
          <span>
            <Navigation size={14} strokeWidth={2.4} /> {plan.km} km · {plan.area}
          </span>
        </div>

        {/* ---- Host details ---- */}
        <button type="button" className="pc-host" onClick={top ? tapGuard(() => onHost(plan.hostId)) : undefined} tabIndex={top ? 0 : -1}>
          <Avatar person={host} size={44} />
          <span className="grow" style={{ minWidth: 0 }}>
            <small>Hosted by</small>
            <strong className="ellipsis">
              <span className="ellipsis">
                {host.name}
                {host.age ? <span className="pc-age">, {host.age}</span> : null}
              </span>
              {host.verified && <BadgeCheck size={16} strokeWidth={2.5} className="pc-verified" aria-label="Verified" />}
            </strong>
            <span className="pc-host-meta">
              <MapPin size={13} strokeWidth={2.4} /> {host.area}
              {host.rating ? (
                <>
                  <i />
                  <Star size={12} strokeWidth={2.4} fill="currentColor" /> {host.rating}
                </>
              ) : null}
            </span>
          </span>
        </button>

        {/* ---- Members ---- */}
        <div className="pc-members">
          <AvatarStack people={[host, ...members]} size={30} max={5} ring="var(--surface)" />
          <span className="grow pc-members-text">
            <strong>
              <Users size={14} strokeWidth={2.5} /> {going}/{plan.capacity + 1} going
            </strong>
            <small className="ellipsis">{members.length ? members.slice(0, 2).map((m) => firstName(m.name)).join(', ') + (members.length > 2 ? ` +${members.length - 2}` : '') : 'Be the first to join'}</small>
          </span>
        </div>

        {plan.about && <p className="pc-about">{plan.about}</p>}
      </div>
    </motion.article>
  );
}

/* --------------------------------------------------------------------------
   Deck
   -------------------------------------------------------------------------- */

export default function PlanDeck({ filter = 'all' }) {
  const nav = useNav();
  const toast = useToast();
  const store = useStore();
  const { state } = store;
  const [history, setHistory] = useState([]);
  const [exitDir, setExitDir] = useState('skip');
  const busy = useRef(false);

  const swipes = state.swipes || {};
  const deck = useMemo(
    () => discoverPlans(state, { filter, when: 'any' }).filter((p) => myRole(state, p) === 'none' && !swipes[key(p.id)]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.plans, state.joins, state.blocked, state.user.city, swipes, filter],
  );
  const shown = deck.slice(0, 3);
  const top = shown[0];

  const doSwipe = (dir) => {
    if (!top || busy.current) return;
    busy.current = true;
    setTimeout(() => (busy.current = false), 260);
    setExitDir(dir);
    const plan = top;
    requestAnimationFrame(() => {
      store.swipe(key(plan.id), dir);
      setHistory((h) => [...h, { id: plan.id, dir }].slice(-20));
      if (dir === 'join') {
        const host = getPerson(state, plan.hostId);
        const res = store.requestJoin(plan.id, 'Hi! I’d love to join this plan 🙌');
        toast.show(
          res === 'waitlist'
            ? { title: 'Added to the waitlist', body: plan.title, avatar: host.avatar, icon: 'bell', to: `/plan/${plan.id}/waitlist` }
            : { title: 'Request sent', body: `${firstName(host.name)} will review it shortly.`, avatar: host.avatar, icon: 'bell', to: `/plan/${plan.id}` },
        );
      }
    });
  };

  const undo = () => {
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    if (last.dir === 'join') store.cancelRequest(last.id);
    store.undoSwipe(key(last.id));
  };

  const startOver = () => {
    store.resetSwipes();
    setHistory([]);
  };

  return (
    <div className="deck">
      <div className="deck-stack plan-stack">
        <AnimatePresence custom={exitDir} initial={false}>
          {shown
            .map((p, i) => (
              <PlanCard
                key={p.id}
                plan={p}
                top={i === 0}
                depth={i}
                onSwipe={doSwipe}
                onOpen={(id) => nav.go(`/plan/${id}`)}
                onHost={(id) => nav.go(`/person/${id}`)}
              />
            ))
            .reverse()}
        </AnimatePresence>

        {!top && (
          <motion.div className="deck-empty" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
            <span className="deck-empty-icon">
              <Sparkles size={34} strokeWidth={2} />
            </span>
            <h3 className="t-h2 mt-12">You’ve seen every plan</h3>
            <p className="t-sub mt-4">{state.user.city !== 'Hyderabad' ? `Plans in ${state.user.city} are coming soon.` : 'Check back soon, or start your own plan.'}</p>
            <div className="col gap-10 mt-20" style={{ width: '100%' }}>
              <button type="button" className="btn btn-primary btn-block" onClick={() => nav.go('/create')}>
                Create a plan
              </button>
              <button type="button" className="btn btn-outline btn-block" onClick={startOver}>
                <RotateCcw size={18} strokeWidth={2.4} /> See plans again
              </button>
            </div>
          </motion.div>
        )}
      </div>

      <div className="deck-actions" aria-label="Plan actions">
        <motion.button type="button" className="deck-btn sm undo" aria-label="Undo" disabled={!history.length} onClick={undo} whileTap={{ scale: 0.85, rotate: -40 }}>
          <RotateCcw size={20} strokeWidth={2.6} />
        </motion.button>
        <motion.button type="button" className="deck-btn nope" aria-label="Skip plan" disabled={!top} onClick={() => doSwipe('skip')} whileTap={{ scale: 0.85 }}>
          <X size={30} strokeWidth={3} />
        </motion.button>
        <motion.button type="button" className="deck-btn like" aria-label="Ask to join" disabled={!top} onClick={() => doSwipe('join')} whileTap={{ scale: 0.85 }}>
          <Check size={32} strokeWidth={3} />
        </motion.button>
        <motion.button type="button" className="deck-btn sm msg" aria-label="Plan details" disabled={!top} onClick={() => top && nav.go(`/plan/${top.id}`)} whileTap={{ scale: 0.85 }}>
          <Info size={21} strokeWidth={2.5} />
        </motion.button>
      </div>
      <p className="t-cap t-center mt-8">
        {deck.length ? `${deck.length} plan${deck.length === 1 ? '' : 's'} nearby · ` : ''}swipe right to join · left to skip
      </p>
    </div>
  );
}
