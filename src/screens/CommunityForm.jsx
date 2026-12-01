import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  Clock3,
  EyeOff,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  Lock,
  MapPin,
  MessageSquareText,
  Palette,
  Plus,
  ScrollText,
  Shield,
  SlidersHorizontal,
  Tag,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { useCommunity } from '../context/CommunityContext';
import {
  CATEGORIES,
  COLORS,
  COMMUNITY_TYPES,
  cropImage,
  DEFAULT_FLAIRS,
  DESC_MAX,
  DESC_MIN,
  EMOJIS,
  FLAIR_COLORS,
  FLAIR_MAX,
  GUIDELINES_MAX,
  LOCATION_MAX,
  MAX_FLAIRS,
  MAX_RULES,
  NAME_MAX,
  NAME_MIN,
  RULE_TEMPLATES,
  slugify,
  slugProblem,
  SLUG_MAX,
  WELCOME_MAX,
} from '../lib/community';
import { useNav } from '../lib/nav';
import { fadeUp, stagger } from '../lib/motion';
import { cx } from '../lib/utils';
import { Screen, TopBar } from '../components/Screen';
import { Chip, Steps, Toggle } from '../components/ui';
import { CommunityIcon, ConfirmSheet, EmptyState } from '../components/CommunityUI';

/* --------------------------------------------------------------------------
   Form state
   -------------------------------------------------------------------------- */

const blank = () => ({
  name: '',
  slug: '',
  description: '',
  category: '',
  location: '',
  emoji: '💬',
  color: COLORS[0],
  icon: null,
  banner: null,
  type: 'public',
  nsfw: false,
  postTypes: { text: true, image: true, link: true },
  flairs: [],
  requireFlair: false,
  approvePosts: false,
  commentSort: 'best',
  guidelines: '',
  welcome: '',
  rules: [{ ...RULE_TEMPLATES[0] }],
});

const fromCommunity = (c) => ({
  name: c.name,
  slug: c.slug,
  description: c.description,
  category: c.category,
  location: c.location || '',
  emoji: c.emoji || '💬',
  color: c.color || COLORS[0],
  icon: c.icon || null,
  banner: c.banner || null,
  type: c.type,
  nsfw: !!c.nsfw,
  postTypes: { ...c.postTypes },
  flairs: c.flairs.map((x) => ({ ...x })),
  requireFlair: !!c.requireFlair,
  approvePosts: !!c.approvePosts,
  commentSort: c.commentSort || 'best',
  guidelines: c.guidelines || '',
  welcome: c.welcome || '',
  rules: c.rules.map((r) => ({ ...r })),
});

/** Create-wizard steps and edit-mode sections. */
const STEPS = [
  { key: 'basics', title: 'Name & topic', sub: 'What is your community about?' },
  { key: 'look', title: 'Logo & style', sub: 'Make it recognisable in feeds.' },
  { key: 'privacy', title: 'Privacy', sub: 'Who can see and post?' },
  { key: 'posts', title: 'Posts & flairs', sub: 'What people can share.' },
  { key: 'rules', title: 'Rules', sub: 'Set expectations from day one.' },
];

const SECTIONS = [
  { key: 'basics', label: 'General', Icon: SlidersHorizontal },
  { key: 'look', label: 'Appearance', Icon: Palette },
  { key: 'privacy', label: 'Privacy', Icon: Shield },
  { key: 'posts', label: 'Posts & comments', Icon: MessageSquareText },
  { key: 'flairs', label: 'Flairs', Icon: Tag },
  { key: 'rules', label: 'Rules', Icon: ScrollText },
];

/* --------------------------------------------------------------------------
   Small building blocks
   -------------------------------------------------------------------------- */

function SettingToggle({ icon: Icon, title, sub, on, onChange }) {
  return (
    <div className="setting-row">
      {Icon && (
        <span className="setting-ic">
          <Icon size={18} />
        </span>
      )}
      <span className="grow" style={{ minWidth: 0 }}>
        <strong>{title}</strong>
        {sub && <span className="t-cap">{sub}</span>}
      </span>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  );
}

