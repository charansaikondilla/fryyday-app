import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Ban,
  Briefcase,
  Check,
  Flag,
  GraduationCap,
  Heart,
  Languages,
  MapPin,
  MessageCircle,
  Sparkles,
  Star,
  UserPlus,
  X,
} from 'lucide-react';
import { ACTIVITIES } from '../data/catalog';
import { personDetails } from '../data/profiles';
import { getPerson, useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { useNav } from '../lib/nav';
import { fadeUp, stagger } from '../lib/motion';
import { cx, firstName } from '../lib/utils';
import { BackButton, Screen } from '../components/Screen';
import { PlanRow } from '../components/PlanCards';
import { ACTIVITY_ICONS } from '../components/icons';
import { NotFound } from './PlanDetails';

function Gallery({ person }) {
  const [i, setI] = useState(0);
  const photos = person.photos;
  const go = (d) => setI((v) => (v + d + photos.length) % photos.length);
  return (
    <div className="pp-gallery">
      <AnimatePresence initial={false}>
        <motion.img
          key={photos[i]}
          src={photos[i]}
          alt={`${person.name}, photo ${i + 1} of ${photos.length}`}
          draggable={false}
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
        />
      </AnimatePresence>
      {photos.length > 1 && (
        <>
          <div className="swipe-bars">
            {photos.map((p, n) => (
              <span key={p} className={cx('swipe-bar', n === i && 'on')} />
            ))}
          </div>
          <button type="button" className="pp-tap left" aria-label="Previous photo" onClick={() => go(-1)} />
          <button type="button" className="pp-tap right" aria-label="Next photo" onClick={() => go(1)} />
        </>
      )}
      <div className="swipe-scrim" />
      <div className="pp-hero-text">
        <h1 className="swipe-name">
          {firstName(person.name)}
          {person.age ? <span className="swipe-age">{person.age}</span> : null}
          {person.verified && <BadgeCheck size={24} strokeWidth={2.4} className="swipe-verified" aria-label="Verified" />}
        </h1>
        <p className="swipe-line">
          <MapPin size={15} strokeWidth={2.3} /> {person.area}, Hyderabad · {person.km} km away
        </p>
      </div>
    </div>
  );
}

function Detail({ Icon, label, value }) {
  if (!value) return null;
  return (
    <div className="pp-detail">
      <span className="pp-detail-icon">
        <Icon size={18} strokeWidth={2.3} />
      </span>
      <span className="grow" style={{ minWidth: 0 }}>
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
    </div>
  );
}

/** Another member's full profile */
export default function PersonProfile() {
  const { id } = useParams();
  const nav = useNav();
  const toast = useToast();
  const { state, sendFriendRequest, acceptFriend, block, unblock, swipe, openDirectChat } = useStore();
  const base = getPerson(state, id);
  const person = personDetails(id);
  if (!person || !base || base.name === 'Member') return <NotFound what="profile" />;
  const friend = state.friends.includes(id);
  const sent = state.sentFriendRequests.includes(id);
  const incoming = state.friendRequests.includes(id);
  const blocked = state.blocked.includes(id);
  const swiped = state.swipes?.[id];
  const matched = (state.matches || []).includes(id);
  const hosting = Object.values(state.plans).filter((p) => p.hostId === id && p.status === 'upcoming');
  const name = firstName(person.name);

  const message = () => {
    const chatId = openDirectChat(id);
    nav.go(`/chat/${chatId}`);
  };

  const react = (dir) => {
    const isMatch = swipe(id, dir);
    if (dir === 'nope') {
      toast.show({ title: `Passed on ${name}`, icon: 'check' });
      nav.back('/discover');
      return;
    }
    toast.show(
      isMatch
        ? { title: 'It’s a match! 💛', body: `You and ${name} liked each other.`, avatar: person.avatar, icon: 'heart' }
        : { title: 'Like sent', body: `${name} will see your profile.`, avatar: person.avatar, icon: 'heart' },
    );
  };

  return (
    <Screen
      glow={false}
      overlay={
        <div className="pp-topbar">
          <BackButton to="/discover" glass />
        </div>
      }
      footer={
        blocked ? null : (
          <div className="pp-footer">
            {!swiped && (
              <motion.button type="button" className="deck-btn nope sm-lg" aria-label={`Pass on ${name}`} onClick={() => react('nope')} whileTap={{ scale: 0.85 }}>
                <X size={26} strokeWidth={3} />
              </motion.button>
            )}
            <button type="button" className="btn btn-primary btn-lg grow shine" onClick={message}>
              <MessageCircle size={20} strokeWidth={2.4} /> Message {name}
            </button>
            {!swiped && (
              <motion.button type="button" className="deck-btn like sm-lg" aria-label={`Like ${name}`} onClick={() => react('like')} whileTap={{ scale: 0.85 }}>
                <Heart size={26} strokeWidth={2.6} fill="currentColor" />
              </motion.button>
            )}
          </div>
        )
      }
    >
      <Gallery person={person} />

      <motion.div variants={stagger(0.06)} initial="hidden" animate="show">
        <motion.div variants={fadeUp} className="row gap-8 mt-16" style={{ flexWrap: 'wrap' }}>
          {matched && (
            <span className="pill pill-soft">
              <Heart size={13} strokeWidth={2.4} fill="currentColor" /> Matched
            </span>
          )}
          {swiped && !matched && swiped !== 'nope' && <span className="pill pill-muted">You liked {name}</span>}
          {person.rating && (
            <span className="pill pill-soft">
              <Star size={13} strokeWidth={2.4} fill="currentColor" /> {person.rating}
            </span>
          )}
          {person.plansHosted ? <span className="pill pill-muted">{person.plansHosted} plans hosted</span> : null}
          {person.mutual ? <span className="pill pill-muted">{person.mutual} mutual friends</span> : null}
        </motion.div>

        {person.bio && (
          <motion.section variants={fadeUp} className="pp-card mt-16">
            <h3 className="pp-h">About {name}</h3>
            <p className="t-body">{person.bio}</p>
          </motion.section>
        )}

        <motion.section variants={fadeUp} className="pp-card mt-12">
          <h3 className="pp-h">Details</h3>
          <div className="pp-details">
            <Detail Icon={Sparkles} label="Looking for" value={person.lookingFor} />
            <Detail Icon={Briefcase} label="Work" value={person.job} />
            <Detail Icon={GraduationCap} label="Education" value={person.school} />
            <Detail Icon={MapPin} label="Lives in" value={`${person.area}, Hyderabad`} />
            <Detail Icon={Languages} label="Languages" value={person.languages?.join(', ')} />
          </div>
        </motion.section>

        {person.prompts?.map((p) => (
          <motion.section key={p.q} variants={fadeUp} className="pp-card pp-prompt mt-12">
            <small>{p.q}</small>
            <p>{p.a}</p>
          </motion.section>
        ))}

        {person.interests?.length > 0 && (
          <motion.section variants={fadeUp} className="pp-card mt-12">
            <h3 className="pp-h">Interests</h3>
            <div className="chip-row" style={{ flexWrap: 'wrap' }}>
              {person.interests.map((i) => {
                const Icon = ACTIVITY_ICONS[i];
                return (
                  <span key={i} className="chip sm">
                    {Icon && <Icon size={15} className="t-accent" />}
                    {ACTIVITIES[i]?.label || i}
                  </span>
                );
              })}
            </div>
          </motion.section>
        )}

        <motion.h3 variants={fadeUp} className="t-h3 mt-24">
          Hosting soon
        </motion.h3>
        <motion.div className="list mt-12" variants={stagger(0.06)}>
          {hosting.map((p) => (
            <PlanRow key={p.id} plan={p} />
          ))}
          {!hosting.length && (
            <motion.p variants={fadeUp} className="t-sub">
              No upcoming plans right now.
            </motion.p>
          )}
        </motion.div>

        <motion.div variants={fadeUp} className="row gap-10 mt-24" style={{ flexWrap: 'wrap' }}>
          {blocked ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                unblock(id);
                toast.show({ title: `${name} unblocked`, icon: 'check' });
              }}
            >
              Unblock
            </button>
          ) : friend ? (
            <span className="btn btn-soft btn-sm" aria-disabled="true">
              <Check size={16} strokeWidth={3} /> Friends
            </span>
          ) : incoming ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                acceptFriend(id);
                toast.show({ title: 'You’re now friends', body: person.name, avatar: person.avatar, icon: 'heart' });
              }}
            >
              Accept request
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={sent}
              onClick={() => {
                sendFriendRequest(id);
                toast.show({ title: 'Friend request sent', body: person.name, avatar: person.avatar, icon: 'user' });
              }}
            >
              <UserPlus size={16} strokeWidth={2.5} /> {sent ? 'Requested' : 'Add friend'}
            </button>
          )}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => nav.go(`/report?person=${id}`)}>
            <Flag size={15} strokeWidth={2.4} /> Report
          </button>
          {!blocked && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                block(id);
                toast.show({ title: `${name} blocked`, body: 'They won’t see your plans or message you.', icon: 'alert', tone: 'danger' });
              }}
            >
              <Ban size={16} strokeWidth={2.4} /> Block
            </button>
          )}
        </motion.div>
      </motion.div>
    </Screen>
  );
}
