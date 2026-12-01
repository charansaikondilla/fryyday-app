import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowBigDown,
  ArrowBigUp,
  Ban,
  Check,
  ChevronDown,
  Clock3,
  Crown,
  Ellipsis,
  Flag,
  Link2,
  Lock,
  LockOpen,
  MessageSquare,
  Pencil,
  Pin,
  PinOff,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Undo2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { useToast } from '../context/ToastContext';
import { COMMENT_MAX, domainOf, formatCount, formatScore, REMOVE_REASONS, REPORT_REASONS, BODY_MAX, voteTally } from '../lib/community';
import { timeAgo } from '../lib/dates';
import { useNav } from '../lib/nav';
import { cx, shareOrCopy } from '../lib/utils';
import { Avatar, Radio, Sheet } from './ui';

/* --------------------------------------------------------------------------
   Small building blocks
   -------------------------------------------------------------------------- */

export function CommunityIcon({ community, size = 40 }) {
  return (
    <span className={cx('cm-icon', community?.icon && 'has-img')} style={{ width: size, height: size, fontSize: Math.round(size * 0.5), '--cm-color': community?.color || 'var(--accent)' }} aria-hidden="true">
      {community?.icon ? <img src={community.icon} alt="" draggable={false} /> : community?.emoji || '💬'}
    </span>
  );
}

/** A post flair, in the color the community picked for it. */
export function FlairTag({ community, text }) {
  if (!text) return null;
  const color = community?.flairs?.find((f) => f.text === text)?.color;
  return (
    <span className={cx('flair', color && 'has-color')} style={color ? { '--flair': color } : undefined}>
      {text}
    </span>
  );
}

/** Join / Joined / Request to join / Requested — handles public and private communities. */
export function JoinButton({ community, size = 'md', className, compact = false }) {
  const cm = useCommunity();
  if (!community) return null;
  const joined = cm.isMember(community);
  const requested = cm.hasRequested(community);
  const priv = community.type === 'private' && !cm.isMod(community);
  const label = joined ? 'Joined' : requested ? 'Requested' : priv ? (compact ? 'Ask' : 'Request to join') : 'Join';
  const Icon = joined ? UserCheck : requested ? Clock3 : UserPlus;
  const onClick = (e) => {
    e.stopPropagation();
    const res = cm.toggleJoin(community.id);
    if (!res.ok) return cm.run(res);
    if (res.requested) return cm.run(res, { title: 'Request sent', body: `The moderators of c/${community.slug} will review it.`, icon: 'check' });
    if (res.cancelled) return cm.run(res, 'Join request cancelled');
    if (res.joined) return cm.run(res, { title: `Welcome to c/${community.slug}!`, body: res.welcome || 'Posts from this community now show in your feed.', icon: 'check' });
    return cm.run(res, `Left c/${community.slug}`);
  };
  return (
    <button type="button" className={cx('btn', `btn-${size}`, joined || requested ? 'btn-outline' : 'btn-primary', className)} onClick={onClick} aria-pressed={joined}>
      {size !== 'xs' && <Icon size={17} strokeWidth={2.4} />}
      {label}
    </button>
  );
}

export function RoleBadge({ role }) {
  if (!role) return null;
  const map = {
    owner: { label: 'Site owner', Icon: Crown, cls: 'is-owner' },
    admin: { label: 'Admin', Icon: ShieldCheck, cls: 'is-admin' },
    mod: { label: 'Mod', Icon: ShieldCheck, cls: 'is-mod' },
    op: { label: 'OP', Icon: null, cls: 'is-op' },
    you: { label: 'You', Icon: null, cls: 'is-you' },
  };
  const r = map[role];
  if (!r) return null;
  return (
    <span className={cx('role-badge', r.cls)}>
      {r.Icon && <r.Icon size={11} strokeWidth={2.6} />}
      {r.label}
    </span>
  );
}

/** Highest role of a user inside a community (for badges next to names). */
export function useRoleOf() {
  const { ownerId, isAdminId } = useCommunity();
  return (userId, community) => {
    if (userId === ownerId) return 'owner';
    if (isAdminId(userId)) return 'admin';
    if (community && community.mods.includes(userId)) return 'mod';
    return null;
  };
}

/**
 * Up / down voting. Each person's vote counts exactly +1 (up) or −1 (down); tapping the same
 * arrow again takes the vote back. The number shown is the total: upvotes minus downvotes.
 */
