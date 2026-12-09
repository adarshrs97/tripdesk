import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { startLabelLinker } from './lib/a11yLabels';
import { installChunkReload } from './lib/chunkReload';

// Reload once if a page fails to load because a new version was released while the tab was open
installChunkReload();

// Register Service Worker for PWA offline support
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('SW registration failed:', err);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Link visible labels to their form fields for screen readers (see lib/a11yLabels.ts)
startLabelLinker();
