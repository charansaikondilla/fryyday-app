import { Download } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { installHelp, promptInstall, useInstallState } from '../lib/install';
import { cx } from '../lib/utils';

/** Runs the install prompt, or shows how to install when the browser has no prompt. */
export function useInstallAction() {
  const toast = useToast();
  const state = useInstallState();
  const install = async () => {
    if (state === 'ready') {
      const outcome = await promptInstall();
      if (outcome === 'accepted') toast.show({ title: 'Fryyday is installing', body: 'Look for it on your home screen.', icon: 'check' });
      return;
    }
    toast.show({ title: 'Install Fryyday', body: installHelp(state), icon: 'check' });
  };
  return { state, install };
}

/** "Install app" button. Hidden once the app is installed. */
export default function InstallApp({ className, label = 'Install app', size = 18 }) {
  const { state, install } = useInstallAction();
  if (state === 'installed') return null;
  return (
    <button type="button" className={cx(className || 'btn btn-ghost btn-block')} onClick={install}>
      <Download size={size} strokeWidth={2.3} />
      {label}
    </button>
  );
}
