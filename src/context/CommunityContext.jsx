import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PEOPLE } from '../data/catalog';
import { load, save } from '../lib/storage';
import { listAccounts } from '../lib/accounts';
import { uid } from '../lib/utils';
import {
  BODY_MAX,
  CATEGORIES,
  COLORS,
  COMMENT_MAX,
  COMMUNITY_KEY,
  createCommunitySeed,
  DESC_MAX,
  DESC_MIN,
  FLAIR_MAX,
  GUIDELINES_MAX,
  linkProblem,
  LOCATION_MAX,
  MAX_FLAIRS,
  MAX_PINS,
  MAX_RULES,
  NAME_MAX,
  NAME_MIN,
  normalizeCommunityState,
  POST_KINDS,
  slugProblem,
  TITLE_MAX,
  TITLE_MIN,
  WELCOME_MAX,
  withCommunityDefaults,
} from '../lib/community';
import { useStore } from './StoreContext';
import { useToast } from './ToastContext';

const CommunityContext = createContext(null);
const fail = (error) => ({ ok: false, error });

function initialData() {
  return normalizeCommunityState(load(COMMUNITY_KEY, null)) || createCommunitySeed();
}

const bannedIn = (c, userId) => c.banned.some((b) => b.userId === userId);

/**
 * Community store. Every action checks permissions itself (never trust the button that called it)
 * and returns { ok: true, ... } or { ok: false, error } so screens can show a clear message.
 *
 * Roles
 *  - Site owner: the first account created on this device. Manages admins.
 *  - Site admins: the owner plus anyone the owner promotes. Can moderate every community,
 *    feature / lock / delete communities and ban people from the whole site.
 *  - Community owner: whoever created the community. Adds or removes moderators, deletes it.
 *  - Moderators: remove / approve / pin / lock posts and comments, handle reports, ban members.
 */
