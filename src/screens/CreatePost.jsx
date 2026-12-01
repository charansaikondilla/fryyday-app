import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { ChevronDown, Clock3, ImagePlus, Info, Link2, Search, X } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { BODY_MAX, DEFAULT_FLAIRS, memberCount, membersLabel, POST_KINDS, resizePostImage, TITLE_MAX } from '../lib/community';
import { useNav } from '../lib/nav';
import { fadeUp, stagger } from '../lib/motion';
import { cx } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Chip, Segmented, Sheet } from '../components/ui';
import { CommunityIcon, EmptyState } from '../components/CommunityUI';

const KIND_LABEL = { text: 'Text', image: 'Image', link: 'Link' };

/** Create a post. Every post belongs to exactly one community. (/submit and /c/:slug/submit) */
export default function CreatePost() {
  const { slug } = useParams();
  const cm = useCommunity();
  const nav = useNav();
  const preset = slug ? cm.communityBySlug(slug) : null;

  const [communityId, setCommunityId] = useState(preset?.id || '');
  const [kind, setKind] = useState('text');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [image, setImage] = useState(null);
  const [flair, setFlair] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [q, setQ] = useState('');
  const fileRef = useRef(null);

  const community = cm.data.communities[communityId] || null;
  // Only the post types this community allows; fall back to the first allowed one.
  const kinds = community ? POST_KINDS.filter((k) => community.postTypes[k]) : POST_KINDS;
  const activeKind = kinds.includes(kind) ? kind : kinds[0];
  const ownFlairs = community?.flairs?.length ? community.flairs : null;
  const flairList = ownFlairs || DEFAULT_FLAIRS.map((text) => ({ text, color: null }));
  const activeFlair = flairList.some((f) => f.text === flair) ? flair : '';
  const flairRequired = !!(community?.requireFlair && ownFlairs);

  // Communities you can post in — the ones you joined come first.
  const options = useMemo(() => {
    const query = q.trim().toLowerCase();
    return Object.values(cm.data.communities)
      .filter((c) => !cm.postBlock(c))
      .filter((c) => !query || `${c.name} ${c.slug}`.toLowerCase().includes(query))
      .sort((a, b) => Number(b.members.includes(cm.me)) - Number(a.members.includes(cm.me)) || memberCount(b) - memberCount(a));
  }, [cm, q]);

  if (cm.siteBan) {
    return (
      <Screen header={<TopBar back backTo="/community" title="Create post" />}>
        <EmptyState icon={Info} title="Your account is suspended" body={cm.siteBan.reason || 'An admin suspended posting for this account.'} />
      </Screen>
    );
  }

  const pickImage = async (file) => {
    setError('');
    try {
      setBusy(true);
      setImage(await resizePostImage(file));
    } catch (err) {
      setError(err.message || 'Could not use that image.');
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    setError('');
    if (!community) return setError('Choose a community for your post.');
    const res = cm.createPost({ communityId, kind: activeKind, title, body, link, image, flair: activeFlair });
    if (!res.ok) return setError(res.error);
    cm.run(
      res,
      res.pending
        ? { title: 'Sent for approval', body: `A moderator of c/${community.slug} will review your post soon.`, icon: 'check' }
        : { title: 'Posted!', body: `Your post is live in c/${community.slug}.`, icon: 'check' },
    );
    nav.replace(`/c/${community.slug}/post/${res.post.id}`);
    return null;
  };

  return (
    <Screen
      header={<TopBar back backTo={preset ? `/c/${preset.slug}` : '/community'} title="Create post" />}
      footer={
        <button type="button" className="btn btn-primary btn-block btn-lg" disabled={busy} onClick={submit}>
          {busy ? <span className="spinner" /> : 'Post'}
        </button>
      }
    >
      <motion.div variants={stagger(0.04)} initial="hidden" animate="show">
        <motion.button variants={fadeUp} type="button" className="select-btn cm-select" onClick={() => setPickerOpen(true)}>
          {community ? (
            <>
              <CommunityIcon community={community} size={30} />
              <span className="grow ellipsis">c/{community.slug}</span>
            </>
          ) : (
            <span className="grow t-muted">Choose a community</span>
          )}
          <ChevronDown size={19} />
        </motion.button>

        <motion.div variants={fadeUp} className="mt-16">
          <Segmented
            size="sm"
            options={kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
            value={activeKind}
            onChange={(v) => {
              setKind(v);
              setError('');
            }}
          />
        </motion.div>

        <motion.label variants={fadeUp} className="field-label mt-20" htmlFor="post-title">
          Title <small>{title.length}/{TITLE_MAX}</small>
        </motion.label>
        <motion.textarea
          variants={fadeUp}
          id="post-title"
          className="input textarea post-title-input"
          rows={2}
          maxLength={TITLE_MAX}
          placeholder="An interesting title"
          value={title}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
        />

        <motion.p variants={fadeUp} className="field-label mt-20">
          Flair <small>{flairRequired ? 'required' : 'optional'}</small>
        </motion.p>
        <motion.div variants={fadeUp} className="chip-wrap">
          {flairList.map((f) => (
            <Chip key={f.text} size="sm" active={activeFlair === f.text} onClick={() => setFlair(activeFlair === f.text ? '' : f.text)}>
              {f.color && <span className="flair-dot" style={{ background: f.color }} />} {f.text}
            </Chip>
          ))}
        </motion.div>

        {activeKind === 'image' && (
          <motion.div variants={fadeUp} className="mt-20">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) pickImage(f);
              }}
            />
            {image ? (
              <div className="post-image upload-preview">
                <img src={image} alt="Upload preview" />
                <button type="button" className="icon-btn glass upload-remove" aria-label="Remove image" onClick={() => setImage(null)}>
                  <X size={18} />
                </button>
              </div>
            ) : (
              <button type="button" className="upload-drop" onClick={() => fileRef.current?.click()} disabled={busy}>
                <ImagePlus size={28} strokeWidth={2} />
                <strong>{busy ? 'Preparing image…' : 'Add an image'}</strong>
                <span className="t-cap">JPG, PNG or WebP · resized for fast loading</span>
              </button>
            )}
          </motion.div>
        )}

        {activeKind === 'link' && (
          <>
            <motion.label variants={fadeUp} className="field-label mt-20" htmlFor="post-link">
              Link
            </motion.label>
            <motion.div variants={fadeUp} className="input-wrap">
              <Link2 size={19} />
              <input id="post-link" className="input" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value.trim())} />
            </motion.div>
          </>
        )}

        <motion.label variants={fadeUp} className="field-label mt-20" htmlFor="post-body">
          Text <small>optional · {body.length.toLocaleString()}/{BODY_MAX.toLocaleString()}</small>
        </motion.label>
        <motion.textarea
          variants={fadeUp}
          id="post-body"
          className="input textarea"
          rows={6}
          maxLength={BODY_MAX}
          placeholder="Share your thoughts, details or a question…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />

        {community?.guidelines && (
          <motion.div variants={fadeUp} className="note mt-20">
            <Info size={18} />
            <span>
              <strong>Posting guidelines · </strong>
              {community.guidelines}
            </span>
          </motion.div>
        )}
        {community?.approvePosts && !cm.isMod(community) && (
          <motion.div variants={fadeUp} className="note mt-12">
            <Clock3 size={18} />
            <span>A moderator reviews new posts in c/{community.slug} before they appear.</span>
          </motion.div>
        )}

        {community && community.rules.length > 0 && (
          <motion.div variants={fadeUp} className="card card-pad mt-20">
            <p className="t-cap">c/{community.slug} rules</p>
            <ol className="rules-list is-compact">
              {community.rules.map((r, i) => (
                <li key={i}>
                  <strong>{r.title}</strong>
                </li>
              ))}
            </ol>
          </motion.div>
        )}

        {error && (
          <p className="field-error mt-16" role="alert">
            {error}
          </p>
        )}
      </motion.div>

      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="Post to" subtitle="Every post belongs to one community.">
        <div className="input-wrap" style={{ marginBottom: 12 }}>
          <Search size={19} />
          <input className="input search" placeholder="Search communities" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="list">
          {options.map((c) => (
            <button
              key={c.id}
              type="button"
              className={cx('option-row', communityId === c.id && 'is-on')}
              onClick={() => {
                setCommunityId(c.id);
                setPickerOpen(false);
                setError('');
              }}
            >
              <CommunityIcon community={c} size={34} />
              <span className="grow" style={{ minWidth: 0 }}>
                <strong className="ellipsis" style={{ display: 'block' }}>
                  c/{c.slug}
                </strong>
                <span className="t-cap">
                  {membersLabel(c)}{c.members.includes(cm.me) ? ' · Joined' : ''}
                  {c.type !== 'public' ? ` · ${c.type === 'private' ? 'Private' : 'Restricted'}` : ''}
                  {c.approvePosts && !cm.isMod(c) ? ' · Posts reviewed' : ''}
                </span>
              </span>
            </button>
          ))}
          {!options.length && <p className="t-sub t-center mt-12">No communities you can post in match “{q}”.</p>}
          <button
            type="button"
            className="btn btn-outline btn-block mt-8"
            onClick={() => {
              setPickerOpen(false);
              nav.go('/communities/new');
            }}
          >
            Create a new community
          </button>
        </div>
      </Sheet>
    </Screen>
  );
}