function Label({ children, htmlFor, hint, className = 'mt-20' }) {
  const Tag2 = htmlFor ? 'label' : 'p';
  return (
    <Tag2 className={cx('field-label', className)} htmlFor={htmlFor}>
      {children} {hint != null && <small>{hint}</small>}
    </Tag2>
  );
}

export function CommunityPreview({ f, existing }) {
  const preview = { name: f.name || 'Your community', slug: f.slug || 'your_community', emoji: f.emoji, color: f.color, icon: f.icon };
  return (
    <div className="card cm-preview" style={{ '--cm-color': f.color }}>
      <div className={cx('cm-preview-banner', f.banner && 'has-img')}>{f.banner && <img src={f.banner} alt="" />}</div>
      <div className="row gap-12" style={{ padding: '0 16px 16px', alignItems: 'flex-end' }}>
        <CommunityIcon community={preview} size={60} />
        <div style={{ minWidth: 0, paddingTop: 22 }} className="grow">
          <strong className="ellipsis" style={{ display: 'block' }}>
            {preview.name}
          </strong>
          <span className="t-cap ellipsis" style={{ display: 'block' }}>
            c/{preview.slug}
            {f.category ? ` · ${f.category}` : ''}
            {f.location ? ` · ${f.location}` : ''}
          </span>
        </div>
        <span className="row gap-4">
          {f.type !== 'public' && <span className="type-pill">{f.type === 'private' ? <Lock size={11} /> : <Globe size={11} />} {f.type === 'private' ? 'Private' : 'Restricted'}</span>}
          {f.nsfw && <span className="type-pill is-nsfw">18+</span>}
        </span>
      </div>
      {existing && <span className="sr-only">Preview of c/{existing.slug}</span>}
    </div>
  );
}

/* --------------------------------------------------------------------------
   Sections (shared by the wizard and the settings screen)
   -------------------------------------------------------------------------- */

function BasicsSection({ f, set, mode, slugIssue, onSlugTouched }) {
  return (
    <>
      <Label htmlFor="cm-name" hint={`${f.name.length}/${NAME_MAX}`}>
        Name
      </Label>
      <input
        id="cm-name"
        className="input"
        maxLength={NAME_MAX}
        placeholder="e.g. Sunday Cyclists"
        value={f.name}
        onChange={(e) => set({ name: e.target.value }, 'name')}
      />
      {f.name && f.name.trim().length < NAME_MIN && <p className="field-hint">At least {NAME_MIN} characters.</p>}

      {mode === 'create' ? (
        <>
          <Label htmlFor="cm-slug" hint="can’t be changed later">
            Address
          </Label>
          <div className="slug-input">
            <span>c/</span>
            <input
              id="cm-slug"
              className="input"
              maxLength={SLUG_MAX}
              value={f.slug}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => {
                onSlugTouched();
                set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') });
              }}
            />
            {f.slug && !slugIssue && <Check size={18} className="t-accent" aria-label="Available" />}
          </div>
          {f.slug && slugIssue ? <p className="field-error">{slugIssue}</p> : <p className="field-hint">Letters, numbers and _ only. This is the link people share.</p>}
        </>
      ) : (
        <p className="field-hint mt-12">
          Address: <strong>c/{f.slug}</strong> (addresses can’t be changed)
        </p>
      )}

      <Label htmlFor="cm-desc" hint={`${f.description.length}/${DESC_MAX}`}>
        Description
      </Label>
      <textarea
        id="cm-desc"
        className="input textarea"
        maxLength={DESC_MAX}
        rows={3}
        placeholder="What is this community about? Who should join?"
        value={f.description}
        onChange={(e) => set({ description: e.target.value })}
      />
      {f.description && f.description.trim().length < DESC_MIN && <p className="field-hint">At least {DESC_MIN} characters.</p>}

      <Label>Category</Label>
      <div className="chip-wrap">
        {CATEGORIES.map((c) => (
          <Chip key={c} size="sm" active={f.category === c} layoutId="cf-cat" onClick={() => set({ category: c })}>
            {c}
          </Chip>
        ))}
      </div>

      <Label htmlFor="cm-loc" hint="optional">
        City or area
      </Label>
      <div className="input-wrap">
        <MapPin size={18} />
        <input id="cm-loc" className="input" maxLength={LOCATION_MAX} placeholder="e.g. Hyderabad, Gachibowli" value={f.location} onChange={(e) => set({ location: e.target.value })} />
      </div>
      <p className="field-hint">Helps people nearby find you. Never put a home address here.</p>
    </>
  );
}

