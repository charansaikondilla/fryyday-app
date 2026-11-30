import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { Ban, CalendarDays, ChevronDown, Flame, Lock, Plus, Settings2, Share2, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { useToast } from '../context/ToastContext';
import { formatCount, memberCount, sortPosts } from '../lib/community';
import { formatDateLong } from '../lib/dates';
import { useNav } from '../lib/nav';
import { cx, shareOrCopy } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Avatar, Chip } from '../components/ui';
import { CommunityIcon, EmptyState, PostCard, RoleBadge, useRoleOf } from '../components/CommunityUI';

export default function CommunityPage() {
  const { slug } = useParams();
  const cm = useCommunity();
  const nav = useNav();
  const toast = useToast();
  const roleOf = useRoleOf();
  const [sort, setSort] = useState('hot');
  const [rulesOpen, setRulesOpen] = useState(false);
  const community = cm.communityBySlug(slug);
  const mod = cm.isMod(community);

  const posts = useMemo(() => {
    if (!community) return [];
    const list = Object.values(cm.data.posts).filter((p) => {
      if (p.communityId !== community.id || p.deleted) return false;
      if (p.removed) return mod || p.authorId === cm.me;
      return true;
    });
    const sorted = sortPosts(list, sort);
    return [...sorted.filter((p) => p.pinned), ...sorted.filter((p) => !p.pinned)];
  }, [cm.data.posts, community, sort, mod, cm.me]);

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

  const joined = community.members.includes(cm.me);
  const block = cm.postBlock(community);
  const reportCount =
    Object.values(cm.data.posts).filter((p) => p.communityId === community.id && p.reports.length && !p.removed).length +
    Object.values(cm.data.comments).filter((c) => c.reports.length && !c.removed && cm.data.posts[c.postId]?.communityId === community.id).length;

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
                <button type="button" className="icon-btn soft cm-mod-btn" aria-label="Mod tools" onClick={() => nav.go(`/c/${community.slug}/mod`)}>
                  <ShieldCheck size={20} strokeWidth={2.3} />
                  {reportCount > 0 && <span className="count-badge">{reportCount}</span>}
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
        <div className="cm-hero-banner" />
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
          </div>
          <p className="t-cap mt-4">
            c/{community.slug} · {formatCount(memberCount(community))} members · {community.category}
            {community.type === 'restricted' ? ' · Mods post only' : ''}
          </p>
          <p className="t-body mt-12">{community.description}</p>

          <div className="row gap-10 mt-16">
            <button
              type="button"
              className={cx('btn btn-md grow', joined ? 'btn-outline' : 'btn-primary')}
              onClick={() => cm.run(cm.toggleJoin(community.id), joined ? `Left c/${community.slug}` : `Welcome to c/${community.slug}!`)}
            >
              {joined ? 'Joined' : 'Join community'}
            </button>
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
              <span>You’re banned from this community. You can read posts but can’t post, comment or vote.</span>
            </div>
          )}
          {!cm.isBanned(community) && block && cm.loggedIn && !cm.siteBan && (
            <div className="note mt-16">
              <Lock size={20} />
              <span>{block}</span>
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
        <p className="t-cap mt-12">Moderators</p>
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

      <div className="list mt-12">
        {posts.map((p, i) => (
          <PostCard key={p.id} post={p} index={i} showCommunity={false} />
        ))}
      </div>
      {!posts.length && (
        <EmptyState
          title="No posts yet"
          body="Start the first conversation in this community."
          action={
            !block && (
              <button type="button" className="btn btn-primary mt-16" onClick={() => nav.go(`/c/${community.slug}/submit`)}>
                <Plus size={18} /> Create the first post
              </button>
            )
          }
        />
      )}
    </Screen>
  );
}
