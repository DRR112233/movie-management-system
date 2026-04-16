import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@/context/ThemeContext';
import { ChromeStorageProvider } from '@/context/ChromeStorageContext';
import PopupApp from './PopupApp';
import '@/index.css';

function mount() {
  const root = document.getElementById('root');
  if (!root) {
    if (document.body) document.body.innerHTML = '<p style="padding:1rem;color:red">未找到 #root</p>';
    return;
  }
  try {
    createRoot(root).render(
      <StrictMode>
        <ThemeProvider>
          <ChromeStorageProvider>
            <div className="min-h-screen min-h-[600px] w-full flex items-center justify-center p-2 font-sans text-[var(--color-text)]">
              <PopupApp />
            </div>
          </ChromeStorageProvider>
        </ThemeProvider>
      </StrictMode>
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    root.innerHTML = '<p style="padding:1rem;color:red;font-size:12px;">渲染失败: ' + msg + '</p>';
    console.error(e);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
