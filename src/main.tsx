import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initPwaInstallCapture} from './utils/pwaInstall';

initPwaInstallCapture();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);
