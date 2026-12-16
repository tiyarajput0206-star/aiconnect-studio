'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_CONFIG, decodeConfig, encodeConfig, type StudioConfig } from '@/lib/config';

const STORAGE_KEY = 'aiconnect-studio:design';

// The design lives in the address (#c=...) so a link shares it, and in localStorage so a reload keeps it.
export function useStudioConfig() {
  const [config, setConfig] = useState<StudioConfig>(DEFAULT_CONFIG);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('c');
    const saved = fromHash ?? window.localStorage.getItem(STORAGE_KEY);
    // Reading the address is only possible after mount, so the first render shows the defaults.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setConfig(decodeConfig(saved));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const encoded = encodeConfig(config);
      window.localStorage.setItem(STORAGE_KEY, encoded);
      window.history.replaceState(null, '', `#c=${encoded}`);
    }, 250);
  }, [config, ready]);

  const update = useCallback((patch: Partial<StudioConfig>) => setConfig((c) => ({ ...c, ...patch })), []);
  const reset = useCallback(() => setConfig(DEFAULT_CONFIG), []);

  return { config, setConfig, update, reset, ready };
}
