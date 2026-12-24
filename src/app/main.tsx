import '../design/tokens.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { RegionBoundary } from './RegionBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RegionBoundary name="workspace">
      <App />
    </RegionBoundary>
  </StrictMode>,
);
