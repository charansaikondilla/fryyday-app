import { motion } from 'framer-motion';
import { Map as MapIcon } from 'lucide-react';
import { useNav } from '../lib/nav';

/** Top-corner shortcut to the map of nearby plans. */
export default function MapButton() {
  const nav = useNav();
  return (
    <motion.button type="button" className="icon-btn soft" aria-label="Map of nearby plans" onClick={() => nav.go('/search?view=map')} whileTap={{ scale: 0.9 }}>
      <MapIcon size={21} strokeWidth={2.1} />
    </motion.button>
  );
}
