import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register offline Service Worker in PWA / HTTP(S) mode (skip chrome-extension://).
// Scope theo Vite base: `/` ở custom domain pinnote.shday.app, `/pinnote/` trên github.io.
const BASE_URL = import.meta.env.BASE_URL || '/';
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' || window.location.hostname === 'localhost')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${BASE_URL}sw.js`, { scope: BASE_URL }).catch(() => {
      // Service worker registration silently ignored in restricted preview sandboxes
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
