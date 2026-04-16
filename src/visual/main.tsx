import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@/context/ThemeContext';
import VisualApp from './VisualApp';
import '@/index.css';

function mount() {
  const root = document.getElementById('root');
  if (root) {
    createRoot(root).render(
      <StrictMode>
        <ThemeProvider>
          <VisualApp />
        </ThemeProvider>
      </StrictMode>
    );
  }
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
