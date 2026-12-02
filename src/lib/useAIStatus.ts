import { useEffect, useState } from 'react';
import { detectLocalAI, type AIStatus } from './localAI';

export function useAIStatus(): AIStatus | null {
  const [status, setStatus] = useState<AIStatus | null>(null);
  useEffect(() => {
    let alive = true;
    detectLocalAI().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, []);
  return status;
}
