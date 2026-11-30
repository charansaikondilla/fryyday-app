import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Ban,
  Crown,
  Eraser,
  Inbox,
  Lock,
  LockOpen,
  RotateCcw,
  ScrollText,
  Search,
  ShieldCheck,
  ShieldMinus,
  ShieldPlus,
  Star,
  Trash2,
  Undo2,
  UsersRound,
} from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { formatCount, memberCount } from '../lib/community';
import { formatDateLong, timeAgo } from '../lib/dates';
import { useNav } from '../lib/nav';
import { cx } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Avatar, Segmented } from '../components/ui';
import { CommunityIcon, ConfirmSheet, EmptyState, ReasonSheet, RoleBadge } from '../components/CommunityUI';
import { ModItem } from './ModTools';

function CommunityAdminRow({ community }) {
  const cm = useCommunity();
  const nav = useNav();
  const [confirm, setConfirm] = useState(false);
  const posts = Object.values(cm.data.posts).filter((p) => p.communityId === community.id).length;
  return (
    <div className="card card-pad">
      <div className="row gap-10">
        <CommunityIcon community={community} size={40} />
        <button type="button" className="grow admin-link" onClick={() => nav.go(`/c/${community.slug}`)}>
          <strong className="ellipsis" style={{ display: 'block' }}>
            c/{community.slug}
          </strong>
          <span className="t-cap">
            {formatCount(memberCount(community))} members · {posts} posts · by {cm.person(community.createdBy).name}
          </span>
        </button>
      </div>
      <div className="row gap-8 mt-12" style={{ flexWrap: 'wrap' }}>
        <button
          type="button"
          className={cx('btn btn-xs', community.featured ? 'btn-primary' : 'btn-soft')}
          onClick={() => cm.run(cm.setCommunityFlag(community.id, 'featured', !community.featured), community.featured ? 'Unfeatured' : 'Featured on Explore')}
        >
          <Star size={15} fill={community.featured ? 'currentColor' : 'none'} /> {community.featured ? 'Featured' : 'Feature'}
        </button>
        <button
          type="button"
          className={cx('btn btn-xs', community.locked ? 'btn-primary' : 'btn-soft')}
          onClick={() => cm.run(cm.setCommunityFlag(community.id, 'locked', !community.locked), community.locked ? 'Community unlocked' : 'Community locked (read-only)')}
        >
          {community.locked ? <LockOpen size={15} /> : <Lock size={15} />} {community.locked ? 'Unlock' : 'Lock'}
        </button>
        <button type="button" className="btn btn-outline btn-xs" onClick={() => nav.go(`/c/${community.slug}/mod`)}>
          <ShieldCheck size={15} /> Mod tools
        </button>
        <button type="button" className="btn btn-ghost btn-xs t-danger" onClick={() => setConfirm(true)}>
          <Trash2 size={15} /> Delete
        </button>
      </div>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Delete c/${community.slug}?`}
        body={`This erases the community and its ${posts} posts with all comments for everyone.`}
        confirmLabel="Delete community"
        onConfirm={() => cm.run(cm.deleteCommunity(community.id), `c/${community.slug} deleted`)}
      />
    </div>
  );
}

function UserAdminRow({ user }) {
  const cm = useCommunity();
  const [sheet, setSheet] = useState(null);
  const p = cm.person(user.id);
  const isOwner = user.id === cm.ownerId;
  const isAdmin = cm.isAdminId(user.id);
  const ban = cm.data.siteBans.find((b) => b.userId === user.id);
  const posts = Object.values(cm.data.posts).filter((x) => x.authorId === user.id).length;
  const comments = Object.values(cm.data.comments).filter((x) => x.authorId === user.id).length;
  const modOf = Object.values(cm.data.communities).filter((c) => c.mods.includes(user.id)).length;
  const self = user.id === cm.me;

  return (
    <div className={cx('card card-pad', ban && 'is-banned-row')}>
      <div className="row gap-10">
        <Avatar person={p} size={40} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
            <strong className="ellipsis">{p.name}</strong>
            {isOwner ? <RoleBadge role="owner" /> : isAdmin ? <RoleBadge role="admin" /> : null}
            {self && <RoleBadge role="you" />}
            {ban && <span className="flag-pill is-danger">Suspended</span>}
          </div>
          <span className="t-cap">
            {user.account ? `Account · ${user.phone ? `••••${user.phone.slice(-4)}` : 'no number'} · joined ${formatDateLong(user.createdAt)}` : 'Demo member'}
          </span>
          <span className="t-cap" style={{ display: 'block' }}>
            {posts} posts · {comments} comments{modOf ? ` · mod of ${modOf}` : ''}
          </span>
          {ban?.reason && <span className="t-cap t-danger" style={{ display: 'block' }}>Reason: {ban.reason}</span>}
        </div>
      </div>
      {!self && !isOwner && (
        <div className="row gap-8 mt-12" style={{ flexWrap: 'wrap' }}>
          {cm.isOwner && user.account && !ban && (
            <button type="button" className="btn btn-soft btn-xs" onClick={() => cm.run(cm.setAdmin(user.id, !isAdmin), isAdmin ? `${p.name} is no longer an admin` : `${p.name} is now an admin`)}>
              {isAdmin ? <ShieldMinus size={15} /> : <ShieldPlus size={15} />} {isAdmin ? 'Remove admin' : 'Make admin'}
            </button>
          )}
          {!isAdmin &&
            (ban ? (
              <button type="button" className="btn btn-outline btn-xs" onClick={() => cm.run(cm.setSiteBan(user.id, false), `${p.name} can post again`)}>
                <Undo2 size={15} /> Lift suspension
              </button>
            ) : (
              <button type="button" className="btn btn-outline btn-xs t-danger" onClick={() => setSheet('ban')}>
                <Ban size={15} /> Suspend
              </button>
            ))}
          {!isAdmin && posts + comments > 0 && (
            <button type="button" className="btn btn-ghost btn-xs t-danger" onClick={() => setSheet('wipe')}>
              <Eraser size={15} /> Remove all content
            </button>
          )}
        </div>
      )}
      <ReasonSheet
        open={sheet === 'ban'}
        onClose={() => setSheet(null)}
        title={`Suspend ${p.name}?`}
        subtitle="They won’t be able to post, comment, vote or create communities anywhere on Fryyday."
        reasons={['Spam', 'Harassment', 'Unsafe behaviour at meetups', 'Fake account', 'Repeated rule breaking']}
        danger
        confirmLabel="Suspend account"
        onConfirm={(r) => cm.run(cm.setSiteBan(user.id, true, r), `${p.name} suspended`)}
      />
      <ConfirmSheet
        open={sheet === 'wipe'}
        onClose={() => setSheet(null)}
        title={`Remove everything by ${p.name}?`}
        body={`${posts} posts and ${comments} comments will be removed from every community. Moderators can restore them later.`}
        confirmLabel="Remove all content"
        onConfirm={() => {
          const res = cm.removeAllByUser(user.id);
          return cm.run(res, res.ok ? `${res.count} items removed` : undefined);
        }}
      />
    </div>
  );
}

/** Site-wide admin console (/admin) — only for the site owner and admins. */
export default function AdminConsole() {
  const cm = useCommunity();
  const [tab, setTab] = useState('reports');
  const [q, setQ] = useState('');
  const [contentFilter, setContentFilter] = useState('all');
  const [resetOpen, setResetOpen] = useState(false);
  const query = q.trim().toLowerCase();

  const stats = useMemo(() => {
    const posts = Object.values(cm.data.posts);
    const comments = Object.values(cm.data.comments);
    const reported = [...posts.map((p) => ['post', p]), ...comments.map((c) => ['comment', c])].filter(([, x]) => x.reports.length && !x.removed && !x.deleted);
    return { posts, comments, reported };
  }, [cm.data]);

  const users = useMemo(() => {
    const map = new Map();
    for (const a of cm.accounts) map.set(a.id, { id: a.id, account: true, phone: a.phone, createdAt: a.createdAt });
    const authors = [...Object.values(cm.data.posts), ...Object.values(cm.data.comments)].map((x) => x.authorId);
    for (const id of [...authors, ...Object.keys(cm.data.users), ...cm.data.siteBans.map((b) => b.userId)]) if (!map.has(id)) map.set(id, { id, account: false });
    return [...map.values()]
      .filter((u) => !query || cm.person(u.id).name.toLowerCase().includes(query))
      .sort((a, b) => Number(cm.isAdminId(b.id)) - Number(cm.isAdminId(a.id)) || Number(b.account) - Number(a.account));
  }, [cm, query]);

  const communities = Object.values(cm.data.communities)
    .filter((c) => !query || `${c.name} ${c.slug}`.toLowerCase().includes(query))
    .sort((a, b) => b.createdAt - a.createdAt);

  const content = useMemo(() => {
    let items = [...stats.posts.map((p) => ['post', p]), ...stats.comments.map((c) => ['comment', c])];
    if (contentFilter === 'posts') items = items.filter(([k]) => k === 'post');
    if (contentFilter === 'comments') items = items.filter(([k]) => k === 'comment');
    if (contentFilter === 'removed') items = items.filter(([, x]) => x.removed);
    if (query) items = items.filter(([k, x]) => `${k === 'post' ? x.title : ''} ${x.body} ${cm.person(x.authorId).name}`.toLowerCase().includes(query));
    return items.sort((a, b) => b[1].createdAt - a[1].createdAt).slice(0, 60);
  }, [stats, contentFilter, query, cm]);

  if (!cm.isAdmin) {
    return (
      <Screen header={<TopBar back backTo="/community" title="Admin" />}>
        <EmptyState icon={Lock} title="Admins only" body="The admin console is only for the site owner and admins. The first account created on this device is the site owner." />
      </Screen>
    );
  }

  return (
    <Screen header={<TopBar back backTo="/community" title="Admin console" />}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="admin-hero card card-pad">
          <span className="admin-hero-icon">{cm.isOwner ? <Crown size={22} /> : <ShieldCheck size={22} />}</span>
          <div>
            <h1 className="t-h2">{cm.isOwner ? 'Site owner' : 'Site admin'}</h1>
            <p className="t-cap">You can moderate every community, suspend accounts{cm.isOwner ? ' and manage admins' : ''}.</p>
          </div>
        </div>

        <div className="stat-grid mt-16">
          <div className="stat">
            <strong>{Object.keys(cm.data.communities).length}</strong>
            <span>Communities</span>
          </div>
          <div className="stat">
            <strong>{stats.posts.length}</strong>
            <span>Posts</span>
          </div>
          <div className="stat">
            <strong>{stats.comments.length}</strong>
            <span>Comments</span>
          </div>
          <div className={cx('stat', stats.reported.length > 0 && 'is-alert')}>
            <strong>{stats.reported.length}</strong>
            <span>Open reports</span>
          </div>
          <div className="stat">
            <strong>{cm.accounts.length}</strong>
            <span>Accounts</span>
          </div>
          <div className="stat">
            <strong>{cm.data.siteBans.length}</strong>
            <span>Suspended</span>
          </div>
        </div>

        <Segmented
          className="mt-16"
          size="sm"
          options={[
            { value: 'reports', label: 'Reports', count: stats.reported.length },
            { value: 'communities', label: 'Groups' },
            { value: 'users', label: 'Users' },
            { value: 'content', label: 'Content' },
            { value: 'log', label: 'Log' },
          ]}
          value={tab}
          onChange={(v) => {
            setTab(v);
            setQ('');
            if (v === 'users') cm.refreshAccounts();
          }}
        />

        {['communities', 'users', 'content'].includes(tab) && (
          <div className="input-wrap mt-16">
            <Search size={19} />
            <input
              className="input search"
              placeholder={tab === 'communities' ? 'Search communities' : tab === 'users' ? 'Search people' : 'Search posts and comments'}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        )}

        {tab === 'content' && (
          <div className="chip-row mt-12">
            {['all', 'posts', 'comments', 'removed'].map((f) => (
              <button key={f} type="button" className={cx('chip sm', contentFilter === f && 'is-active')} onClick={() => setContentFilter(f)}>
                {contentFilter === f && <span className="chip-fill" />}
                {f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        )}

        <div className="list mt-16">
          {tab === 'reports' &&
            (stats.reported.length ? (
              stats.reported.map(([kind, item]) => <ModItem key={item.id} kind={kind} item={item} showCommunity />)
            ) : (
              <EmptyState icon={Inbox} title="No open reports" body="Everything reported anywhere on the site lands here." />
            ))}

          {tab === 'communities' &&
            (communities.length ? communities.map((c) => <CommunityAdminRow key={c.id} community={c} />) : <EmptyState icon={UsersRound} title="No communities found" />)}

          {tab === 'users' && (users.length ? users.map((u) => <UserAdminRow key={u.id} user={u} />) : <EmptyState icon={UsersRound} title="No people found" />)}

          {tab === 'content' &&
            (content.length ? (
              content.map(([kind, item]) => <ModItem key={item.id} kind={kind} item={item} showCommunity mode={item.removed ? 'removed' : 'queue'} />)
            ) : (
              <EmptyState title="Nothing found" />
            ))}

          {tab === 'log' &&
            (cm.data.log.length ? (
              cm.data.log.slice(0, 150).map((l) => (
                <div key={l.id} className="log-row">
                  <ScrollText size={16} />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <p>
                      <strong>{cm.person(l.actor).name}</strong> {l.action.toLowerCase()} <span className="t-cap">· {l.target}</span>
                    </p>
                    {l.detail && <p className="t-cap ellipsis">{l.detail}</p>}
                  </div>
                  <span className="t-cap">{timeAgo(l.at)}</span>
                </div>
              ))
            ) : (
              <EmptyState icon={ScrollText} title="No actions yet" body="Every moderator and admin action is recorded here." />
            ))}
        </div>

        {cm.isOwner && (
          <div className="danger-zone mt-28">
            <h3 className="t-h4">Owner tools</h3>
            <p className="t-sub mt-4">Restore the demo communities, posts and comments. Admins, suspensions and the log are kept.</p>
            <button type="button" className="btn btn-outline btn-block mt-12" onClick={() => setResetOpen(true)}>
              <RotateCcw size={18} /> Reset community demo data
            </button>
          </div>
        )}
      </motion.div>

      <ConfirmSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset community data?"
        body="All communities, posts and comments are replaced with the demo content. This can’t be undone."
        confirmLabel="Reset"
        onConfirm={() => cm.run(cm.resetCommunityDemo(), 'Community demo data restored')}
      />
    </Screen>
  );
}
