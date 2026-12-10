import { useState } from 'react';
import { motion } from 'framer-motion';
import { ME, personStanding, useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { timeAgo } from '../lib/dates';
import { cx, firstName } from '../lib/utils';
import { Avatar } from './ui';

/** +1 / −1 pill for one person (never for yourself). */
export function PersonVote({ personId }) {
  const { state, votePerson } = useStore();
  const toast = useToast();
  const s = personStanding(state, personId);
  const press = (dir) => (e) => {
    e.stopPropagation();
    if (personId === ME) {
      toast.show({ title: 'That’s you', body: 'Only others can give you +1 or −1.', icon: 'alert' });
      return;
    }
    votePerson(personId, dir);
  };
  return (
    <div className={cx('pv', s.mine === 1 && 'is-up', s.mine === -1 && 'is-down')} role="group" aria-label={`Score ${s.score}`}>
      <motion.button type="button" className="pv-btn up" whileTap={{ scale: 0.82 }} aria-pressed={s.mine === 1} aria-label="Give +1" onClick={press(1)}>
        +1
      </motion.button>
      <span className="pv-score" aria-live="polite">
        {s.score}
      </span>
      <motion.button type="button" className="pv-btn down" whileTap={{ scale: 0.82 }} aria-pressed={s.mine === -1} aria-label="Give −1" onClick={press(-1)}>
        −1
      </motion.button>
    </div>
  );
}

/** Attended / missed numbers and the list of meetings someone missed. */
export function Standing({ personId, defaultOpen = false }) {
  const { state } = useStore();
  const s = personStanding(state, personId);
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="ps">
      <div className="ps-stats">
        <span className="ps-chip ok">✅ {s.attended} attended</span>
        <span className={cx('ps-chip', s.missed ? 'bad' : 'ok')}>{s.missed ? `❌ ${s.missed} missed` : '🌟 No missed meetups'}</span>
        <span className="ps-chip">🎯 {s.showUp}% show up</span>
      </div>
      {s.missed > 0 && (
        <>
          <button type="button" className="ps-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? 'Hide missed meetings' : 'See missed meetings'}
          </button>
          {open && (
            <ul className="ps-missed">
              {s.missedList.map((m) => (
                <li key={m.planId}>
                  <span aria-hidden="true">❌</span>
                  <span>
                    <strong>{m.title}</strong>
                    <small>
                      {m.venue} · {timeAgo(m.at)}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** "Rate the people" — host + everyone going, each with +1/−1 and their attendance record. */
export default function PeopleStanding({ plan, host, attendees, isHost, onOpen }) {
  const { state, markAttendance } = useStore();
  const started = plan.status === 'past' || plan.start <= Date.now();
  const people = [host, ...attendees].filter((p, i, a) => p && !p.isMe && p.id !== ME && a.findIndex((x) => x.id === p.id) === i);

  if (!people.length) return <p className="pd-p">No one to rate yet — people show up here once they join.</p>;

  return (
    <div className="pd-people">
      {people.map((p) => {
        const here = state.attendance?.[plan.id]?.[p.id];
        const canMark = isHost && started && p.id !== host.id;
        return (
          <div key={p.id} className="pd-card pd-person">
            <div className="pd-person-top">
              <button type="button" className="pd-person-id" onClick={() => onOpen(p)}>
                <Avatar person={p} size={46} />
                <span>
                  <strong>{firstName(p.name)}</strong>
                  <small>{p.id === host.id ? '👑 Host' : '🙋 Guest'}</small>
                </span>
              </button>
              <PersonVote personId={p.id} />
            </div>
            <Standing personId={p.id} />
            {canMark && (
              <div className="ps-mark" role="group" aria-label={`Attendance for ${firstName(p.name)}`}>
                <span>This meetup:</span>
                <button type="button" className={cx('ps-pill', here === 'attended' && 'on-ok')} aria-pressed={here === 'attended'} onClick={() => markAttendance(plan.id, p.id, here === 'attended' ? null : 'attended')}>
                  ✅ Showed up
                </button>
                <button type="button" className={cx('ps-pill', here === 'missed' && 'on-bad')} aria-pressed={here === 'missed'} onClick={() => markAttendance(plan.id, p.id, here === 'missed' ? null : 'missed')}>
                  ❌ Missed
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Your own trust score: +1s and −1s other members gave you, and how often you showed up. */
export function MyTrust() {
  const { state } = useStore();
  const s = personStanding(state, ME);
  const tone = s.score > 0 ? 'pos' : s.score < 0 ? 'neg' : '';
  const label = s.score > 0 ? '+' + s.score : String(s.score).replace('-', '−');
  return (
    <section className="trust" aria-label="Your trust score">
      <div className="trust-head">
        <h3 className="trust-title">Trust score</h3>
        <span className={cx('trust-score', tone)} aria-label={`Trust score ${s.score}`}>
          {label}
        </span>
      </div>
      <div className="trust-row">
        <div className="trust-stat up">
          <strong>+{s.ups}</strong>
          <small>+1s received</small>
        </div>
        <div className="trust-stat down">
          <strong>−{s.downs}</strong>
          <small>−1s received</small>
        </div>
        <div className="trust-stat">
          <strong>{s.showUp}%</strong>
          <small>showed up</small>
        </div>
      </div>
      <p className="trust-note">After a meetup, people you met can give you +1 (great company) or −1 (didn’t show up / felt unsafe). Your score is +1s minus −1s.</p>
    </section>
  );
}
