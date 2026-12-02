// Firebase mode: Firestore for data, anonymous Auth for identity.
//
// Firestore layout (see firestore.rules for who can read/write what):
//   replicas/{id}                  public: name, profile
//   replicas/{id}/private/secret   the person's answers (owner, or friends after they play)
//   replicas/{id}/runs/{uid}       one run per friend, plus "ai-replica"
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, getFirestore, query, setDoc, updateDoc, where } from 'firebase/firestore';

/** Firestore rejects `undefined` values. */
function clean(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function firebaseStore(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  let userPromise = null;
  const user = () =>
    (userPromise ??= new Promise((resolve, reject) => {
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

  const replicaRef = (id) => doc(db, 'replicas', id);

  return {
    mode: 'firebase',
    uid: async () => (await user()).uid,

    async createReplica(name) {
      const { uid } = await user();
      const ref = doc(collection(db, 'replicas'));
      const replica = { id: ref.id, ownerId: uid, name, status: 'draft', profile: null, createdAt: Date.now() };
      await setDoc(ref, replica);
      return ref.id;
    },
    async getReplica(id) {
      await user();
      const snap = await getDoc(replicaRef(id));
      return snap.exists() ? { ...snap.data(), id: snap.id } : null;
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
      return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => b.createdAt - a.createdAt);
    },

    async setAnswers(id, answers) {
      await user();
      await setDoc(doc(db, 'replicas', id, 'private', 'secret'), { answers });
    },
    async getAnswers(id) {
      await user();
      try {
        const snap = await getDoc(doc(db, 'replicas', id, 'private', 'secret'));
        return snap.exists() ? (snap.data().answers ?? []) : null;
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
        return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      } catch {
        return [];
      }
    },
    async playedRunId(id) {
      const { uid } = await user();
      try {
        return (await getDoc(doc(db, 'replicas', id, 'runs', uid))).exists() ? uid : null;
      } catch {
        return null;
      }
    },

    async setInsight(id, runId, insight) {
      await user();
      await updateDoc(doc(db, 'replicas', id, 'runs', runId), clean({ insight }));
    },
  };
}
