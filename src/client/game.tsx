import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameApp } from './game/GameApp';

const rootEl = document.getElementById('root')!;
try {
  window.focus();
  rootEl.focus({ preventScroll: true });
} catch {
  // Cross-origin iframe focus may be restricted until the first interaction
}

createRoot(rootEl).render(
  <StrictMode>
    <GameApp />
  </StrictMode>
);
