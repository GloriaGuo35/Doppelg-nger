import type { Answer, MatchResult, PredictionRun, Replica, VerifyItem } from '../core/types';
import type { FirebaseOptions } from 'firebase/app';
import { firebaseConfig } from './config';
import { localStore } from './local';

export type ReplicaPatch = Partial<Pick<Replica, 'name' | 'status' | 'coreAnswers' | 'profile'>>;
export type NewRun = Omit<PredictionRun, 'id' | 'createdAt'>;
export type NewVerify = Pick<VerifyItem, 'askerName' | 'question' | 'replicaAnswer'>;

/** The ID used for the AI replica's own run in the prediction game. */
export const AI_RUN_ID = 'ai-replica';

/** Everything the app persists. Backed by Firebase, or by localStorage in local mode. */
export interface Store {
  mode: 'firebase' | 'local';
  /** A stable ID for this browser's user (Firebase anonymous auth UID in Firebase mode). */
  uid(): Promise<string>;

  createReplica(name: string): Promise<string>;
  getReplica(id: string): Promise<Replica | null>;
  updateReplica(id: string, patch: ReplicaPatch): Promise<void>;
  deleteReplica(id: string): Promise<void>;
  myReplicas(): Promise<Replica[]>;

  /** Secret-round answers. Only the owner, or someone who already played, may read them. */
  setSecretAnswers(id: string, answers: Answer[]): Promise<void>;
  getSecretAnswers(id: string): Promise<Answer[] | null>;

  /** Submit a run of the guessing game. `runId` is only for the AI replica's run. */
  /** Returns the stored run's ID. */
  submitRun(id: string, run: NewRun, runId?: string): Promise<string>;
  listRuns(id: string): Promise<PredictionRun[]>;
  hasPlayed(id: string): Promise<boolean>;

  createVerify(id: string, item: NewVerify): Promise<VerifyItem>;
  listVerify(id: string): Promise<VerifyItem[]>;
  resolveVerify(id: string, itemId: string, realAnswer: string, match: MatchResult): Promise<void>;
}

/** Firebase is only downloaded when it's configured, which keeps local mode light. */
function lazyFirebaseStore(config: FirebaseOptions): Store {
  let impl: Promise<Store> | null = null;
  const load = () => (impl ??= import('./firebase').then((m) => m.firebaseStore(config)));
  return new Proxy({} as Store, {
    get(_, prop: keyof Store) {
      if (prop === 'mode') return 'firebase';
      if (prop === ('then' as keyof Store)) return undefined; // not a promise
      return async (...args: unknown[]) => {
        const s = await load();
        return (s[prop] as (...a: unknown[]) => unknown)(...args);
      };
    },
  });
}

export const store: Store = firebaseConfig ? lazyFirebaseStore(firebaseConfig) : localStore();
