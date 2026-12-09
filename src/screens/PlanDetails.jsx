import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Coffee,
  Ellipsis,
  Flag,
  Heart,
  Hourglass,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Navigation,
  Pencil,
  Share2,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { ACTIVITIES } from '../data/catalog';
import { getPerson, myRole, spotsLeft, useStore, ME } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useStatusTone } from '../context/FrameContext';
import { personDetails } from '../data/profiles';
import { IMG } from '../data/images';
import { daysFromToday, formatDay, formatTime, formatWhen } from '../lib/dates';
import { useNav } from '../lib/nav';
import { fadeUp, stagger } from '../lib/motion';
import VoteControl, { VoteSummary, ViewCount } from '../components/Vote';
import { cx, downloadFile, firstName, mapsUrl, openExternal, planToIcs, shareOrCopy } from '../lib/utils';
import Logo from '../components/Logo';
import { Screen, TopBar } from '../components/Screen';
import { ActivityIcon, Avatar, Img, Sheet } from '../components/ui';

const EXPECT = {
  coffee: [[Coffee, 'Good coffee'], [Users, 'New people'], [MessageCircle, 'Casual chats'], [Sparkles, 'Chill vibes']],
  walk: [[Sparkles, 'Fresh air'], [Users, 'New people'], [MessageCircle, 'Easy chats'], [Smile, 'Good vibes']],
  default: [[Smile, 'Good vibes'], [Users, 'New people'], [MessageCircle, 'Casual chats'], [Sparkles, 'Fun times']],
};
const GALLERY = {
  coffee: ['latte-closeup', 'friends-cafe', 'cafe-table', 'cafe-terrace'],
  walk: ['sunset-walk', 'park-friends', 'park-path', 'evening-walk'],
  pickleball: ['pickleball-court', 'pickleball-player', 'people-pickleball', 'tile-pickleball'],
  sports: ['pickleball-court', 'pickleball-player', 'people-pickleball', 'tile-pickleball'],
  movies: ['popcorn', 'people-movies', 'tile-movies'],
  food: ['people-food', 'tile-food', 'cafe-table'],
  default: ['friends-cafe', 'coffee-crew', 'cafe-terrace'],
};
const REVIEWERS = ['meera', 'rohit', 'megha', 'rahul'];
const REVIEW_NAMES = { meera: 'Meera J.', rohit: 'Rohit N.', megha: 'Megha S.', rahul: 'Rahul V.' };
const REVIEW_TEXT = ['Really fun and welcoming meetup! Great people and convos.', 'Super relaxed vibe — I made two new friends.', 'Well organised, and the host made everyone feel included.'];

const QUICK = ['Would love to join you!', 'Count me in 🙌', 'First time on Fryyday 👋', 'Can I bring a friend?'];

export function NotFound({ what = 'plan' }) {
  const nav = useNav();
  return (
    <Screen header={<TopBar back />}>
      <div className="empty">
        <h3>That {what} isn’t here</h3>
        <p>It may have been removed.</p>
        <button type="button" className="btn btn-primary mt-24" onClick={() => nav.go('/discover')}>
          Discover plans
        </button>
      </div>
    </Screen>
  );
}

