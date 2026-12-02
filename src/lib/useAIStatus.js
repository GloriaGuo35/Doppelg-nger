import { useEffect, useState } from 'react';
import { detectLocalAI } from './localAI';

export function useAIStatus() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    let alive = true;
    detectLocalAI().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, []);
  return status;
}
