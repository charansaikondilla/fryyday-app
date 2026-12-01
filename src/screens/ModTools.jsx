import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { Ban, Check, Clock3, Inbox, Lock, MessageSquare, PenLine, ScrollText, Search, Settings2, ShieldCheck, ShieldMinus, ShieldPlus, Trash2, Undo2, UserPlus, UsersRound, X } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { REMOVE_REASONS } from '../lib/community';
import { timeAgo } from '../lib/dates';
import { useNav } from '../lib/nav';
import { Screen, TopBar } from '../components/Screen';
import { Avatar, Segmented } from '../components/ui';
import { CommunityIcon, ConfirmSheet, EmptyState, ReasonSheet, RoleBadge, useRoleOf } from '../components/CommunityUI';

/** One reported / removed item with moderator buttons. Shared with the admin console. */
export function ModItem({ kind, item, showCommunity = false, mode = 'queue' }) {
  const cm = useCommunity();
  const nav = useNav();
  const [sheet, setSheet] = useState(null);
  const post = kind === 'post' ? item : cm.data.posts[item.postId];
  const community = post && cm.data.communities[post.communityId];
  if (!post || !community) return null;
  const author = cm.person(item.authorId);
  const act = kind === 'post' ? cm.modPost : cm.modComment;
  const reasons = [...new Set(item.reports.map((r) => r.reason))];
  const open = () => nav.go(`/c/${community.slug}/post/${post.id}`);

  return (
    <motion.div layout className="card card-pad mod-item" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="row gap-8">
        <span className="pill pill-soft">{kind === 'post' ? 'Post' : 'Comment'}</span>
        {mode === 'pending' && (
          <span className="flag-pill is-warn">
            <Clock3 size={12} /> Waiting for approval
          </span>
        )}
        {showCommunity && (
          <span className="t-cap row gap-4">
            <CommunityIcon community={community} size={18} /> c/{community.slug}
          </span>
        )}
        <span className="grow" />
        <span className="t-cap">{timeAgo(item.createdAt)}</span>
      </div>
      <button type="button" className="mod-item-body" onClick={open}>
        <span className="row gap-6 t-cap">
          <Avatar person={author} size={20} /> {item.deleted ? '[deleted]' : author.name}
        </span>
        <strong className="mod-item-title">{kind === 'post' ? item.title : item.body || '[deleted]'}</strong>
        {kind === 'comment' && <span className="t-cap ellipsis">on “{post.title}”</span>}
      </button>
      {mode === 'queue' && reasons.length > 0 && (
        <p className="removed-note is-warn">
          {item.reports.length} report{item.reports.length > 1 ? 's' : ''}: {reasons.join(', ')}
        </p>
      )}
      {item.removed && (
        <p className="removed-note">
          Removed {timeAgo(item.removed.at)} by {cm.person(item.removed.by).name}
          {item.removed.reason ? ` · ${item.removed.reason}` : ''}
        </p>
      )}
      <div className="row gap-8 mt-12" style={{ flexWrap: 'wrap' }}>
        {mode === 'pending' ? (
          <>
            <button type="button" className="btn btn-primary btn-xs" onClick={() => cm.run(act(item.id, 'approve'), 'Post approved and published')}>
              <Check size={15} /> Approve
            </button>
            <button type="button" className="btn btn-outline btn-xs" onClick={() => setSheet('remove')}>
              <Ban size={15} /> Reject
            </button>
          </>
        ) : mode === 'queue' ? (
          <>
            <button type="button" className="btn btn-soft btn-xs" onClick={() => cm.run(act(item.id, 'dismiss'), 'Approved — reports dismissed')}>
              <Check size={15} /> Approve
            </button>
            <button type="button" className="btn btn-outline btn-xs" onClick={() => setSheet('remove')}>
              <Ban size={15} /> Remove
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-soft btn-xs" onClick={() => cm.run(act(item.id, 'approve'), 'Restored')}>
            <Undo2 size={15} /> Restore
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-xs t-danger" onClick={() => setSheet('purge')}>
          <Trash2 size={15} /> Delete
        </button>
      </div>
      <ReasonSheet open={sheet === 'remove'} onClose={() => setSheet(null)} title={`Remove ${kind}`} reasons={REMOVE_REASONS} danger confirmLabel="Remove" onConfirm={(r) => cm.run(act(item.id, 'remove', r), 'Removed')} />
      <ConfirmSheet
        open={sheet === 'purge'}
        onClose={() => setSheet(null)}
        title="Delete permanently?"
        body={kind === 'post' ? 'The post and all its comments will be erased for everyone.' : 'This comment and its replies will be erased for everyone.'}
        confirmLabel="Delete forever"
        onConfirm={() => cm.run(act(item.id, 'purge'), 'Deleted permanently')}
      />
    </motion.div>
  );
}

function MemberRow({ community, userId }) {
  const cm = useCommunity();
  const roleOf = useRoleOf();
  const [sheet, setSheet] = useState(null);
  const p = cm.person(userId);
  const isOwnerOfCommunity = userId === community.createdBy;
  const isModHere = community.mods.includes(userId);
  const banned = cm.isBanned(community, userId);
  const canManageMods = cm.isAdmin || community.createdBy === cm.me;
  const protectedUser = userId === cm.me || isOwnerOfCommunity || cm.isAdminId(userId);
  const ban = community.banned.find((b) => b.userId === userId);
  const approved = community.approved.includes(userId);
  const postCount = Object.values(cm.data.posts).filter((x) => x.communityId === community.id && x.authorId === userId).length;

  return (
    <div className="card card-pad member-row">
      <div className="row gap-10">
        <Avatar person={p} size={38} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
            <strong className="ellipsis">{p.name}</strong>
            {isOwnerOfCommunity && <span className="role-badge is-owner">Owner</span>}
            {!isOwnerOfCommunity && isModHere && <RoleBadge role="mod" />}
            {(roleOf(userId) === 'owner' || roleOf(userId) === 'admin') && <RoleBadge role="admin" />}
            {userId === cm.me && <RoleBadge role="you" />}
            {approved && !isModHere && (
              <span className="role-badge is-op">
                <PenLine size={11} /> Approved poster
              </span>
            )}
            {p.demo && <span className="t-cap">demo</span>}
          </div>
          <span className="t-cap">
            {banned ? `Banned ${timeAgo(ban.at)}${ban.reason ? ` · ${ban.reason}` : ''}` : `${postCount} post${postCount === 1 ? '' : 's'} here`}
          </span>
        </div>
      </div>
      {!protectedUser && (
        <div className="row gap-8 mt-12" style={{ flexWrap: 'wrap' }}>
          {canManageMods && !banned && (
            <button
              type="button"
              className="btn btn-soft btn-xs"
              onClick={() => cm.run(cm.setModerator(community.id, userId, !isModHere), isModHere ? `${p.name} is no longer a moderator` : `${p.name} is now a moderator`)}
            >
              {isModHere ? <ShieldMinus size={15} /> : <ShieldPlus size={15} />}
              {isModHere ? 'Remove mod' : 'Make mod'}
            </button>
          )}
          {community.type === 'restricted' && !banned && !isModHere && (
            <button
              type="button"
              className="btn btn-soft btn-xs"
              onClick={() => cm.run(cm.setApprovedPoster(community.id, userId, !approved), approved ? `${p.name} can no longer post` : `${p.name} can now post`)}
            >
              <PenLine size={15} /> {approved ? 'Remove posting' : 'Allow posting'}
            </button>
          )}
          {banned ? (
            <button type="button" className="btn btn-outline btn-xs" onClick={() => cm.run(cm.unbanFromCommunity(community.id, userId), `${p.name} unbanned`)}>
              <Undo2 size={15} /> Unban
            </button>
          ) : (
            (!isModHere || canManageMods) && (
              <button type="button" className="btn btn-outline btn-xs t-danger" onClick={() => setSheet('ban')}>
                <Ban size={15} /> Ban
              </button>
            )
          )}
        </div>
      )}
      <ReasonSheet
        open={sheet === 'ban'}
        onClose={() => setSheet(null)}
        title={`Ban ${p.name}?`}
        subtitle={`They won’t be able to post, comment or vote in c/${community.slug}.`}
        reasons={['Repeated rule breaking', 'Spam', 'Harassment', 'Unsafe behaviour at meetups']}
        danger
        confirmLabel="Ban member"
        onConfirm={(r) => cm.run(cm.banFromCommunity(community.id, userId, r), `${p.name} banned`)}
      />
    </div>
  );
}

/** Moderator tools for one community (/c/:slug/mod). */
export default function ModTools() {
  const { slug } = useParams();
  const cm = useCommunity();
  const nav = useNav();
  const [tab, setTab] = useState('queue');
  const [q, setQ] = useState('');
  const community = cm.communityBySlug(slug);

  const { queue, pending, removed, people } = useMemo(() => {
    if (!community) return { queue: [], pending: [], removed: [], people: [] };
    const posts = Object.values(cm.data.posts).filter((p) => p.communityId === community.id);
    const postIds = new Set(posts.map((p) => p.id));
    const comments = Object.values(cm.data.comments).filter((c) => postIds.has(c.postId));
    const items = [...posts.map((p) => ['post', p]), ...comments.map((c) => ['comment', c])];
    const ids = new Set([...community.mods, ...community.members, ...community.banned.map((b) => b.userId), ...posts.map((p) => p.authorId), ...comments.map((c) => c.authorId)]);
    return {
      queue: items.filter(([, x]) => x.reports.length > 0 && !x.removed && !x.deleted && !x.pending).sort((a, b) => b[1].reports.length - a[1].reports.length),
      pending: posts.filter((p) => p.pending && !p.removed && !p.deleted).sort((a, b) => a.createdAt - b.createdAt),
      removed: items.filter(([, x]) => x.removed).sort((a, b) => b[1].removed.at - a[1].removed.at),
      people: [...ids],
    };
  }, [cm.data, community]);

  if (!community) {
    return (
      <Screen header={<TopBar back backTo="/community" title="Mod tools" />}>
        <EmptyState title="Community not found" />
      </Screen>
    );
  }
  if (!cm.isMod(community)) {
    return (
      <Screen header={<TopBar back backTo={`/c/${community.slug}`} title="Mod tools" />}>
        <EmptyState icon={Lock} title="Moderators only" body="You need to be a moderator of this community or a site admin." />
      </Screen>
    );
  }

  const query = q.trim().toLowerCase();
  const requests = [...community.requests].sort((a, b) => a.at - b.at);
  const banned = people.filter((id) => cm.isBanned(community, id));
  const members = people
    .filter((id) => !cm.isBanned(community, id))
    .filter((id) => !query || cm.person(id).name.toLowerCase().includes(query))
    .sort((a, b) => Number(community.mods.includes(b)) - Number(community.mods.includes(a)));
  const log = cm.data.log.filter((l) => l.target === `c/${community.slug}`);

  return (
    <Screen
      header={
        <TopBar
          back
          backTo={`/c/${community.slug}`}
          title="Mod tools"
          right={
            <button type="button" className="icon-btn soft" aria-label="Community settings" onClick={() => nav.go(`/c/${community.slug}/settings`)}>
              <Settings2 size={20} />
            </button>
          }
        />
      }
    >
      <div className="row gap-12">
        <CommunityIcon community={community} size={48} />
        <div style={{ minWidth: 0 }}>
          <h1 className="t-h2 ellipsis">{community.name}</h1>
          <p className="t-cap row gap-4">
            <ShieldCheck size={14} /> {cm.isAdmin && !community.mods.includes(cm.me) ? 'You’re here as site admin' : 'You moderate this community'}
          </p>
        </div>
      </div>

      <div className="stat-grid is-4 mt-16">
        <div className="stat">
          <strong>{queue.length + pending.length}</strong>
          <span>In queue</span>
        </div>
        <div className="stat">
          <strong>{requests.length}</strong>
          <span>Requests</span>
        </div>
        <div className="stat">
          <strong>{removed.length}</strong>
          <span>Removed</span>
        </div>
        <div className="stat">
          <strong>{community.banned.length}</strong>
          <span>Banned</span>
        </div>
      </div>

      <Segmented
        className="mt-16 seg-fit"
        size="sm"
        options={[
          { value: 'queue', label: 'Queue', count: queue.length + pending.length },
          { value: 'requests', label: 'Requests', count: requests.length },
          { value: 'removed', label: 'Removed' },
          { value: 'members', label: 'People' },
          { value: 'log', label: 'Log' },
        ]}
        value={tab}
        onChange={setTab}
      />

      <div className="list mt-16">
        {tab === 'queue' &&
          (queue.length || pending.length ? (
            <>
              {pending.length > 0 && (
                <div className="section-head" style={{ marginTop: 0 }}>
                  <h3>Waiting for approval</h3>
                  <span className="t-cap">{pending.length}</span>
                </div>
              )}
              {pending.map((p) => (
                <ModItem key={p.id} kind="post" item={p} mode="pending" />
              ))}
              {queue.length > 0 && pending.length > 0 && (
                <div className="section-head">
                  <h3>Reported</h3>
                  <span className="t-cap">{queue.length}</span>
                </div>
              )}
              {queue.map(([kind, item]) => (
                <ModItem key={item.id} kind={kind} item={item} />
              ))}
            </>
          ) : (
            <EmptyState icon={Inbox} title="Queue is clear" body={community.approvePosts ? 'Posts waiting for approval and reported content show up here.' : 'Reported posts and comments show up here.'} />
          ))}

        {tab === 'requests' &&
          (requests.length ? (
            requests.map((r) => {
              const p = cm.person(r.userId);
              return (
                <motion.div key={r.userId} layout className="card card-pad member-row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="row gap-10">
                    <Avatar person={p} size={38} />
                    <div className="grow" style={{ minWidth: 0 }}>
                      <strong className="ellipsis" style={{ display: 'block' }}>
                        {p.name}
                      </strong>
                      <span className="t-cap">Asked to join {timeAgo(r.at)}</span>
                    </div>
                  </div>
                  <div className="row gap-8 mt-12">
                    <button type="button" className="btn btn-primary btn-xs" onClick={() => cm.run(cm.respondJoinRequest(community.id, r.userId, true), `${p.name} is now a member`)}>
                      <UserPlus size={15} /> Approve
                    </button>
                    <button type="button" className="btn btn-outline btn-xs" onClick={() => cm.run(cm.respondJoinRequest(community.id, r.userId, false), 'Request declined')}>
                      <X size={15} /> Decline
                    </button>
                  </div>
                </motion.div>
              );
            })
          ) : (
            <EmptyState
              icon={UserPlus}
              title="No join requests"
              body={community.type === 'private' ? 'When someone asks to join, approve or decline them here.' : 'Only private communities get join requests. Change this in Settings → Privacy.'}
            />
          ))}

        {tab === 'removed' &&
          (removed.length ? (
            removed.map(([kind, item]) => <ModItem key={item.id} kind={kind} item={item} mode="removed" />)
          ) : (
            <EmptyState icon={MessageSquare} title="Nothing removed" body="Removed posts and comments can be restored from here." />
          ))}

        {tab === 'members' && (
          <>
            <div className="input-wrap">
              <Search size={19} />
              <input className="input search" placeholder="Search people" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {members.map((id) => (
              <MemberRow key={id} community={community} userId={id} />
            ))}
            {!members.length && <EmptyState icon={UsersRound} title="No one found" />}
            {banned.length > 0 && (
              <>
                <div className="section-head">
                  <h3>Banned</h3>
                  <span className="t-cap">{banned.length}</span>
                </div>
                {banned.map((id) => (
                  <MemberRow key={id} community={community} userId={id} />
                ))}
              </>
            )}
          </>
        )}

        {tab === 'log' &&
          (log.length ? (
            log.map((l) => (
              <div key={l.id} className="log-row">
                <ScrollText size={16} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <p>
                    <strong>{cm.person(l.actor).name}</strong> {l.action.toLowerCase()}
                  </p>
                  {l.detail && <p className="t-cap ellipsis">{l.detail}</p>}
                </div>
                <span className="t-cap">{timeAgo(l.at)}</span>
              </div>
            ))
          ) : (
            <EmptyState icon={ScrollText} title="No moderator actions yet" body="Every moderator action is recorded here." />
          ))}
      </div>
    </Screen>
  );
}
