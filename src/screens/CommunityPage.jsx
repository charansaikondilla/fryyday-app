import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { Ban, CalendarDays, ChevronDown, Clock3, EyeOff, Flame, Globe, Lock, MapPin, Plus, Settings2, Share2, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { useToast } from '../context/ToastContext';
import { membersLabel, sortPosts } from '../lib/community';
import { formatDateLong } from '../lib/dates';
import { useNav } from '../lib/nav';
import { cx, shareOrCopy } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Avatar, Chip } from '../components/ui';
import { CommunityIcon, EmptyState, JoinButton, PostCard, RoleBadge, useRoleOf } from '../components/CommunityUI';
import { CommunityBadges } from './Communities';

const AGE_KEY = 'fryyday:nsfw-ok';
const ageConfirmed = (id) => {
  try {
    return (sessionStorage.getItem(AGE_KEY) || '').split(',').includes(id);
  } catch {
    return false;
  }
};
const confirmAge = (id) => {
  try {
    const list = (sessionStorage.getItem(AGE_KEY) || '').split(',').filter(Boolean);
    sessionStorage.setItem(AGE_KEY, [...new Set([...list, id])].join(','));
  } catch {
    /* private mode — the gate just shows again next time */
  }
};

const TYPE_INFO = {
  public: { Icon: Globe, label: 'Public', who: 'Anyone can post' },
  restricted: { Icon: Globe, label: 'Restricted', who: 'Moderators and approved members post' },
  private: { Icon: Lock, label: 'Private', who: 'Only members can see and post' },
};

