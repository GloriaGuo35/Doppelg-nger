import type { Answer, Insight, PredictionRun, Replica } from '../core/types';
import type { FirebaseOptions } from 'firebase/app';
import { firebaseConfig } from './config';
import { apiStore } from './api';

export type ReplicaPatch = Partial<Pick<Replica, 'name' | 'status' | 'profile'>>;
export type NewRun = Omit<PredictionRun, 'id' | 'createdAt' | 'insight'>;

/** The ID used for the AI's own run. */
export const AI_RUN_ID = 'ai-replica';

/** Everything the app persists. Backed by our Express API by default, or by Firebase if configured. */
export interface Store {
  mode: 'server' | 'firebase';
  /** A stable ID for this browser's user (Firebase anonymous auth UID in Firebase mode). */
  uid(): Promise<string>;

  createReplica(name: string): Promise<string>;
  getReplica(id: string): Promise<Replica | null>;
  updateReplica(id: string, patch: ReplicaPatch): Promise<void>;
  deleteReplica(id: string): Promise<void>;
  myReplicas(): Promise<Replica[]>;

  /** The person's own answers (all 25). Only the owner, or someone who already played, may read them. */
  setAnswers(id: string, answers: Answer[]): Promise<void>;
  getAnswers(id: string): Promise<Answer[] | null>;

  /** Submit a friend's (or, with `runId`, the AI's) answers. Returns the stored run's ID. */
  submitRun(id: string, run: NewRun, runId?: string): Promise<string>;
  listRuns(id: string): Promise<PredictionRun[]>;
  /** The ID of this user's run if they've already played, else null. */
  playedRunId(id: string): Promise<string | null>;
  /** Save the AI-written compatibility verdict on a run. */
  setInsight(id: string, runId: string, insight: Insight): Promise<void>;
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

export const store: Store = firebaseConfig ? lazyFirebaseStore(firebaseConfig) : apiStore();
