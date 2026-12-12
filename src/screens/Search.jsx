import { useMemo, useState } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { GalleryVerticalEnd, LocateFixed, Map as MapIcon } from 'lucide-react';
import { ACTIVITIES, DISCOVER_FILTERS } from '../data/catalog';
import { distanceKm, placeCoords } from '../data/places';
import { discoverPlans, useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { fadeUp, stagger } from '../lib/motion';
import { cx } from '../lib/utils';
import { Screen } from '../components/Screen';
import { Chip } from '../components/ui';
import { PlanRow } from '../components/PlanCards';
import { EmptyCup } from '../components/Illustrations';
import { ACTIVITY_ICONS } from '../components/icons';
import PlanDeck from '../components/PlanDeck';
import PlansMap from '../components/PlansMap';

const VIEWS = [
  { v: 'cards', label: 'Cards', Icon: GalleryVerticalEnd },
  { v: 'map', label: 'Map', Icon: MapIcon },
];

/** Search — swipe through plan cards, or switch (top corner) to a real map of plans near you. */
export default function Search() {
  const { state } = useStore();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const filter = DISCOVER_FILTERS.includes(params.get('filter')) ? params.get('filter') : 'all';
  const view = params.get('view') === 'map' ? 'map' : 'cards';
  const [selected, setSelected] = useState(null);
  const [me, setMe] = useState(null);
  const [locating, setLocating] = useState(false);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => {
      if (!v || (k === 'filter' && v === 'all') || (k === 'view' && v === 'cards')) next.delete(k);
      else next.set(k, v);
    });
    setParams(next, { replace: true });
  };

  const plans = useMemo(() => {
    const list = discoverPlans(state, { filter }).map((p) => {
      const pos = placeCoords(p.venue, p.area);
      return { plan: p, lat: pos.lat, lng: pos.lng, km: me ? distanceKm(me, [pos.lat, pos.lng]) : p.km };
    });
    return me ? [...list].sort((a, b) => a.km - b.km) : list;
  }, [state, filter, me]);
  const points = useMemo(() => plans.map(({ plan, lat, lng }) => ({ id: plan.id, lat, lng, label: plan.title })), [plans]);
  const chosen = plans.some((x) => x.plan.id === selected) ? selected : null;
  const ordered = chosen ? [...plans.filter((x) => x.plan.id === chosen), ...plans.filter((x) => x.plan.id !== chosen)] : plans;

  const locate = () => {
    if (!navigator.geolocation) {
      toast.show({ title: 'Location isn’t available', body: 'This browser can’t share your location.', icon: 'alert' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMe([pos.coords.latitude, pos.coords.longitude]);
      },
      () => {
        setLocating(false);
        toast.show({ title: 'Couldn’t get your location', body: 'Allow location for this site, then try again.', icon: 'alert' });
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  const header = (
    <div className="discover-head">
      <div className="row between">
        <h1 className="t-h1">Search</h1>
        <div className="view-switch" role="tablist" aria-label="View">
          {VIEWS.map(({ v, label, Icon }) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} className={cx('view-switch-btn', view === v && 'on')} onClick={() => update({ view: v })}>
              {view === v && <motion.span layoutId="search-view" className="view-switch-pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
              <Icon size={16} strokeWidth={2.3} />
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const chips = (
    <LayoutGroup id="search-chips">
      <div className="chip-row discover-chips mt-4">
        {DISCOVER_FILTERS.map((f) => (
          <Chip key={f} active={filter === f} onClick={() => update({ filter: f })} icon={f === 'all' ? null : ACTIVITY_ICONS[f]} layoutId="search-chip">
            {f === 'all' ? 'All' : ACTIVITIES[f].label}
          </Chip>
        ))}
      </div>
    </LayoutGroup>
  );

  if (view === 'cards') {
    return (
      <Screen tabs header={header}>
        {chips}
        <PlanDeck filter={filter} />
      </Screen>
    );
  }

  return (
    <Screen tabs header={header}>
      {chips}
      <div className="search-map mt-12">
        <PlansMap points={points} selectedId={chosen} onSelect={setSelected} me={me} />
        <button type="button" className="search-locate" onClick={locate} disabled={locating}>
          {locating ? <span className="spinner" /> : <LocateFixed size={17} strokeWidth={2.4} />}
          {me ? 'Nearest first' : 'Near me'}
        </button>
      </div>
      <p className="t-cap mt-8">
        {plans.length ? `${plans.length} plan${plans.length === 1 ? '' : 's'} on the map · tap a pin or a plan` : 'No plans here yet.'}
      </p>
      {plans.length ? (
        <motion.div key={`${filter}:${chosen || ''}:${me ? 'me' : ''}`} className="col gap-10 mt-8" variants={stagger(0.04)} initial="hidden" animate="show">
          {ordered.map(({ plan, km }) => (
            <div key={plan.id} className={cx('search-hit', plan.id === chosen && 'is-on')} onPointerEnter={() => setSelected(plan.id)}>
              <PlanRow plan={plan} action={<span className="pill pill-accent">{km < 10 ? km.toFixed(1) : Math.round(km)} km</span>} />
            </div>
          ))}
        </motion.div>
      ) : (
        <motion.div variants={fadeUp} initial="hidden" animate="show" className="card card-pad t-center mt-12" style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
          <EmptyCup size={120} />
          <strong className="t-h4">Nothing on the map yet.</strong>
          <p className="t-sub">{state.user.city !== 'Hyderabad' ? `Plans in ${state.user.city} are coming soon.` : 'Try another activity, or start a plan.'}</p>
        </motion.div>
      )}
    </Screen>
  );
}
