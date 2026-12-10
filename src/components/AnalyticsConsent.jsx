import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { analyticsConfigured, getConsent, setConsent, startAnalytics, trackPage } from '../lib/analytics';

export const OPEN_CONSENT = 'fryyday:open-consent';

/** Asks once for analytics permission, then reports page views. Renders nothing when no analytics ID is set. */
export default function AnalyticsConsent() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => analyticsConfigured && getConsent() === null);

  useEffect(() => {
    startAnalytics();
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT, reopen);
  }, []);

  useEffect(() => {
    trackPage(pathname);
  }, [pathname]);

  if (!analyticsConfigured) return null;
  const choose = (yes) => {
    setConsent(yes);
    setOpen(false);
    if (yes) trackPage(pathname);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="consent" role="dialog" aria-label="Analytics choice" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}>
          <p>
            Help us improve Fryyday? We use Google Analytics, Microsoft Clarity and Meta to see which screens are used. No names, numbers, photos or chats are shared.
          </p>
          <div className="consent-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => choose(false)}>
              No thanks
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => choose(true)}>
              Accept
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