export function VotePill({ item, kind, size = 'md', detailed = false }) {
  const { me, vote, run } = useCommunity();
  const [pops, setPops] = useState([]);
  const { up, down, score: s } = voteTally(item);
  const mine = me ? item.votes[me] : undefined;
  const icon = size === 'sm' ? 17 : 20;
  const press = (dir) => (e) => {
    e.stopPropagation();
    const undo = mine === dir;
    if (!run(vote(kind, item.id, dir))) return;
    const pop = { id: `${Date.now()}-${Math.random()}`, text: undo ? (dir === 1 ? '−1' : '+1') : dir === 1 ? '+1' : '−1', dir: undo ? -dir : dir };
    setPops((list) => [...list.slice(-2), pop]);
    setTimeout(() => setPops((list) => list.filter((p) => p.id !== pop.id)), 900);
  };
  return (
    <div className="cvote-wrap" onClick={(e) => e.stopPropagation()}>
      <div
        className={cx('cvote', `cvote-${size}`, mine === 1 && 'is-up', mine === -1 && 'is-down')}
        role="group"
        aria-label={`Score ${formatScore(s)}: ${up} upvote${up === 1 ? '' : 's'}, ${down} downvote${down === 1 ? '' : 's'}`}
      >
        <motion.button type="button" whileTap={{ scale: 0.75 }} className="cvote-btn up" aria-label={mine === 1 ? 'Remove your upvote' : 'Upvote (+1)'} aria-pressed={mine === 1} onClick={press(1)}>
          <ArrowBigUp size={icon} strokeWidth={2.2} fill={mine === 1 ? 'currentColor' : 'none'} />
        </motion.button>
        <motion.span key={s} className={cx('cvote-n', s > 0 && 'is-pos', s < 0 && 'is-neg')} initial={{ y: -6, opacity: 0.2 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.18 }}>
          {formatScore(s)}
        </motion.span>
        <motion.button type="button" whileTap={{ scale: 0.75 }} className="cvote-btn down" aria-label={mine === -1 ? 'Remove your downvote' : 'Downvote (−1)'} aria-pressed={mine === -1} onClick={press(-1)}>
          <ArrowBigDown size={icon} strokeWidth={2.2} fill={mine === -1 ? 'currentColor' : 'none'} />
        </motion.button>
        <AnimatePresence>
          {pops.map((p) => (
            <motion.span
              key={p.id}
              className={cx('cvote-pop', p.dir === 1 && 'is-up', p.dir === -1 && 'is-down')}
              initial={{ opacity: 0, y: 0, scale: 0.7 }}
              animate={{ opacity: 1, y: -26, scale: 1 }}
              exit={{ opacity: 0, y: -36 }}
              transition={{ duration: 0.45 }}
              aria-hidden="true"
            >
              {p.text}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      {detailed && <VoteTally item={item} />}
    </div>
  );
}

/** "▲ 11 up  ▼ 1 down  92% upvoted" */
export function VoteTally({ item, className }) {
  const { up, down } = voteTally(item);
  return (
    <span className={cx('cvote-tally t-cap', className)}>
      <span className="is-up">▲ {up} up</span>
      <span className="is-down">▼ {down} down</span>
      {up + down > 0 && <span>{Math.round((up / (up + down)) * 100)}% upvoted</span>}
    </span>
  );
}

export function EmptyState({ icon: Icon = MessageSquare, title, body, action }) {
  return (
    <motion.div className="cm-empty" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <span className="cm-empty-icon">
        <Icon size={26} strokeWidth={2} />
      </span>
      <h3 className="t-h3">{title}</h3>
      {body && <p className="t-sub">{body}</p>}
      {action}
    </motion.div>
  );
}

/* --------------------------------------------------------------------------
   Generic sheets
   -------------------------------------------------------------------------- */

/** A bottom sheet with a list of actions. items: [{ icon, label, sub, danger, onClick }] */
export function MenuSheet({ open, onClose, title, items }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="list">
        {items.filter(Boolean).map((it) => (
          <button
            key={it.label}
            type="button"
            className={cx('list-row', it.danger && 'danger')}
            onClick={() => {
              onClose();
              it.onClick();
            }}
          >
            <it.icon className="row-icon" size={21} strokeWidth={2.1} />
            <span className="row-text">
              {it.label}
              {it.sub && <small>{it.sub}</small>}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/** Pick a reason (report / remove / ban) and confirm. */
export function ReasonSheet({ open, onClose, title, subtitle, reasons, confirmLabel = 'Submit', danger = false, onConfirm, allowCustom = true }) {
  const [picked, setPicked] = useState('');
  const [custom, setCustom] = useState('');
  const close = () => {
    setPicked('');
    setCustom('');
    onClose();
  };
  const reason = picked === '__custom' ? custom.trim() : picked;
  return (
    <Sheet
      open={open}
      onClose={close}
      title={title}
      subtitle={subtitle}
      footer={
        <button
          type="button"
          className={cx('btn btn-block', danger ? 'btn-danger' : 'btn-primary')}
          disabled={!reason}
          onClick={() => {
            const ok = onConfirm(reason);
            if (ok !== false) close();
          }}
        >
          {confirmLabel}
        </button>
      }
    >
      <div className="list">
        {reasons.map((r) => (
          <button key={r} type="button" className={cx('option-row', picked === r && 'is-on')} onClick={() => setPicked(r)}>
            <span className="grow">{r}</span>
            <Radio on={picked === r} />
          </button>
        ))}
        {allowCustom && (
          <button type="button" className={cx('option-row', picked === '__custom' && 'is-on')} onClick={() => setPicked('__custom')}>
            <span className="grow">Other reason…</span>
            <Radio on={picked === '__custom'} />
          </button>
        )}
        {picked === '__custom' && (
          <input className="input" autoFocus maxLength={200} placeholder="Describe the reason" value={custom} onChange={(e) => setCustom(e.target.value)} />
        )}
      </div>
    </Sheet>
  );
}

export function ConfirmSheet({ open, onClose, title, body, confirmLabel = 'Confirm', danger = true, onConfirm }) {
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={body}>
      <div className="col gap-10">
        <button
          type="button"
          className={cx('btn btn-block', danger ? 'btn-danger' : 'btn-primary')}
          onClick={() => {
            const ok = onConfirm();
            if (ok !== false) onClose();
          }}
        >
          {confirmLabel}
        </button>
        <button type="button" className="btn btn-outline btn-block" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

export function EditTextSheet({ open, onClose, title, initial, max, onSave, placeholder }) {
  const [text, setText] = useState(initial || '');
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setText(initial || '');
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => {
            if (onSave(text) !== false) onClose();
          }}
        >
          Save changes
        </button>
      }
    >
      <textarea className="input textarea" rows={7} maxLength={max} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
      <p className="t-cap mt-8" style={{ textAlign: 'right' }}>
        {text.length.toLocaleString()}/{max.toLocaleString()}
      </p>
    </Sheet>
  );
}

/* --------------------------------------------------------------------------
   Post actions (⋯ menu) — what you see depends on who you are
   -------------------------------------------------------------------------- */

export function PostActions({ post, community, onDeleted, className }) {
  const cm = useCommunity();
  const nav = useNav();
  const [sheet, setSheet] = useState(null);
  const mine = post.authorId === cm.me;
  const mod = cm.isMod(community);
  const close = () => setSheet(null);

  const items = [
    !mine && !post.deleted && { icon: Flag, label: 'Report', onClick: () => setSheet('report') },
    mine && !post.deleted && !post.removed && { icon: Pencil, label: 'Edit post text', onClick: () => setSheet('edit') },
    mine && !post.deleted && { icon: Trash2, label: 'Delete my post', danger: true, onClick: () => setSheet('delete') },
    mod && !post.deleted && !post.removed && {
      icon: post.pinned ? PinOff : Pin,
      label: post.pinned ? 'Unpin post' : 'Pin to top of community',
      sub: 'Moderator',
      onClick: () => cm.run(cm.modPost(post.id, 'pin'), post.pinned ? 'Post unpinned' : 'Post pinned'),
    },
    mod && !post.deleted && {
      icon: post.locked ? LockOpen : Lock,
      label: post.locked ? 'Unlock comments' : 'Lock comments',
      sub: 'Moderator',
      onClick: () => cm.run(cm.modPost(post.id, 'lock'), post.locked ? 'Comments unlocked' : 'Comments locked'),
    },
    mod && post.pending && !post.removed && !post.deleted && {
      icon: Check,
      label: 'Approve post',
      sub: 'Publish it to the community',
      onClick: () => cm.run(cm.modPost(post.id, 'approve'), 'Post approved and published'),
    },
    mod && post.reports.length > 0 && !post.removed && {
      icon: Check,
      label: `Approve (dismiss ${post.reports.length} report${post.reports.length > 1 ? 's' : ''})`,
      sub: 'Moderator',
      onClick: () => cm.run(cm.modPost(post.id, 'dismiss'), 'Reports dismissed'),
    },
    mod && !post.removed && !post.deleted && { icon: ShieldAlert, label: 'Remove post', sub: 'Hidden from everyone except moderators', danger: true, onClick: () => setSheet('remove') },
    mod && post.removed && { icon: Undo2, label: 'Restore post', sub: 'Make it visible again', onClick: () => cm.run(cm.modPost(post.id, 'approve'), 'Post restored') },
    mod && post.authorId !== cm.me && !cm.isAdminId(post.authorId) && post.authorId !== community?.createdBy && {
      icon: Ban,
      label: cm.isBanned(community, post.authorId) ? 'Author is banned' : `Ban ${cm.person(post.authorId).name} from c/${community?.slug}`,
      sub: 'Moderator',
      danger: true,
      onClick: () => (cm.isBanned(community, post.authorId) ? cm.run(cm.unbanFromCommunity(community.id, post.authorId), 'Member unbanned') : setSheet('ban')),
    },
    mod && { icon: Trash2, label: 'Delete permanently', sub: 'Removes the post and all comments', danger: true, onClick: () => setSheet('purge') },
  ];

  return (
    <>
      <button
        type="button"
        className={cx('icon-btn soft cm-more', className)}
        aria-label="Post options"
        onClick={(e) => {
          e.stopPropagation();
          setSheet('menu');
        }}
      >
        <Ellipsis size={19} strokeWidth={2.4} />
      </button>
      <div onClick={(e) => e.stopPropagation()}>
        <MenuSheet open={sheet === 'menu'} onClose={close} title={mod ? 'Post options · Moderator' : 'Post options'} items={items} />
        <ReasonSheet
          open={sheet === 'report'}
          onClose={close}
          title="Report post"
          subtitle={`Reports go to the moderators of c/${community?.slug}. They won’t see who reported.`}
          reasons={REPORT_REASONS}
          allowCustom={false}
          confirmLabel="Send report"
          onConfirm={(r) => cm.run(cm.report('post', post.id, r), { title: 'Thanks for reporting', body: 'The moderators will review it.', icon: 'check' })}
        />
        <ReasonSheet
          open={sheet === 'remove'}
          onClose={close}
          title="Remove post"
          subtitle="The author and moderators can still see it, marked as removed."
          reasons={REMOVE_REASONS}
          danger
          confirmLabel="Remove post"
          onConfirm={(r) => cm.run(cm.modPost(post.id, 'remove', r), 'Post removed')}
        />
        <ReasonSheet
          open={sheet === 'ban'}
          onClose={close}
          title={`Ban ${cm.person(post.authorId).name}?`}
          subtitle={`They won’t be able to post, comment or vote in c/${community?.slug}.`}
          reasons={['Repeated rule breaking', 'Spam', 'Harassment', 'Unsafe behaviour at meetups']}
          danger
          confirmLabel="Ban member"
          onConfirm={(r) => cm.run(cm.banFromCommunity(community.id, post.authorId, r), 'Member banned')}
        />
        <ConfirmSheet
          open={sheet === 'delete'}
          onClose={close}
          title="Delete your post?"
          body="The title stays so comments make sense, but your text and media are removed. This can’t be undone."
          confirmLabel="Delete post"
          onConfirm={() => cm.run(cm.deleteOwnPost(post.id), 'Post deleted')}
        />
        <ConfirmSheet
          open={sheet === 'purge'}
          onClose={close}
          title="Delete permanently?"
          body="The post and every comment on it will be erased for everyone. This can’t be undone."
          confirmLabel="Delete forever"
          onConfirm={() => {
            const ok = cm.run(cm.modPost(post.id, 'purge'), 'Post deleted permanently');
            if (ok) {
              if (onDeleted) onDeleted();
              else if (community) nav.go(`/c/${community.slug}`, { replace: true });
            }
            return ok;
          }}
        />
        <EditTextSheet
          open={sheet === 'edit'}
          onClose={close}
          title="Edit post"
          initial={post.body}
          max={BODY_MAX}
          placeholder="Text (optional)"
          onSave={(t) => cm.run(cm.editPost(post.id, t), 'Post updated')}
        />
      </div>
    </>
  );
}

/* --------------------------------------------------------------------------
   Post card (feeds)
   -------------------------------------------------------------------------- */

export function PostCard({ post, showCommunity = true, index = 0 }) {
  const cm = useCommunity();
  const nav = useNav();
  const toast = useToast();
  const roleOf = useRoleOf();
  const community = cm.data.communities[post.communityId];
  const author = cm.person(post.authorId);
  const mod = cm.isMod(community);
  const open = () => nav.go(`/c/${community.slug}/post/${post.id}`);
  const hiddenForMe = post.removed && !mod && post.authorId !== cm.me;
  if (!community) return null;

  return (
    <motion.article
      className={cx('card post-card pressable', post.removed && 'is-removed', post.pinned && 'is-pinned')}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.035, duration: 0.35 }}
      onClick={open}
    >
      <div className="post-meta">
        {showCommunity ? (
          <button
            type="button"
            className="post-community"
            onClick={(e) => {
              e.stopPropagation();
              nav.go(`/c/${community.slug}`);
            }}
          >
            <CommunityIcon community={community} size={22} />
            c/{community.slug}
          </button>
        ) : (
          <span className="post-author">
            <Avatar person={author} size={22} />
            {post.deleted ? '[deleted]' : author.name}
          </span>
        )}
        {showCommunity && !post.deleted && <span className="t-cap">· {author.name}</span>}
        {!post.deleted && <RoleBadge role={roleOf(post.authorId, community)} />}
        <span className="t-cap">· {timeAgo(post.createdAt)}</span>
        <span className="grow" />
        <PostActions post={post} community={community} onDeleted={() => {}} />
      </div>

      <div className="post-flags">
        {post.pinned && (
          <span className="flag-pill is-pin">
            <Pin size={12} strokeWidth={2.6} /> Pinned
          </span>
        )}
        {post.locked && (
          <span className="flag-pill">
            <Lock size={12} strokeWidth={2.6} /> Locked
          </span>
        )}
        {post.removed && <span className="flag-pill is-danger">Removed by mods</span>}
        {post.pending && !post.removed && (
          <span className="flag-pill is-warn">
            <Clock3 size={12} strokeWidth={2.6} /> Waiting for approval
          </span>
        )}
        {mod && post.reports.length > 0 && !post.removed && (
          <span className="flag-pill is-danger">
            <Flag size={12} strokeWidth={2.6} /> {post.reports.length} report{post.reports.length > 1 ? 's' : ''}
          </span>
        )}
        <FlairTag community={community} text={post.flair} />
      </div>

      <h3 className="post-title">{hiddenForMe ? '[removed]' : post.title}</h3>

      {!hiddenForMe && !post.deleted && (
        <>
          {post.kind === 'image' && post.image && (
            <div className="post-image">
              <img src={post.image} alt="" loading="lazy" draggable={false} />
            </div>
          )}
          {post.kind === 'link' && post.link && (
            <a
              className="post-link"
              href={post.link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              onClick={(e) => e.stopPropagation()}
            >
              <Link2 size={16} strokeWidth={2.4} />
              <span className="ellipsis">{domainOf(post.link)}</span>
            </a>
          )}
          {post.body && <p className="post-preview">{post.body}</p>}
        </>
      )}
      {post.deleted && <p className="post-preview t-muted">[deleted by author]</p>}

      <div className="post-foot">
        <VotePill item={post} kind="post" size="sm" />
        <button type="button" className="post-foot-btn" onClick={(e) => (e.stopPropagation(), open())}>
          <MessageSquare size={17} strokeWidth={2.2} />
          {formatCount(cm.commentCount(post.id))}
        </button>
        <button
          type="button"
          className="post-foot-btn"
          aria-label="Share"
          onClick={async (e) => {
            e.stopPropagation();
            const url = `${window.location.href.split('#')[0]}#/c/${community.slug}/post/${post.id}`;
            const res = await shareOrCopy({ title: post.title, text: post.title, url });
            if (res === 'copied') toast.show({ title: 'Link copied', icon: 'link' });
          }}
        >
          <Share2 size={17} strokeWidth={2.2} />
        </button>
      </div>
    </motion.article>
  );
}

/* --------------------------------------------------------------------------
   Threaded comments
   -------------------------------------------------------------------------- */

export function CommentComposer({ placeholder = 'Add a comment', onSubmit, onCancel, autoFocus, compact }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={cx('comment-composer', compact && 'is-compact')}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setBusy(true);
        const ok = onSubmit(text);
        setBusy(false);
        if (ok !== false) setText('');
      }}
    >
      <textarea
        className="input textarea"
        rows={compact ? 2 : 3}
        maxLength={COMMENT_MAX}
        placeholder={placeholder}
        value={text}
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="row gap-8" style={{ justifyContent: 'flex-end' }}>
        {onCancel && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim() || busy}>
          {compact ? 'Reply' : 'Comment'}
        </button>
      </div>
    </form>
  );
}

function CommentActions({ comment, community }) {
  const cm = useCommunity();
  const [sheet, setSheet] = useState(null);
  const mine = comment.authorId === cm.me;
  const mod = cm.isMod(community);
  const close = () => setSheet(null);
  const items = [
    !mine && !comment.deleted && { icon: Flag, label: 'Report', onClick: () => setSheet('report') },
    mine && !comment.deleted && !comment.removed && { icon: Pencil, label: 'Edit', onClick: () => setSheet('edit') },
    mine && !comment.deleted && { icon: Trash2, label: 'Delete my comment', danger: true, onClick: () => setSheet('delete') },
    mod && comment.reports.length > 0 && !comment.removed && { icon: Check, label: `Approve (dismiss ${comment.reports.length} report${comment.reports.length > 1 ? 's' : ''})`, sub: 'Moderator', onClick: () => cm.run(cm.modComment(comment.id, 'dismiss'), 'Reports dismissed') },
    mod && !comment.removed && !comment.deleted && { icon: ShieldAlert, label: 'Remove comment', sub: 'Moderator', danger: true, onClick: () => setSheet('remove') },
    mod && comment.removed && { icon: Undo2, label: 'Restore comment', sub: 'Moderator', onClick: () => cm.run(cm.modComment(comment.id, 'approve'), 'Comment restored') },
    mod && comment.authorId !== cm.me && !cm.isAdminId(comment.authorId) && comment.authorId !== community?.createdBy && !cm.isBanned(community, comment.authorId) && {
      icon: Ban,
      label: `Ban ${cm.person(comment.authorId).name}`,
      sub: `From c/${community?.slug}`,
      danger: true,
      onClick: () => setSheet('ban'),
    },
    mod && { icon: Trash2, label: 'Delete permanently', sub: 'Also deletes replies', danger: true, onClick: () => setSheet('purge') },
  ];
  return (
    <>
      <button type="button" className="comment-btn" aria-label="Comment options" onClick={() => setSheet('menu')}>
        <Ellipsis size={17} strokeWidth={2.4} />
      </button>
      <MenuSheet open={sheet === 'menu'} onClose={close} title={mod ? 'Comment options · Moderator' : 'Comment options'} items={items} />
      <ReasonSheet open={sheet === 'report'} onClose={close} title="Report comment" reasons={REPORT_REASONS} allowCustom={false} confirmLabel="Send report" onConfirm={(r) => cm.run(cm.report('comment', comment.id, r), { title: 'Thanks for reporting', body: 'The moderators will review it.', icon: 'check' })} />
      <ReasonSheet open={sheet === 'remove'} onClose={close} title="Remove comment" reasons={REMOVE_REASONS} danger confirmLabel="Remove comment" onConfirm={(r) => cm.run(cm.modComment(comment.id, 'remove', r), 'Comment removed')} />
      <ReasonSheet
        open={sheet === 'ban'}
        onClose={close}
        title={`Ban ${cm.person(comment.authorId).name}?`}
        subtitle={`They won’t be able to post, comment or vote in c/${community?.slug}.`}
        reasons={['Repeated rule breaking', 'Spam', 'Harassment', 'Unsafe behaviour at meetups']}
        danger
        confirmLabel="Ban member"
        onConfirm={(r) => cm.run(cm.banFromCommunity(community.id, comment.authorId, r), 'Member banned')}
      />
      <ConfirmSheet open={sheet === 'delete'} onClose={close} title="Delete your comment?" body="It will show as [deleted]. Replies stay." confirmLabel="Delete" onConfirm={() => cm.run(cm.deleteOwnComment(comment.id), 'Comment deleted')} />
      <ConfirmSheet open={sheet === 'purge'} onClose={close} title="Delete permanently?" body="This comment and all replies under it will be erased for everyone." confirmLabel="Delete forever" onConfirm={() => cm.run(cm.modComment(comment.id, 'purge'), 'Comment deleted')} />
      <EditTextSheet open={sheet === 'edit'} onClose={close} title="Edit comment" initial={comment.body} max={COMMENT_MAX} onSave={(t) => cm.run(cm.editComment(comment.id, t), 'Comment updated')} />
    </>
  );
}

const MAX_DEPTH = 6;

export function CommentNode({ comment, childrenOf, post, community, depth = 0, sortList }) {
  const cm = useCommunity();
  const roleOf = useRoleOf();
  const [collapsed, setCollapsed] = useState(false);
  const [replying, setReplying] = useState(false);
  const kids = sortList(childrenOf[comment.id] || []);
  const mod = cm.isMod(community);
  const author = cm.person(comment.authorId);
  const hidden = comment.removed && !mod && comment.authorId !== cm.me;
  const countAll = (id) => (childrenOf[id] || []).reduce((n, c) => n + 1 + countAll(c.id), 0);
  const role = roleOf(comment.authorId, community) || (comment.authorId === post.authorId ? 'op' : null);

  return (
    <div className={cx('comment', depth > 0 && 'is-child', depth >= MAX_DEPTH && 'is-flat')}>
      <button type="button" className="comment-rail" aria-label={collapsed ? 'Expand thread' : 'Collapse thread'} onClick={() => setCollapsed((v) => !v)} />
      <div className="comment-main">
        <div className="comment-head">
          {comment.deleted || hidden ? (
            <span className="t-cap">{comment.deleted ? '[deleted]' : '[removed]'}</span>
          ) : (
            <>
              <Avatar person={author} size={24} />
              <strong className="comment-name">{author.name}</strong>
              <RoleBadge role={role} />
            </>
          )}
          <span className="t-cap">· {timeAgo(comment.createdAt)}{comment.editedAt ? ' · edited' : ''}</span>
          {collapsed && (
            <button type="button" className="text-link t-cap" onClick={() => setCollapsed(false)}>
              <ChevronDown size={14} /> {countAll(comment.id) + 1}
            </button>
          )}
        </div>
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22 }} style={{ overflow: 'hidden' }}>
              {comment.removed && (mod || comment.authorId === cm.me) && (
                <p className="removed-note">Removed by moderators{comment.removed.reason ? ` · ${comment.removed.reason}` : ''}</p>
              )}
              {mod && comment.reports.length > 0 && !comment.removed && (
                <p className="removed-note is-warn">
                  <Flag size={12} /> {comment.reports.length} report{comment.reports.length > 1 ? 's' : ''}: {comment.reports.map((r) => r.reason).join(', ')}
                </p>
              )}
              <p className={cx('comment-body', (comment.deleted || hidden) && 't-muted')}>
                {comment.deleted ? 'This comment was deleted by its author.' : hidden ? 'This comment was removed by the moderators.' : comment.body}
              </p>
              <div className="comment-actions">
                {!comment.deleted && !comment.removed && <VotePill item={comment} kind="comment" size="sm" />}
                {!comment.deleted && !comment.removed && (
                  <button
                    type="button"
                    className="comment-btn"
                    onClick={() => {
                      const block = cm.commentBlock(post);
                      if (block) cm.run({ ok: false, error: block });
                      else setReplying((v) => !v);
                    }}
                  >
                    <MessageSquare size={15} strokeWidth={2.3} /> Reply
                  </button>
                )}
                <CommentActions comment={comment} community={community} />
              </div>
              {replying && (
                <CommentComposer
                  compact
                  autoFocus
                  placeholder={`Reply to ${author.name}`}
                  onCancel={() => setReplying(false)}
                  onSubmit={(text) => {
                    const ok = cm.run(cm.addComment(post.id, comment.id, text));
                    if (ok) setReplying(false);
                    return ok;
                  }}
                />
              )}
              {kids.length > 0 && (
                <div className="comment-children">
                  {kids.map((k) => (
                    <CommentNode key={k.id} comment={k} childrenOf={childrenOf} post={post} community={community} depth={depth + 1} sortList={sortList} />
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
