// Capa de persistencia. Dos implementaciones con la misma interfaz:
//  - Firestore (sincronizado entre dispositivos) cuando hay configuración de Firebase.
//  - localStorage (solo este navegador) como respaldo / para desarrollar.
//
// Interfaz:
//   store.mode                     "firebase" | "local"
//   store.subscribe(cb)            cb({ people, checks, config }) en cada cambio
//   store.addPerson(name)
//   store.removePerson(id)
//   store.setCheck(date, personId) personId = null -> desmarcar
//   store.setStartDate(date)
//   store.setFirstPerson(id)       quién saca la basura primero desde la fecha de inicio

import { firebaseConfig } from "./firebase-config.js";
import { fmt, nextSlotOnOrAfter } from "./turns.js";

const SEED_PEOPLE = [
  { id: "andres", name: "Andrés", order: 0 },
  { id: "luiggi", name: "Luiggi", order: 1 },
];

function defaultStartDate() {
  return fmt(nextSlotOnOrAfter(new Date()));
}

// Al borrar personas quedan huecos en `order`, así que no sirve usar people.length.
function nextOrder(people) {
  return people.reduce((max, p) => Math.max(max, p.order), -1) + 1;
}

function slugId(name, existing) {
  const base =
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "persona";
  let id = base;
  let n = 2;
  while (existing.some((p) => p.id === id)) id = `${base}-${n++}`;
  return id;
}

// ---------------------------------------------------------------- local
function createLocalStore() {
  const KEY = "basura-turnos:v1";
  const listeners = new Set();

  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.people) return raw;
    } catch {}
    return { people: SEED_PEOPLE, checks: {}, config: { startDate: defaultStartDate() } };
  }
  let state = load();

  function commit() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {}
    listeners.forEach((cb) => cb(structuredClone(state)));
  }

  return {
    mode: "local",
    subscribe(cb) {
      listeners.add(cb);
      cb(structuredClone(state));
      return () => listeners.delete(cb);
    },
    async addPerson(name) {
      const id = slugId(name, state.people);
      state.people = [...state.people, { id, name, order: nextOrder(state.people) }];
      commit();
    },
    async removePerson(id) {
      state.people = state.people.filter((p) => p.id !== id);
      commit();
    },
    async setCheck(date, personId) {
      if (personId) state.checks[date] = { personId };
      else delete state.checks[date];
      commit();
    },
    async setStartDate(date) {
      state.config = { ...state.config, startDate: date };
      commit();
    },
    async setFirstPerson(id) {
      state.config = { ...state.config, firstPersonId: id };
      commit();
    },
  };
}

// ------------------------------------------------------------- firebase
async function createFirebaseStore() {
  const V = "10.12.2";
  const [{ initializeApp }, fs] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const { getFirestore, collection, doc, onSnapshot, setDoc, deleteDoc } = fs;
  const db = getFirestore(initializeApp(firebaseConfig));

  const state = { people: null, checks: null, config: null };
  const listeners = new Set();
  let seeded = false;

  function emit() {
    if (state.people === null || state.checks === null || state.config === null) return;
    const snap = structuredClone(state);
    listeners.forEach((cb) => cb(snap));
  }

  // Siembra inicial con ids fijos: idempotente aunque dos dispositivos lo hagan a la vez.
  async function seedIfEmpty() {
    if (seeded) return;
    seeded = true;
    if (state.people.length === 0) {
      await Promise.all(
        SEED_PEOPLE.map((p) => setDoc(doc(db, "people", p.id), { name: p.name, order: p.order })),
      );
    }
    if (!state.config.startDate) {
      await setDoc(doc(db, "config", "main"), { startDate: defaultStartDate() }, { merge: true });
    }
  }

  onSnapshot(collection(db, "people"), (snap) => {
    state.people = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    emit();
    if (state.config) seedIfEmpty();
  });
  onSnapshot(collection(db, "checks"), (snap) => {
    state.checks = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
    emit();
  });
  onSnapshot(doc(db, "config", "main"), (snap) => {
    state.config = snap.exists() ? snap.data() : {};
    emit();
    if (state.people) seedIfEmpty();
  });

  return {
    mode: "firebase",
    subscribe(cb) {
      listeners.add(cb);
      emit();
      return () => listeners.delete(cb);
    },
    async addPerson(name) {
      const id = slugId(name, state.people);
      await setDoc(doc(db, "people", id), { name, order: nextOrder(state.people) });
    },
    async removePerson(id) {
      await deleteDoc(doc(db, "people", id));
    },
    async setCheck(date, personId) {
      if (personId) await setDoc(doc(db, "checks", date), { personId, done: true });
      else await deleteDoc(doc(db, "checks", date));
    },
    async setStartDate(date) {
      await setDoc(doc(db, "config", "main"), { startDate: date }, { merge: true });
    },
    async setFirstPerson(id) {
      await setDoc(doc(db, "config", "main"), { firstPersonId: id }, { merge: true });
    },
  };
}

export async function createStore() {
  // `?local` fuerza el modo local: sirve para probar sin tocar los datos reales de Firestore.
  const forceLocal = new URLSearchParams(location.search).has("local");
  if (!forceLocal && firebaseConfig.apiKey && firebaseConfig.projectId) {
    try {
      return await createFirebaseStore();
    } catch (err) {
      console.error("No se pudo iniciar Firebase, usando modo local", err);
    }
  }
  return createLocalStore();
}