function ImagePicker({ kind, value, onChange, onError }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const isIcon = kind === 'icon';
  const pick = async (file) => {
    onError('');
    setBusy(true);
    try {
      onChange(isIcon ? await cropImage(file, 256, 256) : await cropImage(file, 1200, 400));
    } catch (err) {
      onError(err.message || 'Could not use that image.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cx('img-pick', isIcon ? 'is-icon' : 'is-banner')}>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) pick(file);
        }}
      />
      {value ? (
        <div className="img-pick-preview">
          <img src={value} alt={isIcon ? 'Community logo' : 'Community banner'} />
          <div className="row gap-6 img-pick-actions">
            <button type="button" className="btn btn-soft btn-xs" onClick={() => ref.current?.click()} disabled={busy}>
              <ImagePlus size={15} /> Change
            </button>
            <button type="button" className="btn btn-ghost btn-xs t-danger" onClick={() => onChange(null)}>
              <X size={15} /> Remove
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="upload-drop" onClick={() => ref.current?.click()} disabled={busy}>
          {isIcon ? <ImagePlus size={24} strokeWidth={2} /> : <ImageIcon size={24} strokeWidth={2} />}
          <strong>{busy ? 'Preparing image…' : isIcon ? 'Upload a logo' : 'Upload a banner'}</strong>
          <span className="t-cap">{isIcon ? 'Square image · cropped to 256 × 256' : 'Wide image · cropped to 1200 × 400'}</span>
        </button>
      )}
    </div>
  );
}