export default function CommunityPage() {
  const { slug } = useParams();
  const cm = useCommunity();
  const nav = useNav();
  const toast = useToast();
  const roleOf = useRoleOf();
  const [sort, setSort] = useState('hot');
  const [flair, setFlair] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [ageTick, setAgeTick] = useState(0);
  const community = cm.communityBySlug(slug);
  const mod = cm.isMod(community);

  const posts = useMemo(() => {
    if (!community) return [];
    const list = Object.values(cm.data.posts).filter((p) => p.communityId === community.id && cm.canSeePost(p) && (!flair || p.flair === flair));
    const sorted = sortPosts(list, sort);
    return [...sorted.filter((p) => p.pinned), ...sorted.filter((p) => !p.pinned)];
  }, [cm, community, sort, flair]);

  if (!community) {
    return (
      <Screen header={<TopBar back backTo="/community" title="Community" />}>
        <EmptyState
          title="Community not found"
          body={`c/${slug} doesn’t exist or was deleted.`}
          action={
            <button type="button" className="btn btn-primary mt-16" onClick={() => nav.go('/community', { replace: true })}>
              Browse communities
            </button>
          }
        />
      </Screen>
    );
  }

  const joined = cm.isMember(community);
  const canView = cm.canView(community);
  const block = cm.postBlock(community);
  const needsAgeGate = community.nsfw && !joined && !mod && !ageConfirmed(community.id) && ageTick >= 0;
  const info = TYPE_INFO[community.type] || TYPE_INFO.public;
  const postsHere = Object.values(cm.data.posts).filter((p) => p.communityId === community.id);
  const modBadge =
    postsHere.filter((p) => (p.reports.length && !p.removed) || (p.pending && !p.removed && !p.deleted)).length +
    Object.values(cm.data.comments).filter((c) => c.reports.length && !c.removed && cm.data.posts[c.postId]?.communityId === community.id).length +
    community.requests.length;
  const usedFlairs = community.flairs.filter((f) => postsHere.some((p) => p.flair === f.text && cm.canSeePost(p)));

  return (
    <Screen
      header={
        <TopBar
          back
          backTo="/community"
          title={`c/${community.slug}`}
          right={
            <div className="row gap-6">
              {mod && (
                <button type="button" className="icon-btn soft cm-mod-btn" aria-label={`Mod tools${modBadge ? `, ${modBadge} waiting` : ''}`} onClick={() => nav.go(`/c/${community.slug}/mod`)}>
                  <ShieldCheck size={20} strokeWidth={2.3} />
                  {modBadge > 0 && <span className="count-badge">{modBadge > 9 ? '9+' : modBadge}</span>}
                </button>
              )}
              <button
                type="button"
                className="icon-btn soft"
                aria-label="Share community"
                onClick={async () => {
                  const res = await shareOrCopy({ title: community.name, text: community.description, url: `${window.location.href.split('#')[0]}#/c/${community.slug}` });
                  if (res === 'copied') toast.show({ title: 'Link copied', icon: 'link' });
                }}
              >
                <Share2 size={19} strokeWidth={2.3} />
              </button>
            </div>
          }
        />
      }
    >
      <motion.section className="cm-hero" style={{ '--cm-color': community.color }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <div className={cx('cm-hero-banner', community.banner && 'has-img')}>{community.banner && <img src={community.banner} alt="" draggable={false} />}</div>
        <div className="cm-hero-body">
          <CommunityIcon community={community} size={72} />
          <div className="row gap-6 mt-12" style={{ flexWrap: 'wrap' }}>
            <h1 className="t-h1">{community.name}</h1>
            {community.featured && (
              <span className="flag-pill is-pin">
                <Star size={12} fill="currentColor" /> Featured
              </span>
            )}
            {community.locked && (
              <span className="flag-pill is-danger">
                <Lock size={12} /> Locked
              </span>
            )}
            <CommunityBadges community={community} />
          </div>
          <p className="t-cap mt-4">
            c/{community.slug} · {membersLabel(community)} · {community.category}
          </p>
          {community.location && (
            <p className="t-cap mt-4 row gap-4">
              <MapPin size={13} /> {community.location}
            </p>
          )}
          <p className="t-body mt-12">{community.description}</p>

          <div className="row gap-10 mt-16">
            <JoinButton community={community} className="grow" />
            {!block && (
              <button type="button" className="btn btn-md btn-outline grow" onClick={() => nav.go(`/c/${community.slug}/submit`)}>
                <Plus size={18} strokeWidth={2.6} /> Post
              </button>
            )}
            {mod && (
              <button type="button" className="icon-btn soft" aria-label="Community settings" onClick={() => nav.go(`/c/${community.slug}/settings`)}>
                <Settings2 size={20} />
              </button>
            )}
          </div>

          {cm.isBanned(community) && (
            <div className="note is-danger mt-16">
              <Ban size={20} />
              <span>You’re banned from this community. You can’t post, comment or vote here.</span>
            </div>
          )}
          {!cm.isBanned(community) && block && canView && cm.loggedIn && !cm.siteBan && (
            <div className="note mt-16">
              <Lock size={20} />
              <span>{block}</span>
            </div>
          )}
          {community.approvePosts && !mod && canView && !block && (
            <div className="note mt-16">
              <Clock3 size={20} />
              <span>New posts are checked by a moderator before they appear.</span>
            </div>
          )}
        </div>
      </motion.section>

      <section className="card card-pad mt-16">
        <div className="row between">
          <h3 className="t-h4">About</h3>
          <span className="t-cap row gap-4">
            <CalendarDays size={14} /> Created {formatDateLong(community.createdAt)}
          </span>
        </div>
        <div className="cm-facts mt-12">
          <span>
            <info.Icon size={15} /> {info.label}
          </span>
          <span>{info.who}</span>
          {community.nsfw && <span className="is-nsfw">18+ only</span>}
          {community.approvePosts && <span>Posts are reviewed</span>}
        </div>
        <p className="t-cap mt-16">Moderators</p>
        <div className="cm-mods mt-8">
          {community.mods.map((id) => {
            const p = cm.person(id);
            return (
              <span key={id} className="cm-mod">
                <Avatar person={p} size={26} />
                <span className="ellipsis">{p.name}</span>
                {id === community.createdBy ? <span className="role-badge is-owner">Owner</span> : <RoleBadge role="mod" />}
                {roleOf(id, community) === 'owner' || roleOf(id, community) === 'admin' ? <RoleBadge role="admin" /> : null}
              </span>
            );
          })}
        </div>

        {community.rules.length > 0 && (
          <>
            <button type="button" className="rules-toggle mt-16" onClick={() => setRulesOpen((v) => !v)} aria-expanded={rulesOpen}>
              <span>Community rules ({community.rules.length})</span>
              <motion.span animate={{ rotate: rulesOpen ? 180 : 0 }} style={{ display: 'grid' }}>
                <ChevronDown size={18} />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {rulesOpen && (
                <motion.ol className="rules-list" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                  {community.rules.map((r, i) => (
                    <li key={i}>
                      <strong>{r.title}</strong>
                      {r.body && <p className="t-sub">{r.body}</p>}
                    </li>
                  ))}
                </motion.ol>
              )}
            </AnimatePresence>
          </>
        )}
      </section>

      {!canView ? (
        <EmptyState
          icon={Lock}
          title="This community is private"
          body={cm.hasRequested(community) ? 'Your request to join is waiting for a moderator.' : 'Only members can see its posts. Ask to join and a moderator will review your request.'}
          action={<JoinButton community={community} className="mt-16" />}
        />
      ) : needsAgeGate ? (
        <EmptyState
          icon={EyeOff}
          title="18+ community"
          body="This community is marked for adults only. Confirm you’re 18 or older to see its posts."
          action={
            <button
              type="button"
              className="btn btn-primary mt-16"
              onClick={() => {
                confirmAge(community.id);
                setAgeTick((n) => n + 1);
              }}
            >
              I’m 18 or older — show posts
            </button>
          }
        />
      ) : (
        <>
          <div className="chip-row mt-16">
            {[
              { value: 'hot', label: 'Hot', icon: Flame },
              { value: 'new', label: 'New', icon: Sparkles },
              { value: 'top', label: 'Top', icon: Star },
            ].map((s) => (
              <Chip key={s.value} size="sm" icon={s.icon} active={sort === s.value} layoutId="cp-sort" onClick={() => setSort(s.value)}>
                {s.label}
              </Chip>
            ))}
          </div>
          {usedFlairs.length > 0 && (
            <div className="chip-row mt-8" aria-label="Filter by flair">
              <Chip size="sm" active={!flair} layoutId="cp-flair" onClick={() => setFlair('')}>
                All posts
              </Chip>
              {usedFlairs.map((f) => (
                <Chip key={f.text} size="sm" active={flair === f.text} layoutId="cp-flair" onClick={() => setFlair(flair === f.text ? '' : f.text)}>
                  <span className="flair-dot" style={{ background: f.color }} /> {f.text}
                </Chip>
              ))}
            </div>
          )}

          <div className="list mt-12">
            {posts.map((p, i) => (
              <PostCard key={p.id} post={p} index={i} showCommunity={false} />
            ))}
          </div>
          {!posts.length && (
            <EmptyState
              title={flair ? `No “${flair}” posts yet` : 'No posts yet'}
              body={flair ? 'Try another flair.' : 'Start the first conversation in this community.'}
              action={
                !block &&
                !flair && (
                  <button type="button" className="btn btn-primary mt-16" onClick={() => nav.go(`/c/${community.slug}/submit`)}>
                    <Plus size={18} /> Create the first post
                  </button>
                )
              }
            />
          )}
        </>
      )}
    </Screen>
  );
}
