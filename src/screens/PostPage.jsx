import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { Clock3, Flag, Link2, Lock, MessageSquare, Pin, Share2 } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { useToast } from '../context/ToastContext';
import { domainOf, formatCount, sortComments } from '../lib/community';
import { timeAgo } from '../lib/dates';
import { useNav } from '../lib/nav';
import { cx, shareOrCopy } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Avatar, Segmented } from '../components/ui';
import { CommentComposer, CommentNode, CommunityIcon, EmptyState, FlairTag, JoinButton, PostActions, RoleBadge, useRoleOf, VotePill, VoteTally } from '../components/CommunityUI';

export default function PostPage() {
  const { slug, postId } = useParams();
  const cm = useCommunity();
  const nav = useNav();
  const toast = useToast();
  const roleOf = useRoleOf();
  const post = cm.data.posts[postId] || null;
  const community = post ? cm.data.communities[post.communityId] : cm.communityBySlug(slug);
  const [sort, setSort] = useState(community?.commentSort || 'best');
  const comments = post ? cm.commentsByPost[post.id] || [] : [];

  const childrenOf = useMemo(() => {
    const map = {};
    for (const c of comments) (map[c.parentId || 'root'] ||= []).push(c);
    return map;
  }, [comments]);

  if (!post || !community) {
    return (
      <Screen header={<TopBar back backTo={community ? `/c/${community.slug}` : '/community'} title="Post" />}>
        <EmptyState
          title="Post not found"
          body="It may have been deleted by its author or the moderators."
          action={
            <button type="button" className="btn btn-primary mt-16" onClick={() => nav.replace(community ? `/c/${community.slug}` : '/community')}>
              {community ? `Back to c/${community.slug}` : 'Browse communities'}
            </button>
          }
        />
      </Screen>
    );
  }

  if (!cm.canView(community) || (post.pending && !cm.isMod(community) && post.authorId !== cm.me)) {
    const priv = !cm.canView(community);
    return (
      <Screen header={<TopBar back backTo={`/c/${community.slug}`} title={`c/${community.slug}`} />}>
        <EmptyState
          icon={priv ? Lock : Clock3}
          title={priv ? 'This post is in a private community' : 'Waiting for approval'}
          body={priv ? `Only members of c/${community.slug} can read it. Ask to join and a moderator will review your request.` : 'A moderator needs to approve this post before others can see it.'}
          action={priv ? <JoinButton community={community} className="mt-16" /> : null}
        />
      </Screen>
    );
  }

  const mod = cm.isMod(community);
  const author = cm.person(post.authorId);
  const hidden = post.removed && !mod && post.authorId !== cm.me;
  const block = cm.commentBlock(post);
  const sortList = (list) => sortComments(list, sort);
  const top = sortList(childrenOf.root || []);
  const joined = cm.isMember(community);

  return (
    <Screen
      header={
        <TopBar
          back
          backTo={`/c/${community.slug}`}
          center={
            <button type="button" className="topbar-community" onClick={() => nav.go(`/c/${community.slug}`)}>
              <CommunityIcon community={community} size={24} />
              <span className="ellipsis">c/{community.slug}</span>
            </button>
          }
          right={<PostActions post={post} community={community} />}
        />
      }
    >
      <motion.article initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="post-full">
        <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
          <Avatar person={author} size={34} />
          <div style={{ minWidth: 0 }}>
            <div className="row gap-6">
              <strong>{post.deleted ? '[deleted]' : author.name}</strong>
              {!post.deleted && <RoleBadge role={roleOf(post.authorId, community)} />}
            </div>
            <span className="t-cap">
              {timeAgo(post.createdAt)}
              {post.editedAt ? ` · edited ${timeAgo(post.editedAt)}` : ''}
            </span>
          </div>
          <span className="grow" />
          {!joined && <JoinButton community={community} size="xs" compact />}
        </div>

        <div className="post-flags mt-12">
          {post.pinned && (
            <span className="flag-pill is-pin">
              <Pin size={12} strokeWidth={2.6} /> Pinned by mods
            </span>
          )}
          {post.locked && (
            <span className="flag-pill">
              <Lock size={12} strokeWidth={2.6} /> Comments locked
            </span>
          )}
          <FlairTag community={community} text={post.flair} />
        </div>

        {post.pending && !post.removed && (
          <div className="note is-warn mt-12">
            <Clock3 size={18} />
            <span>{mod ? 'This post is waiting for approval. Approve it from the ⋯ menu or Mod tools.' : 'Waiting for a moderator to approve it. Only you and the moderators can see it for now.'}</span>
          </div>
        )}

        <h1 className="post-full-title">{hidden ? '[removed]' : post.title}</h1>

        {post.removed && (mod || post.authorId === cm.me) && (
          <div className="note is-danger mt-12">
            <Flag size={18} />
            <span>
              Removed by moderators{post.removed.reason ? `: ${post.removed.reason}` : ''}. {post.authorId === cm.me && !mod ? 'Only you and the moderators can see it.' : ''}
            </span>
          </div>
        )}
        {mod && post.reports.length > 0 && !post.removed && (
          <div className="note is-warn mt-12">
            <Flag size={18} />
            <span>
              {post.reports.length} report{post.reports.length > 1 ? 's' : ''}: {[...new Set(post.reports.map((r) => r.reason))].join(', ')}
            </span>
          </div>
        )}

        {post.deleted ? (
          <p className="post-full-body t-muted">This post was deleted by its author.</p>
        ) : hidden ? (
          <p className="post-full-body t-muted">This post was removed by the moderators of c/{community.slug}.</p>
        ) : (
          <>
            {post.kind === 'image' && post.image && (
              <div className="post-image is-full mt-12">
                <img src={post.image} alt="" />
              </div>
            )}
            {post.kind === 'link' && post.link && (
              <a className="post-link mt-12" href={post.link} target="_blank" rel="noopener noreferrer nofollow">
                <Link2 size={16} strokeWidth={2.4} />
                <span className="ellipsis">{domainOf(post.link)}</span>
              </a>
            )}
            {post.body && <p className="post-full-body">{post.body}</p>}
          </>
        )}

        <div className="post-foot mt-16">
          <VotePill item={post} kind="post" />
          <span className="post-foot-btn">
            <MessageSquare size={17} strokeWidth={2.2} />
            {formatCount(cm.commentCount(post.id))} comments
          </span>
          <button
            type="button"
            className="post-foot-btn"
            onClick={async () => {
              const res = await shareOrCopy({ title: post.title, text: post.title, url: window.location.href });
              if (res === 'copied') toast.show({ title: 'Link copied', icon: 'link' });
            }}
          >
            <Share2 size={17} strokeWidth={2.2} /> Share
          </button>
        </div>
        <VoteTally item={post} className="mt-8" />
      </motion.article>

      <section className="mt-20">
        {block ? (
          <div className="note">
            <Lock size={18} />
            <span>{block}</span>
          </div>
        ) : (
          <CommentComposer placeholder="Join the conversation" onSubmit={(text) => cm.run(cm.addComment(post.id, null, text), 'Comment posted')} />
        )}
      </section>

      <div className="row between mt-20">
        <h3 className="t-h4">Comments</h3>
        <Segmented
          size="sm"
          className={cx('seg-compact')}
          options={[
            { value: 'best', label: 'Best' },
            { value: 'new', label: 'New' },
            { value: 'old', label: 'Old' },
          ]}
          value={sort}
          onChange={setSort}
        />
      </div>

      <div className="comment-list mt-12">
        {top.map((c) => (
          <CommentNode key={c.id} comment={c} childrenOf={childrenOf} post={post} community={community} sortList={sortList} />
        ))}
        {!top.length && <EmptyState icon={MessageSquare} title="No comments yet" body={block ? 'Comments are closed.' : 'Start the conversation.'} />}
      </div>
    </Screen>
  );
}