function LookSection({ f, set }) {
  const [error, setError] = useState('');
  return (
    <>
      <Label className="mt-4">Logo</Label>
      <p className="field-hint" style={{ marginTop: 0, marginBottom: 10 }}>
        Upload your own logo, or pick an emoji below. The logo shows next to every post.
      </p>
      <ImagePicker kind="icon" value={f.icon} onChange={(icon) => set({ icon })} onError={setError} />

      {!f.icon && (
        <>
          <Label>Emoji icon</Label>
          <div className="emoji-grid">
            {EMOJIS.map((e) => (
              <button key={e} type="button" className={cx('emoji-opt', f.emoji === e && 'is-on')} onClick={() => set({ emoji: e })} aria-pressed={f.emoji === e}>
                {e}
              </button>
            ))}
          </div>
        </>
      )}

      <Label>Theme color</Label>
      <div className="color-row">
        {COLORS.map((c) => (
          <button key={c} type="button" className={cx('color-opt', f.color === c && 'is-on')} style={{ background: c }} onClick={() => set({ color: c })} aria-label={`Color ${c}`} aria-pressed={f.color === c}>
            {f.color === c && <Check size={16} strokeWidth={3} />}
          </button>
        ))}
      </div>

      <Label hint="optional">Banner</Label>
      <ImagePicker kind="banner" value={f.banner} onChange={(banner) => set({ banner })} onError={setError} />
      {!f.banner && <p className="field-hint">Without a banner, the theme color is used.</p>}
      {error && (
        <p className="field-error mt-8" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

function PrivacySection({ f, set, existing }) {
  const pendingRequests = existing?.requests?.length || 0;
  return (
    <>
      <Label className="mt-4">Community type</Label>
      <div className="list">
        {COMMUNITY_TYPES.map((o) => {
          const Icon = o.value === 'private' ? Lock : Globe;
          return (
            <button key={o.value} type="button" className={cx('option-row', f.type === o.value && 'is-on')} onClick={() => set({ type: o.value })} aria-pressed={f.type === o.value}>
              <Icon size={20} />
              <span className="grow">
                <strong style={{ display: 'block' }}>{o.title}</strong>
                <span className="t-cap">{o.sub}</span>
              </span>
              {f.type === o.value && <Check size={18} strokeWidth={3} className="t-accent" />}
            </button>
          );
        })}
      </div>
      {existing && existing.type === 'private' && f.type !== 'private' && pendingRequests > 0 && (
        <div className="note mt-12">
          <Globe size={18} />
          <span>
            {pendingRequests} pending join request{pendingRequests > 1 ? 's' : ''} will be accepted automatically when you save.
          </span>
        </div>
      )}
      {f.type === 'restricted' && <p className="field-hint">Approve posters in Mod tools → People.</p>}
      {f.type === 'private' && <p className="field-hint">Answer join requests in Mod tools → Requests.</p>}

      <Label>Content</Label>
      <div className="card setting-card">
        <SettingToggle icon={EyeOff} title="18+ community" sub="Visitors confirm their age before seeing posts. Hidden from Popular unless joined." on={f.nsfw} onChange={(v) => set({ nsfw: v })} />
      </div>
    </>
  );
}

function PostsSection({ f, set }) {
  const kinds = [
    { key: 'text', label: 'Text posts', sub: 'Questions, stories, plans', Icon: Type },
    { key: 'image', label: 'Image posts', sub: 'Photos from meetups and places', Icon: ImageIcon },
    { key: 'link', label: 'Link posts', sub: 'Articles, events and websites', Icon: Link2 },
  ];
  const allowed = kinds.filter((k) => f.postTypes[k.key]).length;
  return (
    <>
      <Label className="mt-4">Allowed post types</Label>
      <div className="card setting-card">
        {kinds.map((k) => (
          <SettingToggle
            key={k.key}
            icon={k.Icon}
            title={k.label}
            sub={k.sub}
            on={!!f.postTypes[k.key]}
            onChange={(v) => {
              if (!v && allowed <= 1) return; // keep at least one
              set({ postTypes: { ...f.postTypes, [k.key]: v } });
            }}
          />
        ))}
      </div>
      <p className="field-hint">At least one type must stay on.</p>

      <Label>Moderation</Label>
      <div className="card setting-card">
        <SettingToggle icon={Clock3} title="Approve posts before they appear" sub="New posts from members wait in Mod tools until a moderator approves them." on={f.approvePosts} onChange={(v) => set({ approvePosts: v })} />
      </div>

      <Label>Default comment sort</Label>
      <div className="chip-wrap">
        {[
          ['best', 'Best'],
          ['new', 'Newest'],
          ['old', 'Oldest'],
        ].map(([v, l]) => (
          <Chip key={v} size="sm" active={f.commentSort === v} layoutId="cf-csort" onClick={() => set({ commentSort: v })}>
            {l}
          </Chip>
        ))}
      </div>

      <Label htmlFor="cm-guide" hint={`optional · ${f.guidelines.length}/${GUIDELINES_MAX}`}>
        Posting guidelines
      </Label>
      <textarea
        id="cm-guide"
        className="input textarea"
        rows={3}
        maxLength={GUIDELINES_MAX}
        placeholder="Shown to people while they write a post, e.g. “Add the time and place in the title.”"
        value={f.guidelines}
        onChange={(e) => set({ guidelines: e.target.value })}
      />

      <Label htmlFor="cm-welcome" hint={`optional · ${f.welcome.length}/${WELCOME_MAX}`}>
        Welcome message
      </Label>
      <textarea
        id="cm-welcome"
        className="input textarea"
        rows={2}
        maxLength={WELCOME_MAX}
        placeholder="Shown to new members when they join."
        value={f.welcome}
        onChange={(e) => set({ welcome: e.target.value })}
      />
    </>
  );
}

function FlairsSection({ f, set }) {
  const update = (i, patch) => set({ flairs: f.flairs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const nextColor = (c) => FLAIR_COLORS[(FLAIR_COLORS.indexOf(c) + 1) % FLAIR_COLORS.length];
  const suggestions = DEFAULT_FLAIRS.filter((t) => !f.flairs.some((x) => x.text.toLowerCase() === t.toLowerCase()));
  const add = (text = '') => {
    if (f.flairs.length >= MAX_FLAIRS) return;
    set({ flairs: [...f.flairs, { text, color: FLAIR_COLORS[f.flairs.length % FLAIR_COLORS.length] }] });
  };
  return (
    <>
      <div className="row between mt-4">
        <p className="field-label" style={{ margin: 0 }}>
          Post flairs <small>{f.flairs.length}/{MAX_FLAIRS}</small>
        </p>
        {f.flairs.length < MAX_FLAIRS && (
          <button type="button" className="btn btn-soft btn-xs" onClick={() => add('')}>
            <Plus size={15} strokeWidth={2.8} /> Add flair
          </button>
        )}
      </div>
      <p className="field-hint">Flairs are labels people pick for their posts, like “Question” or “Meetup”. Members can filter posts by flair. Tap a color dot to change it.</p>

      <div className="list mt-12">
        {f.flairs.map((x, i) => (
          <div key={i} className="row gap-8 flair-edit">
            <button type="button" className="flair-color" style={{ background: x.color }} aria-label="Change flair color" onClick={() => update(i, { color: nextColor(x.color) })} />
            <input className="input" maxLength={FLAIR_MAX} placeholder="Flair name" value={x.text} onChange={(e) => update(i, { text: e.target.value })} />
            <button type="button" className="icon-btn soft" aria-label="Delete flair" onClick={() => set({ flairs: f.flairs.filter((_, j) => j !== i) })}>
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </div>
      {!f.flairs.length && <p className="t-sub mt-8">No flairs yet — posts can use the standard Fryyday flairs.</p>}

      {suggestions.length > 0 && f.flairs.length < MAX_FLAIRS && (
        <>
          <p className="t-cap mt-16">Quick add</p>
          <div className="chip-wrap mt-8">
            {suggestions.map((t) => (
              <Chip key={t} size="sm" icon={Plus} onClick={() => add(t)}>
                {t}
              </Chip>
            ))}
          </div>
        </>
      )}

      <div className="card setting-card mt-16">
        <SettingToggle icon={Tag} title="Require a flair" sub={f.flairs.length ? 'Every post must have one of these flairs.' : 'Add at least one flair first.'} on={f.requireFlair && f.flairs.length > 0} onChange={(v) => f.flairs.length && set({ requireFlair: v })} />
      </div>
    </>
  );
}

function RulesSection({ f, set }) {
  const update = (i, patch) => set({ rules: f.rules.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const unused = RULE_TEMPLATES.filter((t) => !f.rules.some((r) => r.title.trim().toLowerCase() === t.title.toLowerCase()));
  return (
    <>
      <div className="row between mt-4">
        <p className="field-label" style={{ margin: 0 }}>
          Rules <small>{f.rules.length}/{MAX_RULES}</small>
        </p>
        {f.rules.length < MAX_RULES && (
          <button type="button" className="btn btn-soft btn-xs" onClick={() => set({ rules: [...f.rules, { title: '', body: '' }] })}>
            <Plus size={15} strokeWidth={2.8} /> Add rule
          </button>
        )}
      </div>
      <p className="field-hint">Rules show on the community page and while people write posts. Moderators can remove posts that break them.</p>
      <div className="list mt-12">
        {f.rules.map((r, i) => (
          <div key={i} className="card card-pad rule-edit">
            <div className="row gap-8">
              <span className="rule-n">{i + 1}</span>
              <input className="input" maxLength={100} placeholder="Rule title" value={r.title} onChange={(e) => update(i, { title: e.target.value })} />
              <button type="button" className="icon-btn soft" aria-label="Delete rule" onClick={() => set({ rules: f.rules.filter((_, j) => j !== i) })}>
                <Trash2 size={17} />
              </button>
            </div>
            <textarea className="input textarea mt-8" rows={2} maxLength={500} placeholder="Explain the rule (optional)" value={r.body} onChange={(e) => update(i, { body: e.target.value })} />
          </div>
        ))}
      </div>
      {!f.rules.length && <p className="t-sub mt-8">No rules yet.</p>}
      {unused.length > 0 && f.rules.length < MAX_RULES && (
        <>
          <p className="t-cap mt-16">Common rules</p>
          <div className="chip-wrap mt-8">
            {unused.map((t) => (
              <Chip key={t.title} size="sm" icon={Plus} onClick={() => set({ rules: [...f.rules, { ...t }] })}>
                {t.title}
              </Chip>
            ))}
          </div>
        </>
      )}
    </>
  );
}

/* --------------------------------------------------------------------------
   Screen
   -------------------------------------------------------------------------- */

/** Create a community (/communities/new, step by step) or change every setting (/c/:slug/settings). */
export default function CommunityForm({ mode = 'create' }) {
  const { slug: routeSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const cm = useCommunity();
  const nav = useNav();
  const existing = mode === 'edit' ? cm.communityBySlug(routeSlug) : null;

  const initial = useMemo(() => (existing ? fromCommunity(existing) : blank()), [existing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [f, setF] = useState(initial);
  const [slugTouched, setSlugTouched] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const section = SECTIONS.some((s) => s.key === params.get('section')) ? params.get('section') : 'basics';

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
  if (mode === 'create' && cm.siteBan) {
    return (
      <Screen header={<TopBar back backTo="/community" title="New community" />}>
        <EmptyState icon={Lock} title="Your account is suspended" body="Suspended accounts can’t create communities." />
      </Screen>
    );
  }

  const set = (patch, field) => {
    setError('');
    setF((cur) => {
      const next = { ...cur, ...patch };
      if (field === 'name' && mode === 'create' && !slugTouched) next.slug = slugify(patch.name);
      return next;
    });
  };

  const slugIssue = mode === 'create' && f.slug ? slugProblem(f.slug, cm.data.communities) : '';
  const canDelete = existing && (cm.isAdmin || existing.createdBy === cm.me);
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);

  /** Problems that stop the wizard from moving past a step. */
  const stepProblem = (key) => {
    if (key === 'basics') {
      if (f.name.trim().length < NAME_MIN) return `Give your community a name (at least ${NAME_MIN} characters).`;
      if (mode === 'create') {
        const sp = slugProblem(f.slug, cm.data.communities);
        if (sp) return `Address: ${sp}`;
      }
      if (f.description.trim().length < DESC_MIN) return `Add a description (at least ${DESC_MIN} characters).`;
      if (!f.category) return 'Pick a category.';
    }
    if (key === 'posts' || key === 'flairs') {
      if (!f.postTypes.text && !f.postTypes.image && !f.postTypes.link) return 'Allow at least one post type.';
      if (f.flairs.some((x) => !x.text.trim())) return 'Give every flair a name, or delete the empty one.';
      if (f.requireFlair && !f.flairs.length) return 'Add a flair or turn off “Require a flair”.';
    }
    if (key === 'rules' && f.rules.some((r) => !r.title.trim() && r.body.trim())) return 'Every rule needs a title.';
    return '';
  };

  const save = () => {
    setError('');
    for (const s of mode === 'create' ? STEPS : SECTIONS) {
      const p = stepProblem(s.key);
      if (p) {
        if (mode === 'create') setStep(STEPS.findIndex((x) => x.key === s.key));
        else setParams({ section: s.key }, { replace: true });
        return setError(p);
      }
    }
    const form = { ...f, flairs: f.flairs.filter((x) => x.text.trim()), rules: f.rules.filter((r) => r.title.trim()) };
    if (mode === 'create') {
      const res = cm.createCommunity(form);
      if (!res.ok) return setError(res.error);
      cm.run(res, { title: `c/${res.community.slug} is live!`, body: 'You’re the owner and first moderator. Invite people with the share button.', icon: 'check' });
      nav.replace(`/c/${res.community.slug}`);
    } else {
      const res = cm.updateCommunity(existing.id, form);
      if (!res.ok) return setError(res.error);
      cm.run(res, res.changed ? 'Community settings saved' : 'No changes to save');
      nav.back(`/c/${existing.slug}`);
    }
    return null;
  };

  const sectionBody = (key) => {
    if (key === 'basics') return <BasicsSection f={f} set={set} mode={mode} slugIssue={slugIssue} onSlugTouched={() => setSlugTouched(true)} />;
    if (key === 'look') return <LookSection f={f} set={set} />;
    if (key === 'privacy') return <PrivacySection f={f} set={set} existing={existing} />;
    if (key === 'posts')
      return mode === 'create' ? (
        <>
          <PostsSection f={f} set={set} />
          <div className="divider mt-24" />
          <div className="mt-20">
            <FlairsSection f={f} set={set} />
          </div>
        </>
      ) : (
        <PostsSection f={f} set={set} />
      );
    if (key === 'flairs') return <FlairsSection f={f} set={set} />;
    return <RulesSection f={f} set={set} />;
  };

  /* ---------- create: step-by-step wizard ---------- */
  if (mode === 'create') {
    const cur = STEPS[step];
    const last = step === STEPS.length - 1;
    const next = () => {
      const p = stepProblem(cur.key);
      if (p) return setError(p);
      setError('');
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
      return null;
    };
    return (
      <Screen
        header={<TopBar back backTo="/community" title="New community" />}
        footer={
          <div className="row gap-10">
            {step > 0 && (
              <button type="button" className="btn btn-outline btn-lg" onClick={() => (setError(''), setStep((s) => s - 1))} aria-label="Previous step">
                <ChevronLeft size={20} />
              </button>
            )}
            <button type="button" className="btn btn-primary btn-lg grow" onClick={last ? save : next}>
              {last ? 'Create community' : 'Next'}
            </button>
          </div>
        }
      >
        <Steps total={STEPS.length} current={step + 1} />
        <div className="row between mt-16">
          <div>
            <p className="t-cap">
              Step {step + 1} of {STEPS.length}
            </p>
            <h2 className="t-h2">{cur.title}</h2>
            <p className="t-sub">{cur.sub}</p>
          </div>
        </div>
        <div className="mt-16">
          <CommunityPreview f={f} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={cur.key} className="mt-20" initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.22 }}>
            {sectionBody(cur.key)}
          </motion.div>
        </AnimatePresence>
        {error && (
          <p className="field-error mt-16" role="alert">
            {error}
          </p>
        )}
      </Screen>
    );
  }

  /* ---------- edit: every setting, grouped in sections ---------- */
  return (
    <Screen
      header={<TopBar back backTo={`/c/${existing.slug}`} title="Community settings" />}
      footer={
        <button type="button" className="btn btn-primary btn-block btn-lg" onClick={save}>
          {dirty ? 'Save changes' : 'Done'}
        </button>
      }
    >
      <motion.div variants={stagger(0.04)} initial="hidden" animate="show">
        <motion.div variants={fadeUp}>
          <CommunityPreview f={f} existing={existing} />
        </motion.div>
        {dirty && (
          <motion.p variants={fadeUp} className="t-cap mt-8 t-accent">
            You have unsaved changes
          </motion.p>
        )}
        <motion.div variants={fadeUp} className="chip-row mt-16" role="tablist" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <Chip key={s.key} size="sm" icon={s.Icon} active={section === s.key} layoutId="cf-section" onClick={() => (setError(''), setParams({ section: s.key }, { replace: true }))}>
              {s.label}
            </Chip>
          ))}
        </motion.div>
      </motion.div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={section} className="mt-16" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
          {sectionBody(section)}

          {section === 'basics' && canDelete && (
            <div className="danger-zone mt-28">
              <h3 className="t-h4">Danger zone</h3>
              <p className="t-sub mt-4">Deleting removes the community, every post and every comment for everyone.</p>
              <button type="button" className="btn btn-danger btn-block mt-12" onClick={() => setDeleteOpen(true)}>
                <Trash2 size={18} /> Delete c/{existing.slug}
              </button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {error && (
        <p className="field-error mt-16" role="alert">
          {error}
        </p>
      )}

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
    </Screen>
  );
}