export function CommunityProvider({ children }) {
  const { state } = useStore();
  const toast = useToast();
  const [data, setData] = useState(initialData);
  const dataRef = useRef(data);
  const warnedRef = useRef(false);

  const me = state.session.accountId || null;
  const loggedIn = !!(state.session.loggedIn && me);

  /* ---------- persistence + sync between browser tabs ---------- */
  useEffect(() => {
    if (!save(COMMUNITY_KEY, data) && !warnedRef.current) {
      warnedRef.current = true;
      toast.show({ title: 'Storage is full', body: 'Your latest changes may not be saved. Try removing large images.', icon: 'alert', tone: 'danger' });
    }
  }, [data, toast]);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== COMMUNITY_KEY || !e.newValue) return;
      try {
        const next = normalizeCommunityState(JSON.parse(e.newValue));
        if (next) {
          dataRef.current = next;
          setData(next);
        }
      } catch {
        /* ignore a bad write from another tab */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  /* ---------- accounts and roles ---------- */
  const [accountsTick, setAccountsTick] = useState(0);
  const accounts = useMemo(
    () => listAccounts(),
    // re-read when the logged-in account changes or an admin asks for a refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me, accountsTick],
  );
  const refreshAccounts = useCallback(() => setAccountsTick((n) => n + 1), []);
  const ownerId = accounts[0]?.id || null;
  const isOwner = loggedIn && me === ownerId;
  const isAdmin = loggedIn && (isOwner || data.admins.includes(me));
  const siteBan = loggedIn ? data.siteBans.find((b) => b.userId === me) || null : null;

  /* ---------- keep my public profile (name + photo) up to date for other accounts ---------- */
  const myName = state.user.name?.trim() || 'Member';
  const myPhoto = state.user.photo || null;
  useEffect(() => {
    if (!loggedIn) return;
    const cur = dataRef.current.users[me];
    if (cur && cur.name === myName && cur.avatar === myPhoto) return;
    const next = { ...dataRef.current, users: { ...dataRef.current.users, [me]: { id: me, name: myName, avatar: myPhoto, joinedAt: cur?.joinedAt || Date.now() } } };
    dataRef.current = next;
    setData(next);
  }, [loggedIn, me, myName, myPhoto]);

  /* ---------- helpers ---------- */
  const mutate = useCallback((fn) => {
    const draft = structuredClone(dataRef.current);
    const res = fn(draft);
    if (res && res.ok === false) return res;
    dataRef.current = draft;
    setData(draft);
    return res || { ok: true };
  }, []);

  const logTo = (d, action, target, detail = '') => {
    d.log.unshift({ id: uid('log'), at: Date.now(), actor: me, action, target, detail });
    if (d.log.length > 500) d.log.length = 500;
  };

  const isAdminId = useCallback((id) => !!id && (id === ownerId || data.admins.includes(id)), [ownerId, data.admins]);

  const person = useCallback(
    (id) => {
      if (id && id === me) return { id, name: myName, avatar: myPhoto, isMe: true };
      if (PEOPLE[id]) return { id, name: PEOPLE[id].name, avatar: PEOPLE[id].avatar, demo: true };
      const u = data.users[id];
      if (u) return { id, name: u.name, avatar: u.avatar };
      const acc = accounts.find((a) => a.id === id);
      return { id, name: acc?.name || 'Deleted user', avatar: null };
    },
    [me, myName, myPhoto, data.users, accounts],
  );

  const isMod = useCallback((c) => !!c && loggedIn && (isAdmin || c.mods.includes(me)), [loggedIn, isAdmin, me]);
  const isBanned = useCallback((c, id = me) => !!c && bannedIn(c, id), [me]);
  const isMember = useCallback((c, id = me) => !!c && !!id && c.members.includes(id), [me]);
  const hasRequested = useCallback((c, id = me) => !!c && !!id && c.requests.some((r) => r.userId === id), [me]);

  /** Private communities show their posts only to members, moderators and admins. */
  const canView = useCallback((c) => !!c && (c.type !== 'private' || isMod(c) || c.members.includes(me)), [isMod, me]);

  /** Whether the current viewer may see a post in feeds and lists. */
  const canSeePost = useCallback(
    (p) => {
      const c = p && data.communities[p.communityId];
      if (!c || p.deleted || !canView(c)) return false;
      if (p.removed || p.pending) return isMod(c) || p.authorId === me;
      return true;
    },
    [data.communities, canView, isMod, me],
  );

  /** '' when allowed, otherwise the reason. */
  const postBlock = useCallback(
    (c) => {
      if (!c) return 'This community no longer exists.';
      if (!loggedIn) return 'Log in to post.';
      if (siteBan) return 'Your account is suspended from posting.';
      if (bannedIn(c, me)) return `You’re banned from c/${c.slug}.`;
      if (c.locked && !isAdmin) return 'This community is locked by the admins.';
      if (isMod(c)) return '';
      if (c.type === 'private' && !c.members.includes(me)) return `Join c/${c.slug} to post. It’s a private community.`;
      if (c.type === 'restricted' && !c.approved.includes(me)) return 'Only moderators and approved members can post here.';
      return '';
    },
    [loggedIn, siteBan, me, isAdmin, isMod],
  );

  const commentBlock = useCallback(
    (post) => {
      const c = post && data.communities[post.communityId];
      if (!post || !c) return 'This post no longer exists.';
      if (!loggedIn) return 'Log in to comment.';
      if (siteBan) return 'Your account is suspended from commenting.';
      if (bannedIn(c, me)) return `You’re banned from c/${c.slug}.`;
      if (!canView(c)) return `Join c/${c.slug} to comment. It’s a private community.`;
      if (post.deleted) return 'This post was deleted.';
      if (post.removed && !isMod(c)) return 'This post was removed by the moderators.';
      if (post.pending && !isMod(c)) return 'Comments open once a moderator approves this post.';
      if ((post.locked || c.locked) && !isMod(c)) return 'Comments are locked.';
      return '';
    },
    [data.communities, loggedIn, siteBan, me, isMod, canView],
  );

  /* ---------- derived ---------- */
  const commentsByPost = useMemo(() => {
    const map = {};
    for (const c of Object.values(data.comments)) (map[c.postId] ||= []).push(c);
    return map;
  }, [data.comments]);

  const commentCount = useCallback((postId) => (commentsByPost[postId] || []).filter((c) => !c.deleted && !c.removed).length, [commentsByPost]);

  const communityBySlug = useCallback((slug) => Object.values(data.communities).find((c) => c.slug === slug) || null, [data.communities]);

  /* ======================================================================
     Actions
     ====================================================================== */
  const cleanRules = (rules) =>
    (Array.isArray(rules) ? rules : [])
      .map((r) => ({ title: String(r.title || '').trim().slice(0, 100), body: String(r.body || '').trim().slice(0, 500) }))
      .filter((r) => r.title)
      .slice(0, MAX_RULES);

  const validateCommunityForm = (f) => {
    const name = String(f.name || '').trim();
    if (name.length < NAME_MIN) return `Name needs at least ${NAME_MIN} characters.`;
    if (name.length > NAME_MAX) return `Name must be ${NAME_MAX} characters or fewer.`;
    if (String(f.description || '').trim().length < DESC_MIN) return `Add a short description (at least ${DESC_MIN} characters).`;
    if (String(f.description || '').length > DESC_MAX) return `Description must be ${DESC_MAX} characters or fewer.`;
    if (!CATEGORIES.includes(f.category)) return 'Pick a category.';
    if (String(f.location || '').length > LOCATION_MAX) return `Location must be ${LOCATION_MAX} characters or fewer.`;
    if (String(f.guidelines || '').length > GUIDELINES_MAX) return `Posting guidelines must be ${GUIDELINES_MAX} characters or fewer.`;
    if (String(f.welcome || '').length > WELCOME_MAX) return `The welcome message must be ${WELCOME_MAX} characters or fewer.`;
    const kinds = f.postTypes || {};
    if (!POST_KINDS.some((k) => kinds[k])) return 'Allow at least one kind of post (text, image or link).';
    const flairs = cleanFlairs(f.flairs);
    if (f.requireFlair && !flairs.length) return 'Add at least one post flair, or turn off “Require a flair”.';
    const names = flairs.map((x) => x.text.toLowerCase());
    if (new Set(names).size !== names.length) return 'Two flairs have the same name.';
    for (const img of [f.icon, f.banner]) if (img && !(typeof img === 'string' && img.startsWith('data:image/'))) return 'That image could not be used. Try another one.';
    return '';
  };

  const cleanFlairs = (list) =>
    (Array.isArray(list) ? list : [])
      .map((x) => ({ text: String(x?.text || '').trim().slice(0, FLAIR_MAX), color: COLORS.includes(x?.color) || /^#[0-9a-f]{6}$/i.test(x?.color || '') ? x.color : '#9aa0a6' }))
      .filter((x) => x.text)
      .slice(0, MAX_FLAIRS);

  /** Every editable setting, cleaned up. */
  const settingsFrom = (f, prev = {}) => ({
    name: f.name.trim(),
    description: f.description.trim(),
    category: f.category,
    location: String(f.location || '').trim(),
    emoji: f.emoji || prev.emoji || '💬',
    color: f.color || prev.color || '#eaff00',
    icon: f.icon || null,
    banner: f.banner || null,
    type: ['public', 'restricted', 'private'].includes(f.type) ? f.type : 'public',
    nsfw: !!f.nsfw,
    postTypes: { text: !!f.postTypes?.text, image: !!f.postTypes?.image, link: !!f.postTypes?.link },
    flairs: cleanFlairs(f.flairs),
    requireFlair: !!f.requireFlair,
    approvePosts: !!f.approvePosts,
    commentSort: ['best', 'new', 'old'].includes(f.commentSort) ? f.commentSort : 'best',
    guidelines: String(f.guidelines || '').trim(),
    welcome: String(f.welcome || '').trim(),
    rules: cleanRules(f.rules),
  });

  const createCommunity = useCallback(
    (f) => {
      if (!loggedIn) return fail('Log in to create a community.');
      if (siteBan) return fail('Your account is suspended.');
      const problem = validateCommunityForm(f) || slugProblem(f.slug, dataRef.current.communities);
      if (problem) return fail(problem);
      const id = uid('cm');
      return mutate((d) => {
        d.communities[id] = withCommunityDefaults({
          id,
          slug: f.slug,
          ...settingsFrom(f),
          createdBy: me,
          createdAt: Date.now(),
          mods: [me],
          members: [me],
          baseMembers: 0,
          banned: [],
          approved: [],
          requests: [],
          featured: false,
          locked: false,
        });
        logTo(d, 'Created community', `c/${f.slug}`);
        return { ok: true, community: d.communities[id] };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loggedIn, siteBan, me, mutate],
  );

  const updateCommunity = useCallback(
    (id, f) => {
      const c = dataRef.current.communities[id];
      if (!c) return fail('Community not found.');
      if (!isMod(c)) return fail('Only moderators can edit this community.');
      const problem = validateCommunityForm(f);
      if (problem) return fail(problem);
      return mutate((d) => {
        const next = settingsFrom(f, c);
        const changed = Object.keys(next).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(c[k]));
        Object.assign(d.communities[id], next);
        // Going public / restricted lets everyone who asked to join in.
        if (c.type === 'private' && next.type !== 'private') {
          const cc = d.communities[id];
          for (const r of cc.requests) if (!cc.members.includes(r.userId) && !bannedIn(cc, r.userId)) cc.members.push(r.userId);
          cc.requests = [];
        }
        // Turning off post approval publishes everything that was waiting.
        if (c.approvePosts && !next.approvePosts) {
          for (const p of Object.values(d.posts)) if (p.communityId === id && p.pending) p.pending = false;
        }
        const LABELS = { name: 'name', description: 'description', category: 'category', location: 'location', emoji: 'icon', icon: 'icon', color: 'color', banner: 'banner', type: 'privacy', nsfw: '18+ setting', postTypes: 'post types', flairs: 'flairs', requireFlair: 'flair rule', approvePosts: 'post approval', commentSort: 'comment sort', guidelines: 'guidelines', welcome: 'welcome message', rules: 'rules' };
        const what = [...new Set(changed.map((k) => LABELS[k]).filter(Boolean))];
        logTo(d, 'Edited community settings', `c/${c.slug}`, what.length ? `Changed ${what.join(', ')}` : 'No changes');
        return { ok: true, changed: what.length };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, mutate],
  );

  const deleteCommunity = useCallback(
    (id) => {
      const c = dataRef.current.communities[id];
      if (!c) return fail('Community not found.');
      if (!(isAdmin || c.createdBy === me)) return fail('Only the community owner or an admin can delete it.');
      return mutate((d) => {
        const postIds = new Set(Object.values(d.posts).filter((p) => p.communityId === id).map((p) => p.id));
        for (const pid of postIds) delete d.posts[pid];
        for (const cm of Object.values(d.comments)) if (postIds.has(cm.postId)) delete d.comments[cm.id];
        delete d.communities[id];
        logTo(d, 'Deleted community', `c/${c.slug}`, `${postIds.size} posts removed`);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, me, mutate],
  );

  const toggleJoin = useCallback(
    (id) => {
      if (!loggedIn) return fail('Log in to join communities.');
      const c = dataRef.current.communities[id];
      if (!c) return fail('Community not found.');
      const joined = c.members.includes(me);
      if (!joined && bannedIn(c, me)) return fail(`You’re banned from c/${c.slug}.`);
      // Private: ask to join (or cancel the request). Moderators and admins get straight in.
      if (!joined && c.type === 'private' && !isMod(c)) {
        const asked = c.requests.some((r) => r.userId === me);
        return mutate((d) => {
          const cc = d.communities[id];
          cc.requests = asked ? cc.requests.filter((r) => r.userId !== me) : [...cc.requests, { userId: me, at: Date.now() }];
          return { ok: true, joined: false, requested: !asked, cancelled: asked };
        });
      }
      return mutate((d) => {
        const cc = d.communities[id];
        cc.members = joined ? cc.members.filter((x) => x !== me) : [...cc.members, me];
        cc.requests = cc.requests.filter((r) => r.userId !== me);
        return { ok: true, joined: !joined, welcome: joined ? '' : c.welcome };
      });
    },
    [loggedIn, me, isMod, mutate],
  );

  const respondJoinRequest = useCallback(
    (cId, userId, approve) => {
      const c = dataRef.current.communities[cId];
      if (!c) return fail('Community not found.');
      if (!isMod(c)) return fail('Only moderators can answer join requests.');
      if (!c.requests.some((r) => r.userId === userId)) return fail('That request was already handled or cancelled.');
      return mutate((d) => {
        const cc = d.communities[cId];
        cc.requests = cc.requests.filter((r) => r.userId !== userId);
        if (approve && !cc.members.includes(userId)) cc.members.push(userId);
        logTo(d, approve ? 'Approved join request' : 'Declined join request', `c/${c.slug}`, person(userId).name);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, person, mutate],
  );

  /** Restricted communities: let a member post (or take that away). */
  const setApprovedPoster = useCallback(
    (cId, userId, approve) => {
      const c = dataRef.current.communities[cId];
      if (!c) return fail('Community not found.');
      if (!isMod(c)) return fail('Only moderators can approve posters.');
      if (approve && bannedIn(c, userId)) return fail('Unban this person first.');
      if (approve === c.approved.includes(userId)) return fail(approve ? 'Already approved.' : 'They weren’t approved.');
      return mutate((d) => {
        const cc = d.communities[cId];
        cc.approved = approve ? [...cc.approved, userId] : cc.approved.filter((x) => x !== userId);
        if (approve && !cc.members.includes(userId) && !PEOPLE[userId]) cc.members.push(userId);
        logTo(d, approve ? 'Approved poster' : 'Removed poster approval', `c/${c.slug}`, person(userId).name);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, person, mutate],
  );

  const setCommunityFlag = useCallback(
    (id, flag, value) => {
      if (!isAdmin) return fail('Only admins can do this.');
      if (!['featured', 'locked'].includes(flag)) return fail('Unknown setting.');
      const c = dataRef.current.communities[id];
      if (!c) return fail('Community not found.');
      return mutate((d) => {
        d.communities[id][flag] = !!value;
        const label = flag === 'featured' ? (value ? 'Featured community' : 'Unfeatured community') : value ? 'Locked community' : 'Unlocked community';
        logTo(d, label, `c/${c.slug}`);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, me, mutate],
  );

  /* ---------- members, bans, moderators ---------- */
  const banFromCommunity = useCallback(
    (cId, userId, reason = '') => {
      const c = dataRef.current.communities[cId];
      if (!c) return fail('Community not found.');
      if (!isMod(c)) return fail('Only moderators can ban members.');
      if (userId === me) return fail('You can’t ban yourself.');
      if (userId === c.createdBy) return fail('The community owner can’t be banned.');
      if (isAdminId(userId)) return fail('Site admins can’t be banned.');
      if (c.mods.includes(userId) && !(isAdmin || c.createdBy === me)) return fail('Only the owner can ban another moderator.');
      if (bannedIn(c, userId)) return fail('Already banned.');
      return mutate((d) => {
        const cc = d.communities[cId];
        cc.mods = cc.mods.filter((x) => x !== userId);
        cc.members = cc.members.filter((x) => x !== userId);
        cc.approved = cc.approved.filter((x) => x !== userId);
        cc.requests = cc.requests.filter((r) => r.userId !== userId);
        cc.banned.push({ userId, by: me, at: Date.now(), reason: String(reason).slice(0, 200) });
        logTo(d, 'Banned member', `c/${c.slug}`, `${person(userId).name}${reason ? ` — ${reason}` : ''}`);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, isAdmin, isAdminId, person, mutate],
  );

  const unbanFromCommunity = useCallback(
    (cId, userId) => {
      const c = dataRef.current.communities[cId];
      if (!c) return fail('Community not found.');
      if (!isMod(c)) return fail('Only moderators can unban members.');
      return mutate((d) => {
        d.communities[cId].banned = d.communities[cId].banned.filter((b) => b.userId !== userId);
        logTo(d, 'Unbanned member', `c/${c.slug}`, person(userId).name);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, person, mutate],
  );

  const setModerator = useCallback(
    (cId, userId, makeMod) => {
      const c = dataRef.current.communities[cId];
      if (!c) return fail('Community not found.');
      if (!(isAdmin || c.createdBy === me)) return fail('Only the community owner or an admin can change moderators.');
      if (!makeMod && userId === c.createdBy) return fail('The community owner is always a moderator.');
      if (makeMod && bannedIn(c, userId)) return fail('Unban this person first.');
      if (makeMod && c.mods.includes(userId)) return fail('Already a moderator.');
      return mutate((d) => {
        const cc = d.communities[cId];
        cc.mods = makeMod ? [...cc.mods, userId] : cc.mods.filter((x) => x !== userId);
        if (makeMod && !cc.members.includes(userId) && !PEOPLE[userId]) cc.members.push(userId);
        logTo(d, makeMod ? 'Added moderator' : 'Removed moderator', `c/${c.slug}`, person(userId).name);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, me, person, mutate],
  );

  /* ---------- posts ---------- */
  const createPost = useCallback(
    (f) => {
      const c = dataRef.current.communities[f.communityId];
      const block = postBlock(c);
      if (block) return fail(block);
      const title = String(f.title || '').trim();
      const body = String(f.body || '').trim();
      const kind = ['text', 'link', 'image'].includes(f.kind) ? f.kind : 'text';
      if (title.length < TITLE_MIN) return fail(`Title needs at least ${TITLE_MIN} characters.`);
      if (title.length > TITLE_MAX) return fail(`Title must be ${TITLE_MAX} characters or fewer.`);
      if (body.length > BODY_MAX) return fail(`Post text must be ${BODY_MAX.toLocaleString()} characters or fewer.`);
      if (kind === 'link') {
        if (!f.link) return fail('Add the link you want to share.');
        const lp = linkProblem(f.link.trim());
        if (lp) return fail(lp);
      }
      if (kind === 'image' && !f.image) return fail('Add an image or switch to a text post.');
      if (!c.postTypes[kind]) return fail(`c/${c.slug} doesn’t allow ${kind} posts.`);
      const flair = String(f.flair || '').trim().slice(0, 30);
      if (c.flairs.length && flair && !c.flairs.some((x) => x.text === flair)) return fail('Pick one of this community’s flairs.');
      if (c.requireFlair && c.flairs.length && !flair) return fail(`c/${c.slug} requires a flair. Pick one.`);
      const pending = c.approvePosts && !isMod(c);
      const id = uid('ps');
      return mutate((d) => {
        d.posts[id] = {
          id,
          communityId: c.id,
          authorId: me,
          title,
          body,
          kind,
          link: kind === 'link' ? f.link.trim() : '',
          image: kind === 'image' ? f.image : null,
          flair,
          createdAt: Date.now(),
          editedAt: null,
          votes: { [me]: 1 },
          pinned: false,
          pending,
          locked: false,
          removed: null,
          deleted: false,
          reports: [],
        };
        const cc = d.communities[c.id];
        if (!cc.members.includes(me)) cc.members.push(me);
        return { ok: true, post: d.posts[id], pending };
      });
    },
    [postBlock, isMod, me, mutate],
  );

  const editPost = useCallback(
    (id, body) => {
      const p = dataRef.current.posts[id];
      if (!p) return fail('Post not found.');
      if (p.authorId !== me) return fail('You can only edit your own posts.');
      if (p.deleted || p.removed) return fail('This post can’t be edited.');
      const text = String(body || '').trim();
      if (text.length > BODY_MAX) return fail(`Post text must be ${BODY_MAX.toLocaleString()} characters or fewer.`);
      return mutate((d) => {
        d.posts[id].body = text;
        d.posts[id].editedAt = Date.now();
      });
    },
    [me, mutate],
  );

  const deleteOwnPost = useCallback(
    (id) => {
      const p = dataRef.current.posts[id];
      if (!p) return fail('Post not found.');
      if (p.authorId !== me) return fail('You can only delete your own posts.');
      return mutate((d) => {
        Object.assign(d.posts[id], { deleted: true, body: '', image: null, link: '', pinned: false, reports: [] });
      });
    },
    [me, mutate],
  );

  const modPost = useCallback(
    (id, action, reason = '') => {
      const p = dataRef.current.posts[id];
      if (!p) return fail('Post not found.');
      const c = dataRef.current.communities[p.communityId];
      if (!isMod(c)) return fail('Only moderators can do this.');
      if (action === 'pin' && !p.pinned) {
        if (p.removed || p.deleted) return fail('Removed or deleted posts can’t be pinned.');
        if (p.pending) return fail('Approve this post before pinning it.');
        const pins = Object.values(dataRef.current.posts).filter((x) => x.communityId === c.id && x.pinned).length;
        if (pins >= MAX_PINS) return fail(`Only ${MAX_PINS} posts can be pinned. Unpin one first.`);
      }
      return mutate((d) => {
        const pp = d.posts[id];
        const short = `“${p.title.slice(0, 60)}”`;
        if (action === 'pin') {
          pp.pinned = !pp.pinned;
          logTo(d, pp.pinned ? 'Pinned post' : 'Unpinned post', `c/${c.slug}`, short);
        } else if (action === 'lock') {
          pp.locked = !pp.locked;
          logTo(d, pp.locked ? 'Locked comments' : 'Unlocked comments', `c/${c.slug}`, short);
        } else if (action === 'remove') {
          pp.removed = { by: me, at: Date.now(), reason: String(reason).slice(0, 200) };
          pp.pinned = false;
          pp.pending = false;
          pp.reports = [];
          logTo(d, 'Removed post', `c/${c.slug}`, `${short}${reason ? ` — ${reason}` : ''}`);
        } else if (action === 'approve') {
          pp.removed = null;
          pp.pending = false;
          pp.reports = [];
          logTo(d, 'Approved post', `c/${c.slug}`, short);
        } else if (action === 'dismiss') {
          pp.reports = [];
          logTo(d, 'Dismissed reports', `c/${c.slug}`, short);
        } else if (action === 'purge') {
          for (const cm of Object.values(d.comments)) if (cm.postId === id) delete d.comments[cm.id];
          delete d.posts[id];
          logTo(d, 'Deleted post permanently', `c/${c.slug}`, short);
        } else {
          return fail('Unknown action.');
        }
        return { ok: true };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, mutate],
  );

  const vote = useCallback(
    (kind, id, dir) => {
      if (!loggedIn) return fail('Log in to vote.');
      const item = kind === 'post' ? dataRef.current.posts[id] : dataRef.current.comments[id];
      if (!item) return fail('This was deleted.');
      const post = kind === 'post' ? item : dataRef.current.posts[item.postId];
      const c = post && dataRef.current.communities[post.communityId];
      if (!c) return fail('This was deleted.');
      if (siteBan) return fail('Your account is suspended.');
      if (bannedIn(c, me)) return fail(`You’re banned from c/${c.slug}.`);
      if (!canView(c)) return fail(`Join c/${c.slug} to vote. It’s a private community.`);
      if (item.deleted || item.removed) return fail('You can’t vote on removed content.');
      if (post.pending) return fail('Voting opens once a moderator approves this post.');
      return mutate((d) => {
        const target = kind === 'post' ? d.posts[id] : d.comments[id];
        if (target.votes[me] === dir) delete target.votes[me];
        else target.votes[me] = dir;
      });
    },
    [loggedIn, siteBan, me, canView, mutate],
  );

  const report = useCallback(
    (kind, id, reason) => {
      if (!loggedIn) return fail('Log in to report.');
      const item = kind === 'post' ? dataRef.current.posts[id] : dataRef.current.comments[id];
      if (!item) return fail('This was already deleted.');
      if (item.authorId === me) return fail('You can’t report your own content.');
      if (item.reports.some((r) => r.by === me)) return fail('You already reported this. The moderators will review it.');
      if (!reason) return fail('Pick a reason.');
      return mutate((d) => {
        const target = kind === 'post' ? d.posts[id] : d.comments[id];
        target.reports.push({ by: me, reason: String(reason).slice(0, 200), at: Date.now() });
      });
    },
    [loggedIn, me, mutate],
  );

  /* ---------- comments ---------- */
  const addComment = useCallback(
    (postId, parentId, body) => {
      const p = dataRef.current.posts[postId];
      const block = commentBlock(p);
      if (block) return fail(block);
      const text = String(body || '').trim();
      if (!text) return fail('Write something first.');
      if (text.length > COMMENT_MAX) return fail(`Comments must be ${COMMENT_MAX.toLocaleString()} characters or fewer.`);
      if (parentId) {
        const parent = dataRef.current.comments[parentId];
        if (!parent || parent.postId !== postId) return fail('The comment you replied to was deleted.');
      }
      const id = uid('cs');
      return mutate((d) => {
        d.comments[id] = {
          id,
          postId,
          parentId: parentId || null,
          authorId: me,
          body: text,
          createdAt: Date.now(),
          editedAt: null,
          votes: { [me]: 1 },
          removed: null,
          deleted: false,
          reports: [],
        };
        return { ok: true, comment: d.comments[id] };
      });
    },
    [commentBlock, me, mutate],
  );

  const editComment = useCallback(
    (id, body) => {
      const cm = dataRef.current.comments[id];
      if (!cm) return fail('Comment not found.');
      if (cm.authorId !== me) return fail('You can only edit your own comments.');
      if (cm.deleted || cm.removed) return fail('This comment can’t be edited.');
      const text = String(body || '').trim();
      if (!text) return fail('A comment can’t be empty. Delete it instead.');
      if (text.length > COMMENT_MAX) return fail(`Comments must be ${COMMENT_MAX.toLocaleString()} characters or fewer.`);
      return mutate((d) => {
        d.comments[id].body = text;
        d.comments[id].editedAt = Date.now();
      });
    },
    [me, mutate],
  );

  const deleteOwnComment = useCallback(
    (id) => {
      const cm = dataRef.current.comments[id];
      if (!cm) return fail('Comment not found.');
      if (cm.authorId !== me) return fail('You can only delete your own comments.');
      return mutate((d) => {
        Object.assign(d.comments[id], { deleted: true, body: '', reports: [] });
      });
    },
    [me, mutate],
  );

  const modComment = useCallback(
    (id, action, reason = '') => {
      const cm = dataRef.current.comments[id];
      if (!cm) return fail('Comment not found.');
      const p = dataRef.current.posts[cm.postId];
      const c = p && dataRef.current.communities[p.communityId];
      if (!isMod(c)) return fail('Only moderators can do this.');
      return mutate((d) => {
        const target = d.comments[id];
        const short = `“${cm.body.slice(0, 60)}”`;
        if (action === 'remove') {
          target.removed = { by: me, at: Date.now(), reason: String(reason).slice(0, 200) };
          target.reports = [];
          logTo(d, 'Removed comment', `c/${c.slug}`, short);
        } else if (action === 'approve') {
          target.removed = null;
          target.reports = [];
          logTo(d, 'Approved comment', `c/${c.slug}`, short);
        } else if (action === 'dismiss') {
          target.reports = [];
          logTo(d, 'Dismissed reports', `c/${c.slug}`, short);
        } else if (action === 'purge') {
          // delete the comment and every reply under it
          const doomed = new Set([id]);
          let grew = true;
          while (grew) {
            grew = false;
            for (const x of Object.values(d.comments)) {
              if (x.parentId && doomed.has(x.parentId) && !doomed.has(x.id)) {
                doomed.add(x.id);
                grew = true;
              }
            }
          }
          for (const x of doomed) delete d.comments[x];
          logTo(d, 'Deleted comment permanently', `c/${c.slug}`, `${short}${doomed.size > 1 ? ` (+${doomed.size - 1} replies)` : ''}`);
        } else {
          return fail('Unknown action.');
        }
        return { ok: true };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isMod, me, mutate],
  );

  /* ---------- site admin ---------- */
  const setAdmin = useCallback(
    (userId, makeAdmin) => {
      if (!isOwner) return fail('Only the site owner can change admins.');
      if (userId === ownerId) return fail('The site owner is always an admin.');
      if (!accounts.some((a) => a.id === userId)) return fail('Only real accounts can be admins.');
      if (makeAdmin && dataRef.current.siteBans.some((b) => b.userId === userId)) return fail('Lift the suspension first.');
      return mutate((d) => {
        d.admins = makeAdmin ? [...new Set([...d.admins, userId])] : d.admins.filter((x) => x !== userId);
        logTo(d, makeAdmin ? 'Made admin' : 'Removed admin', 'Site', person(userId).name);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOwner, ownerId, accounts, me, person, mutate],
  );

  const setSiteBan = useCallback(
    (userId, ban, reason = '') => {
      if (!isAdmin) return fail('Only admins can suspend accounts.');
      if (userId === me) return fail('You can’t suspend yourself.');
      if (isAdminId(userId)) return fail('Admins can’t be suspended. Remove their admin role first.');
      const already = dataRef.current.siteBans.some((b) => b.userId === userId);
      if (ban && already) return fail('Already suspended.');
      return mutate((d) => {
        d.siteBans = ban
          ? [...d.siteBans, { userId, by: me, at: Date.now(), reason: String(reason).slice(0, 200) }]
          : d.siteBans.filter((b) => b.userId !== userId);
        logTo(d, ban ? 'Suspended account' : 'Lifted suspension', 'Site', `${person(userId).name}${reason ? ` — ${reason}` : ''}`);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, me, isAdminId, person, mutate],
  );

  const removeAllByUser = useCallback(
    (userId) => {
      if (!isAdmin) return fail('Only admins can do this.');
      if (isAdminId(userId)) return fail('Admins’ content can’t be bulk-removed.');
      let n = 0;
      return mutate((d) => {
        const removed = { by: me, at: Date.now(), reason: 'Removed by admin' };
        for (const p of Object.values(d.posts)) {
          if (p.authorId !== userId || p.removed || p.deleted) continue;
          p.removed = { ...removed };
          p.pinned = false;
          n += 1;
        }
        for (const c of Object.values(d.comments)) {
          if (c.authorId !== userId || c.removed || c.deleted) continue;
          c.removed = { ...removed };
          n += 1;
        }
        logTo(d, 'Removed all content', 'Site', `${person(userId).name} (${n} items)`);
        return { ok: true, count: n };
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, isAdminId, me, person, mutate],
  );

  const resetCommunityDemo = useCallback(() => {
    if (!isOwner) return fail('Only the site owner can reset community data.');
    return mutate((d) => {
      const seed = createCommunitySeed();
      d.communities = seed.communities;
      d.posts = seed.posts;
      d.comments = seed.comments;
      logTo(d, 'Reset community demo data', 'Site');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, me, mutate]);

  /** Run an action and show its error (or an optional success message) as a toast. */
  const run = useCallback(
    (res, success) => {
      if (!res || res.ok === false) {
        toast.show({ title: res?.error || 'Something went wrong', icon: 'alert', tone: 'danger' });
        return false;
      }
      if (success) toast.show(typeof success === 'string' ? { title: success, icon: 'check' } : success);
      return true;
    },
    [toast],
  );

  const value = useMemo(
    () => ({
      data,
      me,
      loggedIn,
      ownerId,
      isOwner,
      isAdmin,
      siteBan,
      accounts,
      refreshAccounts,
      person,
      isAdminId,
      isMod,
      isBanned,
      isMember,
      hasRequested,
      canView,
      canSeePost,
      postBlock,
      commentBlock,
      commentsByPost,
      commentCount,
      communityBySlug,
      run,
      createCommunity,
      updateCommunity,
      deleteCommunity,
      toggleJoin,
      respondJoinRequest,
      setApprovedPoster,
      setCommunityFlag,
      banFromCommunity,
      unbanFromCommunity,
      setModerator,
      createPost,
      editPost,
      deleteOwnPost,
      modPost,
      vote,
      report,
      addComment,
      editComment,
      deleteOwnComment,
      modComment,
      setAdmin,
      setSiteBan,
      removeAllByUser,
      resetCommunityDemo,
    }),
    [
      data, me, loggedIn, ownerId, isOwner, isAdmin, siteBan, accounts, refreshAccounts, person, isAdminId, isMod, isBanned, isMember, hasRequested, canView, canSeePost, postBlock,
      commentBlock, commentsByPost, commentCount, communityBySlug, run, createCommunity, updateCommunity, deleteCommunity, toggleJoin,
      respondJoinRequest, setApprovedPoster, setCommunityFlag, banFromCommunity, unbanFromCommunity, setModerator, createPost, editPost, deleteOwnPost, modPost, vote, report,
      addComment, editComment, deleteOwnComment, modComment, setAdmin, setSiteBan, removeAllByUser, resetCommunityDemo,
    ],
  );

  return <CommunityContext.Provider value={value}>{children}</CommunityContext.Provider>;
}

export function useCommunity() {
  const ctx = useContext(CommunityContext);
  if (!ctx) throw new Error('useCommunity must be used inside <CommunityProvider>');
  return ctx;
}
