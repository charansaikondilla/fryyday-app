import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Compass, Flame, Globe, Lock, Plus, Search, ShieldCheck, Sparkles, Star, UsersRound } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { CATEGORIES, memberCount, membersLabel, sortPosts } from '../lib/community';
import { useNav } from '../lib/nav';
import { fadeUp, stagger } from '../lib/motion';
import Logo from '../components/Logo';
import { Screen } from '../components/Screen';
import InboxButton from '../components/InboxButton';
import { Avatar, Chip, Segmented } from '../components/ui';
import { CommunityIcon, EmptyState, JoinButton, PostCard } from '../components/CommunityUI';

const SORTS = [
  { value: 'hot', label: 'Hot' },
  { value: 'new', label: 'New' },
  { value: 'top', label: 'Top' },
];

/**
 * Posts a viewer may see in feeds: deleted posts are hidden, removed or waiting-for-approval posts
 * only show to moderators and the author, and private communities only to their members.
 */
export function useVisiblePosts() {
  const cm = useCommunity();
  return useMemo(() => Object.values(cm.data.posts).filter((p) => cm.canSeePost(p)), [cm]);
}

/** Small badges for a community's privacy and 18+ setting. */
export function CommunityBadges({ community }) {
  return (
    <>
      {community.type === 'private' && (
        <span className="type-pill">
          <Lock size={11} strokeWidth={2.6} /> Private
        </span>
      )}
      {community.type === 'restricted' && (
        <span className="type-pill">
          <Globe size={11} strokeWidth={2.6} /> Restricted
        </span>
      )}
      {community.nsfw && <span className="type-pill is-nsfw">18+</span>}
    </>
  );
}

export function CommunityRow({ community, index = 0 }) {
  const cm = useCommunity();
  const nav = useNav();
  const mod = community.mods.includes(cm.me);
  return (
    <motion.div
      className="card cm-row pressable"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.03 }}
      onClick={() => nav.go(`/c/${community.slug}`)}
    >
      <CommunityIcon community={community} size={46} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row gap-6" style={{ minWidth: 0 }}>
          <strong className="ellipsis">{community.name}</strong>
          {community.featured && <Star size={14} className="t-accent" fill="currentColor" aria-label="Featured" />}
          {mod && <ShieldCheck size={14} className="t-accent" aria-label="You moderate" />}
          <CommunityBadges community={community} />
        </div>
        <p className="t-cap">
          c/{community.slug} · {membersLabel(community)}{community.location ? ` · ${community.location}` : ''}{community.locked ? ' · Locked' : ''}
        </p>
        <p className="cm-row-desc">{community.description}</p>
      </div>
      <JoinButton community={community} size="xs" compact />
    </motion.div>
  );
}