export default function PlanDetails() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNav();
  const toast = useToast();
  const store = useStore();
  const { state } = store;
  const plan = state.plans[id];
  const [requestOpen, setRequestOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(params.get('cancel') === '1');
  const [hostOpen, setHostOpen] = useState(false);
  const [note, setNote] = useState(QUICK[0]);
  const [reason, setReason] = useState('');
  const [galIdx, setGalIdx] = useState(0);
  const [allReviews, setAllReviews] = useState(false);
  const galRef = useRef(null);
  useStatusTone('auto');

  useEffect(() => {
    if (plan) store.recordView(plan.id);
    // count a view once when the plan is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (params.get('cancel') === '1') setParams({}, { replace: true });
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!plan) return <NotFound />;

  const role = myRole(state, plan);
  const host = getPerson(state, plan.hostId);
  const left = spotsLeft(plan);
  const isToday = daysFromToday(plan.start) === 0;
  const saved = state.saved.includes(plan.id);
  const attendees = plan.attendees.map((a) => getPerson(state, a));
  const pendingIn = state.requests.filter((r) => r.dir === 'in' && r.planId === plan.id && r.status === 'pending').length;
  const reviewed = Boolean(state.reviews[plan.id]);
  const checkedIn = Boolean(state.checkins[plan.id]);
  const hostInfo = personDetails(plan.hostId);
  const hostAge = hostInfo?.age;
  const hostVerified = Boolean(hostInfo?.verified) || host.isMe;
  const canSeeGuests = role === 'host' || role === 'joined';
  const expect = EXPECT[plan.activity] || EXPECT.default;
  const gallery = (GALLERY[plan.activity] || GALLERY.default).map((k) => IMG[k]).filter(Boolean);
  const reviewsList = REVIEWERS.filter((rid) => rid !== plan.hostId)
    .slice(0, 3)
    .map((rid, i) => ({ id: rid, person: getPerson(state, rid), name: REVIEW_NAMES[rid] || getPerson(state, rid).name, text: REVIEW_TEXT[i], when: ['2 weeks ago', '1 month ago', '2 months ago'][i] }));

  const toggleSave = () => {
    const now = store.toggleSave(plan.id);
    toast.show({ title: now ? 'Saved' : 'Removed from saved', body: plan.title, icon: 'heart' });
  };

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/plan/${plan.id}`;
    const res = await shareOrCopy({ title: plan.title, text: `Join me for “${plan.title}” on Fryyday`, url });
    if (res === 'copied') toast.show({ title: 'Link copied', body: 'Share it anywhere.', icon: 'link' });
  };

  const addToCalendar = () => {
    downloadFile(`${plan.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.ics`, planToIcs(plan), 'text/calendar');
    toast.show({ title: 'Added to calendar', body: 'Open the downloaded file to save it.', icon: 'check' });
  };

  const directions = () => {
    if (!openExternal(mapsUrl(`${plan.venue}, ${plan.area}, Hyderabad`))) {
      toast.show({ title: 'Pop-up blocked', body: 'Allow pop-ups to open directions.', icon: 'alert' });
    }
  };

  const sendRequest = () => {
    const res = store.requestJoin(plan.id, note.trim() || QUICK[0]);
    setRequestOpen(false);
    if (res === 'waitlist') nav.go(`/plan/${plan.id}/waitlist`);
    else toast.show({ title: 'Request sent', body: `${firstName(host.name)} will review it shortly.`, avatar: host.avatar, icon: 'bell' });
  };

  const footer = (() => {
    if (plan.status === 'cancelled') {
      return (
        <button type="button" className="btn btn-primary btn-block btn-lg" onClick={() => nav.go('/discover')}>
          Find another plan
        </button>
      );
    }
    if (plan.status === 'past') {
      return reviewed ? (
        <div className="cta-note">
          <Star size={18} strokeWidth={2.4} fill="currentColor" /> You rated this meetup {state.reviews[plan.id].rating}/5
        </div>
      ) : (
        <button type="button" className="btn btn-primary btn-block btn-lg shine" onClick={() => nav.go(`/plan/${plan.id}/review`)}>
          <Star size={19} strokeWidth={2.4} /> Rate this meetup
        </button>
      );
    }
    if (role === 'host') {
      return (
        <div className="row gap-10">
          <button type="button" className="btn btn-outline btn-lg" style={{ flex: 'none', width: 58, padding: 0 }} aria-label="Invite friends" onClick={() => nav.go(`/plan/${plan.id}/invite`)}>
            <UserPlus size={20} strokeWidth={2.3} />
          </button>
          <button type="button" className="btn btn-primary btn-lg grow shine" onClick={() => nav.go('/inbox')}>
            Manage requests{pendingIn ? ` (${pendingIn})` : ''}
          </button>
        </div>
      );
    }
    if (role === 'joined') {
      return (
        <div className="row gap-10">
          <button type="button" className="btn btn-outline btn-lg grow" onClick={() => nav.go(`/chat/${plan.chatId}`)}>
            <MessageCircle size={19} strokeWidth={2.3} /> Group chat
          </button>
          {isToday ? (
            <button type="button" className="btn btn-primary btn-lg grow shine" onClick={() => nav.go(`/plan/${plan.id}/checkin`)}>
              {checkedIn ? 'Checked in ✓' : 'Check in'}
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-lg grow" onClick={() => nav.go(`/plan/${plan.id}/invite`)}>
              <UserPlus size={19} strokeWidth={2.3} /> Invite
            </button>
          )}
        </div>
      );
    }
    if (role === 'pending') {
      return (
        <div className="col gap-8" style={{ alignItems: 'center' }}>
          <div className="btn btn-soft btn-block btn-lg pending-btn" aria-live="polite">
            <motion.span animate={{ rotate: [0, 180, 180, 360] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }} style={{ display: 'grid' }}>
              <Hourglass size={19} strokeWidth={2.3} />
            </motion.span>
            Waiting for {firstName(host.name)}…
          </div>
          <button type="button" className="text-link" style={{ fontSize: 13.5 }} onClick={() => store.cancelRequest(plan.id)}>
            Cancel request
          </button>
        </div>
      );
    }
    if (role === 'waitlist') {
      return (
        <button type="button" className="btn btn-soft btn-block btn-lg" onClick={() => nav.go(`/plan/${plan.id}/waitlist`)}>
          <Hourglass size={19} strokeWidth={2.3} /> You’re on the waitlist · #{state.waitlist[plan.id] || 2}
        </button>
      );
    }
    return (
      <div className="pd-cta">
        <button type="button" className="pd-round lg" aria-label="Not for me" onClick={() => nav.back('/discover')}>
          <X size={22} strokeWidth={2.4} />
        </button>
        {left > 0 ? (
          <button type="button" className="btn btn-primary btn-lg grow shine" onClick={() => setRequestOpen(true)}>
            <UserPlus size={20} strokeWidth={2.4} /> Ask to Join
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-lg grow"
            onClick={() => {
              store.requestJoin(plan.id, 'Please add me to the waitlist!');
              nav.go(`/plan/${plan.id}/waitlist`);
            }}
          >
            Join waitlist
          </button>
        )}
        <button type="button" className={cx('pd-round lg', saved && 'on')} aria-label={saved ? 'Remove from saved' : 'Save plan'} aria-pressed={saved} onClick={toggleSave}>
          <Heart size={21} strokeWidth={2.3} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
    );
  })();

  const statusPill =
    plan.status === 'cancelled' ? (
      <span className="pill pill-danger">Cancelled</span>
    ) : plan.status === 'past' ? (
      <span className="pill pill-glass">Past plan</span>
    ) : role === 'host' ? (
      <span className="pill pill-accent">You’re hosting</span>
    ) : role === 'joined' ? (
      <span className="pill pill-accent">You’re in</span>
    ) : role === 'pending' ? (
      <span className="pill pill-glass">Request sent</span>
    ) : left <= 0 ? (
      <span className="pill pill-glass">Full · waitlist open</span>
    ) : left <= 3 ? (
      <span className="pill pill-accent">{left} spots left</span>
    ) : null;

  return (
    <Screen
      glow={false}
      className="pd-screen"
      noBody
      header={
        <div className="pd-head">
          <div className="pd-brand">
            <Logo size={26} />
            <span className="pd-city">
              <MapPin size={15} strokeWidth={2.4} /> {state.user.city || 'Hyderabad'} <ChevronDown size={15} strokeWidth={2.4} />
            </span>
          </div>
          <div className="pd-nav">
            <button type="button" className="pd-round" aria-label="Back" onClick={() => nav.back('/discover')}>
              <ArrowLeft size={21} strokeWidth={2.3} />
            </button>
            <div className="row gap-10">
              <button type="button" className="pd-round" aria-label="Share plan" onClick={share}>
                <Share2 size={19} strokeWidth={2.2} />
              </button>
              <button type="button" className={cx('pd-round', saved && 'on')} aria-label={saved ? 'Remove from saved' : 'Save plan'} aria-pressed={saved} onClick={toggleSave}>
                <Bookmark size={19} strokeWidth={2.3} fill={saved ? 'currentColor' : 'none'} />
              </button>
              {(role === 'host' || role === 'joined' || role === 'none' || role === 'pending') && plan.status !== 'cancelled' && (
                <button type="button" className="pd-round" aria-label="More options" onClick={() => setMenuOpen(true)}>
                  <Ellipsis size={20} strokeWidth={2.4} />
                </button>
              )}
            </div>
          </div>
        </div>
      }
      footer={footer}
    >
      <motion.div className="pd" variants={stagger(0.05, 0.05)} initial="hidden" animate="show">
        <motion.div variants={fadeUp} className="pd-hero">
          <Img src={plan.heroImage || plan.image} alt="" activity={plan.activity} eager style={{ position: 'absolute', inset: 0 }} />
          <div className="pd-hero-tags">
            <span className="pd-tag is-accent">
              <ActivityIcon activity={plan.activity} size={16} strokeWidth={2.3} />
              {ACTIVITIES[plan.activity]?.label || 'Plan'} &amp; Hangout
            </span>
            <span className="pd-tag">
              <Users size={16} strokeWidth={2.3} /> Friendship
            </span>
            {statusPill}
          </div>
        </motion.div>

        <motion.div variants={fadeUp} className="pd-titlewrap">
          <h1 className="pd-title">{plan.title}</h1>
          <svg className="pd-spark" viewBox="0 0 40 40" aria-hidden="true">
            <path d="M6 8 L20 3" />
            <path d="M12 19 L33 11" />
            <path d="M16 31 L28 28" />
          </svg>
        </motion.div>
        <motion.p variants={fadeUp} className="pd-sub">
          {plan.about}
        </motion.p>

        {plan.status === 'cancelled' && (
          <motion.div variants={fadeUp} className="note" style={{ boxShadow: 'inset 0 0 0 1.5px rgba(255,92,92,.5)' }}>
            <XCircle size={20} strokeWidth={2.2} style={{ color: 'var(--danger)' }} />
            This plan was cancelled{plan.cancelReason ? ` — ${plan.cancelReason}` : ''}.
          </motion.div>
        )}

        <motion.div variants={fadeUp} className="pd-facts">
          <button type="button" className="pd-fact" onClick={addToCalendar} aria-label="Add to calendar">
            <CalendarDays size={26} strokeWidth={1.8} />
            <span>
              <small>Date &amp; Time</small>
              <strong>{formatDay(plan.start)}, {formatTime(plan.start)}</strong>
            </span>
          </button>
          <button type="button" className="pd-fact" onClick={directions} aria-label="Get directions">
            <MapPin size={26} strokeWidth={1.8} />
            <span>
              <small>Location</small>
              <strong>{plan.area}</strong>
              <small>{plan.km} km away</small>
            </span>
          </button>
          <button type="button" className="pd-fact" onClick={() => document.getElementById('pd-guests')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} aria-label="Group size">
            <Users size={26} strokeWidth={1.8} />
            <span>
              <small>Group Size</small>
              <strong>{plan.attendees.length + 1} of {plan.capacity + 1} spots</strong>
            </span>
          </button>
        </motion.div>

        {plan.status !== 'cancelled' && (
          <motion.div variants={fadeUp} className="vote-panel">
            <div style={{ minWidth: 0 }}>
              <h4>{plan.hostId === ME ? 'How people rate your plan' : 'Worth going?'}</h4>
              <VoteSummary plan={plan} />
              <ViewCount plan={plan} className="t-cap mt-4" size={14} />
            </div>
            <VoteControl plan={plan} variant="solid" />
          </motion.div>
        )}

        <motion.section variants={fadeUp} className="pd-sec">
          <h3 className="pd-h">Meet your host</h3>
          <div className="pd-card pd-host">
            <div className="pd-host-top">
              <Avatar person={host} size={66} ring />
              <div className="pd-host-info">
                <strong>
                  {host.isMe ? 'You' : firstName(host.name)}
                  {hostAge ? `, ${hostAge}` : ''}
                  {hostVerified && <BadgeCheck className="pd-verified" size={20} strokeWidth={2.4} />}
                </strong>
                <span className="pd-host-line">
                  <MapPin size={14} strokeWidth={2.2} /> {host.area}, Hyderabad
                </span>
                <span className="pd-host-bio">{host.bio}</span>
              </div>
              {!host.isMe && (
                <button type="button" className="pd-viewprofile" onClick={() => nav.go(`/person/${host.id}`)}>
                  View Profile <ChevronRight size={16} strokeWidth={2.6} />
                </button>
              )}
            </div>
            <div className="pd-stats">
              <span>
                <Star size={18} strokeWidth={2} fill="var(--accent)" color="var(--accent-ink)" />
                <b>{host.rating || '4.8'}</b> · {host.plansHosted || 12} meetups
              </span>
              <span>
                <CalendarDays size={18} strokeWidth={2} /> {host.plansHosted || 4} hosted
              </span>
              <span>
                <ShieldCheck size={18} strokeWidth={2} /> {hostVerified ? 'Verified' : 'Member'}
              </span>
            </div>
          </div>
        </motion.section>

        <motion.section variants={fadeUp} className="pd-sec">
          <h3 className="pd-h">About this activity</h3>
          <p className="pd-p">{plan.about} Everyone is welcome to share ideas, talk about random topics, and just have a good time together.</p>
        </motion.section>

        <motion.section variants={fadeUp} className="pd-sec">
          <h3 className="pd-h">What to expect</h3>
          <div className="pd-expect">
            {expect.map(([Icon, label]) => (
              <div key={label} className="pd-expect-item">
                <span className="pd-expect-ico">
                  <Icon size={24} strokeWidth={1.9} />
                </span>
                {label}
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section variants={fadeUp} className="pd-sec">
          <h3 className="pd-h">Glimpses from past meetups</h3>
          <div className="pd-gallery" ref={galRef} onScroll={(e) => setGalIdx(Math.round(e.currentTarget.scrollLeft / 150))}>
            {gallery.map((src, i) => (
              <Img key={src + i} src={src} alt="" className="pd-shot" />
            ))}
          </div>
          <div className="pd-dots" aria-hidden="true">
            {gallery.map((_, i) => (
              <i key={i} className={i === Math.min(galIdx, gallery.length - 1) ? 'on' : ''} />
            ))}
          </div>
        </motion.section>

        <motion.section variants={fadeUp} className="pd-sec">
          <div className="pd-h-row">
            <h3 className="pd-h">Reviews ({reviewsList.length})</h3>
            <button type="button" className="pd-seeall" onClick={() => setAllReviews((v) => !v)}>
              {allReviews ? 'Show less' : 'See all'} <ChevronRight size={16} strokeWidth={2.6} />
            </button>
          </div>
          {(allReviews ? reviewsList : reviewsList.slice(0, 1)).map((r) => (
            <div key={r.id} className="pd-card pd-review">
              <Avatar person={r.person} size={46} />
              <div className="grow">
                <div className="pd-review-top">
                  <strong>{r.name}</strong>
                  <span className="pd-stars" aria-label="5 out of 5 stars">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <Star key={i} size={14} strokeWidth={2} fill="var(--accent)" color="var(--accent)" />
                    ))}
                  </span>
                  <small>{r.when}</small>
                </div>
                <p>“{r.text}”</p>
              </div>
            </div>
          ))}
        </motion.section>

        <motion.section variants={fadeUp} className="pd-sec">
          <h3 className="pd-h">Activity location</h3>
          <button type="button" className="pd-map" onClick={directions} aria-label={`Directions to ${plan.venue}`}>
            <svg className="pd-map-svg" viewBox="0 0 400 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <rect width="400" height="130" fill="var(--map-land)" />
              <path d="M0 96 C80 70 130 110 210 84 S340 60 400 78 L400 130 L0 130Z" fill="var(--map-park)" />
              <path d="M-10 40 L410 20" stroke="var(--map-road-major)" strokeWidth="9" fill="none" />
              <path d="M150 -10 L190 140" stroke="var(--map-road)" strokeWidth="6" fill="none" />
              <path d="M290 -10 L250 140" stroke="var(--map-road)" strokeWidth="5" fill="none" />
              <circle cx="300" cy="62" r="34" fill="var(--accent)" opacity="0.28" />
            </svg>
            <span className="pd-pin">
              <MapPin size={34} strokeWidth={2.2} fill="var(--accent)" color="var(--accent-ink)" />
            </span>
            <span className="pd-map-info">
              <strong>{plan.venue}</strong>
              <small>{plan.area}, Hyderabad</small>
              <small>{plan.km} km away</small>
            </span>
            <span className="pd-directions">
              <Navigation size={15} strokeWidth={2.4} fill="currentColor" /> Directions
            </span>
          </button>
        </motion.section>

        <motion.section variants={fadeUp} className="pd-sec" id="pd-guests">
          <h3 className="pd-h">Guest list</h3>
          {canSeeGuests ? (
            attendees.length ? (
              <div className="joiners">
                {attendees.map((p) => (
                  <button key={p.id} type="button" className="joiner" onClick={() => (p.isMe ? nav.go('/profile') : nav.go(`/person/${p.id}`))}>
                    <Avatar person={p} size={58} ring={p.id === ME} />
                    <span>{p.isMe ? 'You' : firstName(p.name)}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="pd-p">No one yet — be the first to join.</p>
            )
          ) : (
            <div className="pd-card pd-private">
              <span className="pd-lock">
                <Lock size={20} strokeWidth={2.2} />
              </span>
              <span>
                <strong>Private</strong>
                <small>Only approved members can see the guest list.</small>
              </span>
            </div>
          )}
        </motion.section>

        <motion.div variants={fadeUp} className="note mt-24">
          <ShieldCheck size={20} strokeWidth={2.2} />
          Public place · the host approves every request.
        </motion.div>
      </motion.div>

      {/* Request to join */}
      <Sheet
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title={`Say hi to ${firstName(host.name)}`}
        subtitle="A short note helps the host say yes."
        footer={
          <button type="button" className="btn btn-primary btn-block btn-lg shine" onClick={sendRequest}>
            Send request
          </button>
        }
      >
        <div className="chip-wrap">
          {QUICK.map((qr) => (
            <button key={qr} type="button" className={cx('chip sm', note === qr && 'is-active')} onClick={() => setNote(qr)}>
              {note === qr && <span className="chip-fill" />}
              {qr}
            </button>
          ))}
        </div>
        <textarea className="input textarea mt-12" rows={3} maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Message to the host" />
        <p className="t-cap mt-8">The group chat opens once you’re accepted.</p>
      </Sheet>

      {/* More menu */}
      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={plan.title}>
        <div className="list">
          <button type="button" className="list-row" onClick={() => { setMenuOpen(false); share(); }}>
            <Share2 className="row-icon" size={20} /> <span className="row-text">Share plan</span>
          </button>
          <button type="button" className="list-row" onClick={() => { setMenuOpen(false); addToCalendar(); }}>
            <CalendarPlus className="row-icon" size={20} /> <span className="row-text">Add to calendar</span>
          </button>
          <button type="button" className="list-row" onClick={() => { setMenuOpen(false); directions(); }}>
            <Navigation className="row-icon" size={20} /> <span className="row-text">Directions</span>
          </button>
          {role === 'host' && (
            <>
              <button type="button" className="list-row" onClick={() => { setMenuOpen(false); nav.go(`/plan/${plan.id}/edit`); }}>
                <Pencil className="row-icon" size={20} /> <span className="row-text">Edit plan</span>
              </button>
              <button type="button" className="list-row" onClick={() => { setMenuOpen(false); nav.go(`/plan/${plan.id}/invite`); }}>
                <UserPlus className="row-icon" size={20} /> <span className="row-text">Invite friends</span>
              </button>
              <button type="button" className="list-row danger" onClick={() => { setMenuOpen(false); setCancelOpen(true); }}>
                <Trash2 className="row-icon" size={20} /> <span className="row-text">Cancel plan</span>
              </button>
            </>
          )}
          {role === 'joined' && (
            <button
              type="button"
              className="list-row danger"
              onClick={() => {
                setMenuOpen(false);
                store.leavePlan(plan.id);
                toast.show({ title: 'You left the plan', body: plan.title, icon: 'check' });
              }}
            >
              <LogOut className="row-icon" size={20} /> <span className="row-text">Leave plan</span>
            </button>
          )}
          {role !== 'host' && (
            <button type="button" className="list-row danger" onClick={() => { setMenuOpen(false); nav.go(`/report?person=${plan.hostId}&plan=${plan.id}`); }}>
              <Flag className="row-icon" size={20} /> <span className="row-text">Report</span>
            </button>
          )}
        </div>
      </Sheet>

      {/* 26 — Cancel plan */}
      <Sheet open={cancelOpen} onClose={() => setCancelOpen(false)}>
        <div className="t-center">
          <h3 className="t-h2">Cancel this plan?</h3>
          <p className="t-sub mt-8">Everyone who joined will be notified.</p>
        </div>
        <label className="field mt-20">
          <span className="field-label">
            Reason <small>optional</small>
          </span>
          <textarea className="input textarea" rows={3} placeholder="e.g., Schedule changed…" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="col gap-10 mt-20">
          <button type="button" className="btn btn-outline btn-block btn-lg" onClick={() => setCancelOpen(false)}>
            Keep plan
          </button>
          <button
            type="button"
            className="btn btn-danger btn-block btn-lg"
            onClick={() => {
              store.cancelPlan(plan.id, reason.trim());
              setCancelOpen(false);
              toast.show({ title: 'Plan cancelled', body: `${plan.attendees.length} ${plan.attendees.length === 1 ? 'person was' : 'people were'} notified.`, icon: 'alert', tone: 'danger' });
            }}
          >
            Cancel plan
          </button>
        </div>
      </Sheet>

      {/* Host mini profile */}
      <Sheet open={hostOpen} onClose={() => setHostOpen(false)}>
        <div className="col" style={{ alignItems: 'center', textAlign: 'center' }}>
          <Avatar person={host} size={92} ring />
          <h3 className="t-h2 mt-12">{host.name}</h3>
          <p className="t-sub mt-4">
            <MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px' }} /> {host.area}
          </p>
          <p className="t-body mt-8">{host.bio}</p>
          <div className="row gap-8 mt-16">
            <span className="pill pill-soft">
              <Star size={13} strokeWidth={2.4} fill="currentColor" /> {host.rating}
            </span>
            <span className="pill pill-muted">{host.plansHosted} plans hosted</span>
          </div>
          <button type="button" className="btn btn-outline btn-block mt-20" onClick={() => { setHostOpen(false); nav.go(`/person/${host.id}`); }}>
            View profile
          </button>
        </div>
      </Sheet>
    </Screen>
  );
}
