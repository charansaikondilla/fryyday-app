import { motion } from 'framer-motion';
import { Mail } from 'lucide-react';
import { inboxBadge, useStore } from '../context/StoreContext';
import { useNav } from '../lib/nav';

/** Inbox (join requests + chats) — lives in the top bar of every main screen. */
export default function InboxButton() {
  const nav = useNav();
  const { state } = useStore();
  const count = inboxBadge(state);
  return (
    <motion.button
      type="button"
      className="icon-btn soft inbox-btn"
      aria-label={`Inbox${count ? `, ${count} new` : ''}`}
      onClick={() => nav.tab('/inbox')}
      whileTap={{ scale: 0.9 }}
    >
      <Mail size={21} strokeWidth={2.1} />
      {count > 0 && (
        <motion.span key={count} className="count-badge" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}>
          {count > 9 ? '9+' : count}
        </motion.span>
      )}
    </motion.button>
  );
}
