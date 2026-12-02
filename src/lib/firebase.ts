// Firebase mode: Firestore for data, anonymous Auth for identity.
//
// Firestore layout (see firestore.rules for who can read/write what):
//   replicas/{id}                  public persona: name, profile, core answers
//   replicas/{id}/private/secret   secret-round answers (owner, or friends after they play)
//   replicas/{id}/runs/{uid}       one guessing-game run per friend, plus "ai-replica"
//   replicas/{id}/questions/{qid}  Ask & Verify items
import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { Answer, PredictionRun, Replica, VerifyItem } from '../core/types';
import type { Store } from './store';

/** Firestore rejects `undefined` values. */
function clean<T extends object>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export function firebaseStore(config: FirebaseOptions): Store {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  let userPromise: Promise<User> | null = null;
  const user = (): Promise<User> =>
    (userPromise ??= new Promise<User>((resolve, reject) => {
      const stop = onAuthStateChanged(auth, (u) => {
        if (u) {
          stop();
          resolve(u);
        } else {
          signInAnonymously(auth).catch((e) => {
            stop();
            userPromise = null;
            reject(e);
          });
        }
      });
    }));

  const replicaRef = (id: string) => doc(db, 'replicas', id);

  return {
    mode: 'firebase',
    uid: async () => (await user()).uid,

    async createReplica(name) {
      const { uid } = await user();
      const ref = doc(collection(db, 'replicas'));
      const replica: Replica = { id: ref.id, ownerId: uid, name, status: 'draft', coreAnswers: [], profile: null, createdAt: Date.now() };
      await setDoc(ref, replica);
      return ref.id;
    },
    async getReplica(id) {
      await user();
      const snap = await getDoc(replicaRef(id));
      return snap.exists() ? ({ ...(snap.data() as Replica), id: snap.id }) : null;
    },
    async updateReplica(id, patch) {
      await user();
      await updateDoc(replicaRef(id), clean(patch));
    },
    async deleteReplica(id) {
      await user();
      await deleteDoc(replicaRef(id));
    },
    async myReplicas() {
      const { uid } = await user();
      const snap = await getDocs(query(collection(db, 'replicas'), where('ownerId', '==', uid)));
      return snap.docs.map((d) => ({ ...(d.data() as Replica), id: d.id })).sort((a, b) => b.createdAt - a.createdAt);
    },

    async setSecretAnswers(id, answers) {
      await user();
      await setDoc(doc(db, 'replicas', id, 'private', 'secret'), { answers });
    },
    async getSecretAnswers(id) {
      await user();
      try {
        const snap = await getDoc(doc(db, 'replicas', id, 'private', 'secret'));
        return snap.exists() ? ((snap.data().answers as Answer[]) ?? []) : null;
      } catch {
        return null; // not allowed yet: play first
      }
    },

    async submitRun(id, run, runId) {
      const { uid } = await user();
      const docId = runId ?? uid;
      await setDoc(doc(db, 'replicas', id, 'runs', docId), clean({ ...run, createdAt: Date.now() }));
      return docId;
    },
    async listRuns(id) {
      await user();
      try {
        const snap = await getDocs(collection(db, 'replicas', id, 'runs'));
        return snap.docs.map((d) => ({ ...(d.data() as PredictionRun), id: d.id }));
      } catch {
        return [];
      }
    },
    async hasPlayed(id) {
      const { uid } = await user();
      try {
        return (await getDoc(doc(db, 'replicas', id, 'runs', uid))).exists();
      } catch {
        return false;
      }
    },

    async createVerify(id, item) {
      const { uid } = await user();
      const data = { ...item, askerId: uid, createdAt: Date.now() };
      const ref = await addDoc(collection(db, 'replicas', id, 'questions'), data);
      return { ...data, id: ref.id };
    },
    async listVerify(id) {
      await user();
      const snap = await getDocs(query(collection(db, 'replicas', id, 'questions'), orderBy('createdAt', 'desc')));
      return snap.docs.map((d) => ({ ...(d.data() as VerifyItem), id: d.id }));
    },
    async resolveVerify(id, itemId, realAnswer, match) {
      await user();
      await updateDoc(doc(db, 'replicas', id, 'questions', itemId), clean({ realAnswer, match, answeredAt: Date.now() }));
    },
  };
}
