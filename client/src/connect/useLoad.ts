import { useCallback, useEffect, useState } from 'react';
import { AuthError } from './api';

/** Loads data and re-loads when deps change. Sends sign-in errors up to the app shell. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[], onAuth?: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  useEffect(() => {
    let live = true;
    setError(null);
    run()
      .then((d) => live && setData(d))
      .catch((e) => {
        if (!live) return;
        if (e instanceof AuthError) onAuth?.();
        setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [run, tick, onAuth]);
  return { data, error, reload: () => setTick((t) => t + 1), setData };
}
