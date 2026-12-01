import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DEFAULT_THEME_CONFIGS } from '../shared/themes';
import { GameContainer } from './screens/GameContainer';

export const App = () => {
  return (
    <GameContainer
      difficulty="daily"
      onReturnToMenu={() => {}}
      activeTheme="neon"
      themeConfig={DEFAULT_THEME_CONFIGS.neon}
      activeTrail="none"
      activeCharacter="neon"
    />
  );
};

const rootEl = document.getElementById('root')!;
try {
  window.focus();
  rootEl.focus({ preventScroll: true });
} catch {
  // Cross-origin iframe focus may be restricted by the browser until user interaction
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
