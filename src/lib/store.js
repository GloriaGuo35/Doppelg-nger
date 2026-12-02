import { firebaseConfig } from './config';
import { apiStore } from './api';

/** The ID used for the AI's own run. */
export const AI_RUN_ID = 'ai-replica';

/** Everything the app persists. Backed by our Express API by default, or by Firebase if configured. */

/** Firebase is only downloaded when it's configured, which keeps local mode light. */
function lazyFirebaseStore(config) {
  let impl = null;
  const load = () => (impl ??= import('./firebase').then((m) => m.firebaseStore(config)));
  return new Proxy(
    {},
    {
      get(_, prop) {
        if (prop === 'mode') return 'firebase';
        if (prop === 'then') return undefined; // not a promise
        return async (...args) => {
          const s = await load();
          return s[prop](...args);
        };
      },
    },
  );
}

export const store = firebaseConfig ? lazyFirebaseStore(firebaseConfig) : apiStore();
