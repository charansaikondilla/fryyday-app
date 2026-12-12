import { motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Ban,
  Briefcase,
  Check,
  Flag,
  GraduationCap,
  Languages,
  MapPin,
  MessageCircle,
  Sparkles,
  Star,
  UserPlus,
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
import { Avatar } from '../components/ui';
import { ACTIVITY_ICONS } from '../components/icons';
import { NotFound } from './PlanDetails';
import { PersonVote, Standing } from '../components/PeopleStanding';
import { personEmoji } from '../lib/emoji';

function Gallery({ person }) {
  return (
    <div className="pp-gallery pp-emoji-hero">
      <span className="pp-emoji" role="img" aria-label={person.name}>
        {personEmoji(person)}
      </span>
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
  const { state, sendFriendRequest, acceptFriend, block, unblock, openDirectChat } = useStore();
  const base = getPerson(state, id);
  const person = personDetails(id);
  if (base?.remote) {
    const theirPlans = Object.values(state.plans).filter((p) => p.hostId === id && p.status === 'upcoming');
    return (
      <Screen header={<div className="pp-topbar"><BackButton /></div>}>
        <div className="card card-pad t-center mt-16" style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
          <Avatar person={base} size={84} />
          <h1 className="t-h2 mt-8">{base.name}</h1>
          <p className="t-sub">{base.area ? `${base.area} · Fryyday member` : 'Fryyday member'}</p>
        </div>
        {theirPlans.length > 0 && (
          <>
            <h3 className="pp-h mt-20">Hosting</h3>
            <div className="col gap-10 mt-8">
              {theirPlans.map((p) => (
                <PlanRow key={p.id} plan={p} />
              ))}
            </div>
          </>
        )}
      </Screen>
    );
  }
  if (!person || !base || base.name === 'Member') return <NotFound what="profile" />;
  const friend = state.friends.includes(id);
  const sent = state.sentFriendRequests.includes(id);
  const incoming = state.friendRequests.includes(id);
  const blocked = state.blocked.includes(id);
  const hosting = Object.values(state.plans).filter((p) => p.hostId === id && p.status === 'upcoming');
  const name = firstName(person.name);

  const message = () => {
    const chatId = openDirectChat(id);
    nav.go(`/chat/${chatId}`);
  };

  return (
    <Screen
      glow={false}
      overlay={
        <div className="pp-topbar">
          <BackButton to="/home" glass />
        </div>
      }
      footer={
        blocked ? null : (
          <div className="pp-footer">
            <button type="button" className="btn btn-primary btn-lg grow shine" onClick={message}>
              <MessageCircle size={20} strokeWidth={2.4} /> Message {name}
            </button>
          </div>
        )
      }
    >
      <Gallery person={person} />

      <motion.div variants={stagger(0.06)} initial="hidden" animate="show">
        <motion.div variants={fadeUp} className="row gap-8 mt-16" style={{ flexWrap: 'wrap' }}>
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
          <h3 className="pp-h">Reliability</h3>
          <div className="row gap-8" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
            <Standing personId={id} defaultOpen />
            <PersonVote personId={id} />
          </div>
        </motion.section>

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