/** Community tab — For you | Popular | Explore */
export default function Communities() {
  const cm = useCommunity();
  const nav = useNav();
  const [tab, setTab] = useState(() => (Object.values(cm.data.communities).some((c) => c.members.includes(cm.me)) ? 'feed' : 'popular'));
  const [sort, setSort] = useState('hot');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const visible = useVisiblePosts();
  const query = q.trim().toLowerCase();

  const communities = Object.values(cm.data.communities);
  const joined = communities.filter((c) => c.members.includes(cm.me) || c.mods.includes(cm.me));

  const posts = useMemo(() => {
    const ids = new Set(joined.map((c) => c.id));
    // 18+ communities only show in Popular for people who joined them.
    let list = tab === 'feed' ? visible.filter((p) => ids.has(p.communityId)) : visible.filter((p) => !cm.data.communities[p.communityId]?.nsfw || ids.has(p.communityId));
    if (query) list = list.filter((p) => `${p.title} ${p.body} ${p.flair}`.toLowerCase().includes(query));
    return sortPosts(list, sort);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, visible, joined, query, sort, cm.data.communities]);

  const explore = useMemo(() => {
    let list = communities;
    if (category !== 'all') list = list.filter((c) => c.category === category);
    if (query) list = list.filter((c) => `${c.name} ${c.slug} ${c.description}`.toLowerCase().includes(query));
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured) || memberCount(b) - memberCount(a));
  }, [communities, category, query]);

  const me = cm.person(cm.me);

  return (
    <Screen
      tabs
      header={
        <div className="discover-head">
          <div className="row between">
            <Logo size={26} />
            <div className="row gap-8">
              {cm.isAdmin && (
                <button type="button" className="icon-btn soft" aria-label="Admin console" onClick={() => nav.go('/admin')}>
                  <ShieldCheck size={21} strokeWidth={2.2} />
                </button>
              )}
              <button type="button" className="btn btn-primary btn-xs" onClick={() => nav.go('/communities/new')}>
                <Plus size={16} strokeWidth={2.8} /> Community
              </button>
              <InboxButton />
            </div>
          </div>
          <h1 className="t-display mt-8">Community</h1>
        </div>
      }
    >
      <Segmented
        options={[
          { value: 'feed', label: 'For you' },
          { value: 'popular', label: 'Popular' },
          { value: 'explore', label: 'Explore' },
        ]}
        value={tab}
        onChange={(v) => {
          setTab(v);
          setQ('');
        }}
      />

      {cm.siteBan && (
        <div className="note mt-16 is-danger">
          <ShieldCheck size={20} />
          <span>Your account is suspended from posting, commenting and voting{cm.siteBan.reason ? `: ${cm.siteBan.reason}` : '.'}</span>
        </div>
      )}

      <div className="input-wrap mt-16">
        <Search size={19} strokeWidth={2.2} />
        <input
          className="input search"
          placeholder={tab === 'explore' ? 'Search communities' : 'Search posts'}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search"
        />
      </div>

      {tab !== 'explore' ? (
        <>
          <button type="button" className="card compose-bar pressable mt-16" onClick={() => nav.go('/submit')}>
            <Avatar person={me} size={36} />
            <span className="grow">Create a post</span>
            <span className="icon-btn soft" aria-hidden="true">
              <Plus size={18} strokeWidth={2.6} />
            </span>
          </button>

          <div className="chip-row mt-12">
            {SORTS.map((s) => (
              <Chip key={s.value} size="sm" active={sort === s.value} layoutId="cm-sort" onClick={() => setSort(s.value)} icon={s.value === 'hot' ? Flame : s.value === 'new' ? Sparkles : Star}>
                {s.label}
              </Chip>
            ))}
          </div>

          <div className="list mt-12">
            {posts.map((p, i) => (
              <PostCard key={p.id} post={p} index={i} />
            ))}
          </div>
          {!posts.length &&
            (tab === 'feed' && !joined.length ? (
              <EmptyState
                icon={UsersRound}
                title="Join a few communities"
                body="Posts from communities you join show up here."
                action={
                  <button type="button" className="btn btn-primary mt-16" onClick={() => setTab('explore')}>
                    <Compass size={18} /> Explore communities
                  </button>
                }
              />
            ) : (
              <EmptyState title={query ? 'No posts match your search' : 'No posts yet'} body={query ? 'Try other words.' : 'Be the first to start a conversation.'} />
            ))}
        </>
      ) : (
        <motion.div variants={stagger(0.03)} initial="hidden" animate="show">
          <div className="chip-row mt-12">
            <Chip size="sm" active={category === 'all'} layoutId="cm-cat" onClick={() => setCategory('all')}>
              All
            </Chip>
            {CATEGORIES.map((c) => (
              <Chip key={c} size="sm" active={category === c} layoutId="cm-cat" onClick={() => setCategory(c)}>
                {c}
              </Chip>
            ))}
          </div>

          {joined.length > 0 && !query && category === 'all' && (
            <>
              <motion.div variants={fadeUp} className="section-head">
                <h3>Your communities</h3>
                <span className="t-cap">{joined.length}</span>
              </motion.div>
              <div className="cm-strip">
                {joined.map((c) => (
                  <button key={c.id} type="button" className="cm-strip-item" onClick={() => nav.go(`/c/${c.slug}`)}>
                    <CommunityIcon community={c} size={52} />
                    <span className="ellipsis">{c.name}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          <motion.div variants={fadeUp} className="section-head">
            <h3>{category === 'all' ? 'All communities' : category}</h3>
            <span className="t-cap">{explore.length}</span>
          </motion.div>
          <div className="list">
            {explore.map((c, i) => (
              <CommunityRow key={c.id} community={c} index={i} />
            ))}
          </div>
          {!explore.length && <EmptyState icon={Compass} title="No communities found" body="Start one — it takes a minute." />}

          <button type="button" className="card create-cm-card pressable mt-16" onClick={() => nav.go('/communities/new')}>
            <span className="cm-icon" style={{ width: 46, height: 46, '--cm-color': 'var(--accent)' }}>
              <Plus size={24} strokeWidth={2.6} />
            </span>
            <span className="grow">
              <strong>Create a community</strong>
              <span className="t-cap" style={{ display: 'block' }}>
                You’ll be its owner and first moderator.
              </span>
            </span>
          </button>
        </motion.div>
      )}
    </Screen>
  );
}
