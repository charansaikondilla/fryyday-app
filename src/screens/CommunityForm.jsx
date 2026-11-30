import { useState } from 'react';
import { motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { Check, Globe, Lock, Plus, Trash2 } from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import { CATEGORIES, COLORS, EMOJIS, MAX_RULES, NAME_MAX, slugify, slugProblem, SLUG_MAX } from '../lib/community';
import { useNav } from '../lib/nav';
import { fadeUp, stagger } from '../lib/motion';
import { cx } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Chip } from '../components/ui';
import { CommunityIcon, ConfirmSheet, EmptyState } from '../components/CommunityUI';

/** Create a community (/communities/new) or edit one you moderate (/c/:slug/settings). */
export default function CommunityForm({ mode = 'create' }) {
  const { slug: routeSlug } = useParams();
  const cm = useCommunity();
  const nav = useNav();
  const existing = mode === 'edit' ? cm.communityBySlug(routeSlug) : null;

  const [name, setName] = useState(existing?.name || '');
  const [slug, setSlug] = useState(existing?.slug || '');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState(existing?.description || '');
  const [category, setCategory] = useState(existing?.category || '');
  const [emoji, setEmoji] = useState(existing?.emoji || '💬');
  const [color, setColor] = useState(existing?.color || COLORS[0]);
  const [type, setType] = useState(existing?.type || 'public');
  const [rules, setRules] = useState(existing?.rules?.length ? existing.rules : [{ title: 'Be kind and respectful', body: 'No harassment, hate or personal attacks.' }]);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (mode === 'edit' && !existing) {
    return (
      <Screen header={<TopBar back backTo="/community" title="Settings" />}>
        <EmptyState title="Community not found" body="It may have been deleted." />
      </Screen>
    );
  }
  if (mode === 'edit' && !cm.isMod(existing)) {
    return (
      <Screen header={<TopBar back backTo={`/c/${existing.slug}`} title="Settings" />}>
        <EmptyState icon={Lock} title="Moderators only" body="Only this community’s moderators and site admins can change its settings." />
      </Screen>
    );
  }

  const slugIssue = mode === 'create' && slug ? slugProblem(slug, cm.data.communities) : '';
  const canDelete = existing && (cm.isAdmin || existing.createdBy === cm.me);

  const submit = () => {
    setError('');
    const form = { name, slug, description, category, emoji, color, type, rules };
    if (mode === 'create') {
      const res = cm.createCommunity(form);
      if (!res.ok) return setError(res.error);
      cm.run(res, { title: `c/${res.community.slug} is live!`, body: 'You’re the owner and first moderator.', icon: 'check' });
      nav.replace(`/c/${res.community.slug}`);
    } else {
      const res = cm.updateCommunity(existing.id, form);
      if (!res.ok) return setError(res.error);
      cm.run(res, 'Community settings saved');
      nav.back(`/c/${existing.slug}`);
    }
    return null;
  };

  const updateRule = (i, patch) => setRules((list) => list.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const preview = { name: name || 'Your community', slug: slug || 'your_community', emoji, color };

  return (
    <Screen
      header={<TopBar back backTo={existing ? `/c/${existing.slug}` : '/community'} title={mode === 'create' ? 'New community' : 'Community settings'} />}
      footer={
        <button type="button" className="btn btn-primary btn-block btn-lg" onClick={submit}>
          {mode === 'create' ? 'Create community' : 'Save changes'}
        </button>
      }
    >
      <motion.div variants={stagger(0.04)} initial="hidden" animate="show">
        <motion.div variants={fadeUp} className="card cm-preview" style={{ '--cm-color': color }}>
          <div className="cm-preview-banner" />
          <div className="row gap-12" style={{ padding: '0 16px 16px' }}>
            <CommunityIcon community={preview} size={56} />
            <div style={{ minWidth: 0, paddingTop: 22 }}>
              <strong className="ellipsis" style={{ display: 'block' }}>
                {preview.name}
              </strong>
              <span className="t-cap">c/{preview.slug}</span>
            </div>
          </div>
        </motion.div>

        <motion.label variants={fadeUp} className="field-label mt-24" htmlFor="cm-name">
          Name <small>{name.length}/{NAME_MAX}</small>
        </motion.label>
        <motion.input
          variants={fadeUp}
          id="cm-name"
          className="input"
          maxLength={NAME_MAX}
          placeholder="e.g. Sunday Cyclists"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (mode === 'create' && !slugTouched) setSlug(slugify(e.target.value));
          }}
        />

        {mode === 'create' && (
          <>
            <motion.label variants={fadeUp} className="field-label mt-20" htmlFor="cm-slug">
              Address <small>can’t be changed later</small>
            </motion.label>
            <motion.div variants={fadeUp} className="slug-input">
              <span>c/</span>
              <input
                id="cm-slug"
                className="input"
                maxLength={SLUG_MAX}
                value={slug}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                }}
              />
              {slug && !slugIssue && <Check size={18} className="t-accent" aria-label="Available" />}
            </motion.div>
            {slugIssue && <p className="field-error">{slugIssue}</p>}
          </>
        )}

        <motion.label variants={fadeUp} className="field-label mt-20" htmlFor="cm-desc">
          Description <small>{description.length}/500</small>
        </motion.label>
        <motion.textarea
          variants={fadeUp}
          id="cm-desc"
          className="input textarea"
          maxLength={500}
          rows={3}
          placeholder="What is this community about? Who should join?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <motion.p variants={fadeUp} className="field-label mt-20">
          Category
        </motion.p>
        <motion.div variants={fadeUp} className="chip-wrap">
          {CATEGORIES.map((c) => (
            <Chip key={c} size="sm" active={category === c} layoutId="cf-cat" onClick={() => setCategory(c)}>
              {c}
            </Chip>
          ))}
        </motion.div>

        <motion.p variants={fadeUp} className="field-label mt-20">
          Icon
        </motion.p>
        <motion.div variants={fadeUp} className="emoji-grid">
          {EMOJIS.map((e) => (
            <button key={e} type="button" className={cx('emoji-opt', emoji === e && 'is-on')} onClick={() => setEmoji(e)} aria-pressed={emoji === e}>
              {e}
            </button>
          ))}
        </motion.div>

        <motion.p variants={fadeUp} className="field-label mt-20">
          Color
        </motion.p>
        <motion.div variants={fadeUp} className="color-row">
          {COLORS.map((c) => (
            <button key={c} type="button" className={cx('color-opt', color === c && 'is-on')} style={{ background: c }} onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={color === c}>
              {color === c && <Check size={16} strokeWidth={3} />}
            </button>
          ))}
        </motion.div>

        <motion.p variants={fadeUp} className="field-label mt-20">
          Who can post
        </motion.p>
        <motion.div variants={fadeUp} className="list">
          {[
            { value: 'public', Icon: Globe, title: 'Everyone', sub: 'Anyone can post and comment.' },
            { value: 'restricted', Icon: Lock, title: 'Moderators only', sub: 'Everyone can read and comment; only mods post.' },
          ].map((o) => (
            <button key={o.value} type="button" className={cx('option-row', type === o.value && 'is-on')} onClick={() => setType(o.value)}>
              <o.Icon size={20} />
              <span className="grow">
                <strong style={{ display: 'block' }}>{o.title}</strong>
                <span className="t-cap">{o.sub}</span>
              </span>
              {type === o.value && <Check size={18} strokeWidth={3} className="t-accent" />}
            </button>
          ))}
        </motion.div>

        <motion.div variants={fadeUp} className="row between mt-24">
          <p className="field-label" style={{ margin: 0 }}>
            Rules <small>{rules.length}/{MAX_RULES}</small>
          </p>
          {rules.length < MAX_RULES && (
            <button type="button" className="btn btn-soft btn-xs" onClick={() => setRules((r) => [...r, { title: '', body: '' }])}>
              <Plus size={15} strokeWidth={2.8} /> Add rule
            </button>
          )}
        </motion.div>
        <div className="list mt-12">
          {rules.map((r, i) => (
            <div key={i} className="card card-pad rule-edit">
              <div className="row gap-8">
                <span className="rule-n">{i + 1}</span>
                <input className="input" maxLength={100} placeholder="Rule title" value={r.title} onChange={(e) => updateRule(i, { title: e.target.value })} />
                <button type="button" className="icon-btn soft" aria-label="Delete rule" onClick={() => setRules((list) => list.filter((_, j) => j !== i))}>
                  <Trash2 size={17} />
                </button>
              </div>
              <textarea className="input textarea mt-8" rows={2} maxLength={500} placeholder="Explain the rule (optional)" value={r.body} onChange={(e) => updateRule(i, { body: e.target.value })} />
            </div>
          ))}
        </div>

        {error && (
          <p className="field-error mt-16" role="alert">
            {error}
          </p>
        )}

        {canDelete && (
          <div className="danger-zone mt-28">
            <h3 className="t-h4">Danger zone</h3>
            <p className="t-sub mt-4">Deleting removes the community, every post and every comment for everyone.</p>
            <button type="button" className="btn btn-danger btn-block mt-12" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={18} /> Delete c/{existing.slug}
            </button>
          </div>
        )}
      </motion.div>

      {existing && (
        <ConfirmSheet
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          title={`Delete c/${existing.slug}?`}
          body="This permanently deletes the community with all posts and comments. This can’t be undone."
          confirmLabel="Delete community"
          onConfirm={() => {
            const ok = cm.run(cm.deleteCommunity(existing.id), `c/${existing.slug} was deleted`);
            if (ok) nav.replace('/community');
            return ok;
          }}
        />
      )}
    </Screen>
  );
}
