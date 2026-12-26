import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import type { FloatingNoteConfig } from './types';
import { FloatingNoteView, createDefaultFloatingNote } from './components/FloatingNoteView';

const FLOAT_STORAGE_KEY = 'app73_floating_note_v1';

const FloatingWindowApp: React.FC = () => {
  const [config, setConfig] = useState<FloatingNoteConfig>(() => {
    try {
      const raw = localStorage.getItem(FLOAT_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as FloatingNoteConfig;
    } catch {
      // ignore
    }
    return createDefaultFloatingNote();
  });

  useEffect(() => {
    // Transparent OS window background for frameless floating card
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    const root = document.getElementById('root');
    if (root) root.style.background = 'transparent';

    window.tradeSlateNative?.getFloatingNoteState?.().then((state) => {
      if (state) setConfig(state);
    });

    const unsub = window.tradeSlateNative?.onFloatSync?.((next) => {
      setConfig(next);
    });
    return () => {
      unsub?.();
    };
  }, []);

  const handleToggleItem = (sectionId: string, itemId: string) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) =>
        sec.id === sectionId
          ? {
              ...sec,
              items: sec.items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it)),
            }
          : sec
      ),
    }));
    window.tradeSlateNative?.toggleFloatingItem?.(sectionId, itemId);
  };

  return (
    <div
      className="floating-window-root"
      onDoubleClick={() => window.tradeSlateNative?.focusMainWindow?.()}
    >
      <FloatingNoteView
        config={config}
        isNativeWindow
        onToggleItem={handleToggleItem}
        onMenuClick={() => window.tradeSlateNative?.focusMainWindow?.()}
      />
    </div>
  );
};

const isFloatingMode = window.location.hash === '#floating';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{isFloatingMode ? <FloatingWindowApp /> : <App />}</React.StrictMode>
);
