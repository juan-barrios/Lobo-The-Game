import { vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// --- In-Memory Database Mock ---
<<<<<<< HEAD
type MockSnapshot = {
  val: () => unknown;
  exists: () => boolean;
  key: string | null;
};
type MockListener = (snapshot: MockSnapshot) => void;

const mockDbData: Record<string, unknown> = {};
const mockListeners: Record<string, MockListener[]> = {};
=======
const mockDbData: Record<string, any> = {};
const mockListeners: Record<string, Function[]> = {};
>>>>>>> origin/main

// Helper to access nested data
const getDataAt = (path: string) => {
  const cleanPath = path.replace(/^\/+|\/+$/g, '');
  if (!cleanPath) return mockDbData;

  const parts = cleanPath.split('/');
<<<<<<< HEAD
  let current: unknown = mockDbData;
  for (const part of parts) {
    if (typeof current !== 'object' || current === null) return null;
    current = (current as Record<string, unknown>)[part];
=======
  let current = mockDbData;
  for (const part of parts) {
    if (current === undefined || current === null) return null;
    current = current[part];
>>>>>>> origin/main
  }
  return current;
};

// Helper to set nested data
<<<<<<< HEAD
const setDataAt = (path: string, value: unknown) => {
=======
const setDataAt = (path: string, value: any) => {
>>>>>>> origin/main
  const cleanPath = path.replace(/^\/+|\/+$/g, '');

  // Handle root
  if (!cleanPath) {
    Object.keys(mockDbData).forEach(k => delete mockDbData[k]);
    if (value) Object.assign(mockDbData, value);
    triggerListeners(cleanPath);
    return;
  }

  const parts = cleanPath.split('/');
<<<<<<< HEAD
  let current: Record<string, unknown> = mockDbData;
=======
  let current = mockDbData;
>>>>>>> origin/main

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (!current[part] || typeof current[part] !== 'object') current[part] = {};
<<<<<<< HEAD
    current = current[part] as Record<string, unknown>;
=======
    current = current[part];
>>>>>>> origin/main
  }

  const lastPart = parts[parts.length - 1];
  if (value === null || value === undefined) {
    delete current[lastPart];
  } else {
    current[lastPart] = value;
  }

  triggerListeners(cleanPath);
};

const triggerListeners = (changedPath: string) => {
    // Notify listeners
    Object.keys(mockListeners).forEach(listenerPath => {
        const cleanListener = listenerPath.replace(/^\/+|\/+$/g, '');
        const cleanChanged = changedPath.replace(/^\/+|\/+$/g, '');

        // Match logic:
        // 1. Exact match
        // 2. Child changed: listener="rooms/123", changed="rooms/123/status"
        // 3. Parent changed: listener="rooms/123/status", changed="rooms/123"

        if (cleanListener === cleanChanged ||
            cleanChanged.startsWith(cleanListener + '/') ||
            cleanListener.startsWith(cleanChanged + '/')) {

            const data = getDataAt(cleanListener);

            // console.log(`[MOCK DB] Triggering listener at ${listenerPath} because ${changedPath} changed. Data:`, JSON.stringify(data));

            // Firebase onValue callback signature: (snapshot)
            // Snapshot has val(), exists(), key
            mockListeners[listenerPath].forEach(cb => cb({
                val: () => data,
                exists: () => data !== null && data !== undefined,
                key: cleanListener.split('/').pop() || null
            }));
        }
    });
};

// --- Mock Firebase SDKs ---
vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(),
  getApp: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
<<<<<<< HEAD
  getAuth: vi.fn(() => ({ currentUser: { uid: 'test-anonymous-uid', isAnonymous: true } })),
  onAuthStateChanged: vi.fn((_auth, callback) => {
    callback({ uid: 'test-anonymous-uid', isAnonymous: true });
    return vi.fn();
  }),
  signInAnonymously: vi.fn(async () => ({ user: { uid: 'test-anonymous-uid', isAnonymous: true } })),
=======
  getAuth: vi.fn(() => ({})),
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({})),
}));

vi.mock('firebase/storage', () => ({
  getStorage: vi.fn(() => ({})),
>>>>>>> origin/main
}));

vi.mock('firebase/database', () => {
  return {
    getDatabase: vi.fn(() => ({})),
    ref: vi.fn((_db, path) => path || '/'),

    set: vi.fn(async (ref, value) => {
      // console.log(`[MOCK DB SET] ${ref}`, JSON.stringify(value).substring(0, 50));
      setDataAt(ref, value);
      return Promise.resolve();
    }),

    get: vi.fn(async (ref) => {
      const data = getDataAt(ref);
      return {
        val: () => data,
        exists: () => data !== null && data !== undefined
      };
    }),

    update: vi.fn(async (ref, values) => {
      // console.log(`[MOCK DB UPDATE] ${ref}`, JSON.stringify(values).substring(0, 50));
      const basePath = ref === '/' ? '' : ref;
      Object.entries(values).forEach(([key, val]) => {
          const fullPath = basePath ? `${basePath}/${key}` : key;
          setDataAt(fullPath, val);
      });
      return Promise.resolve();
    }),

    push: vi.fn((ref) => {
        const newId = 'mock-id-' + Math.random().toString(36).substr(2, 9);
        const basePath = ref === '/' ? '' : ref;
        const newPath = basePath ? `${basePath}/${newId}` : newId;
        // console.log(`[MOCK DB PUSH] ${ref} -> ${newId}`);
        return {
            key: newId,
            path: newPath
        };
    }),

    onValue: vi.fn((ref, callback) => {
        // console.log(`[MOCK DB LISTEN] ${ref}`);
        if (!mockListeners[ref]) {
            mockListeners[ref] = [];
        }
        mockListeners[ref].push(callback);

        // Initial trigger
<<<<<<< HEAD
        const data = ref === '.info/connected' ? true : getDataAt(ref);
=======
        const data = getDataAt(ref);
>>>>>>> origin/main
        callback({
            val: () => data,
            exists: () => data !== null && data !== undefined,
            key: ref.split('/').pop() || null
        });

        return () => {
            mockListeners[ref] = mockListeners[ref].filter(cb => cb !== callback);
        };
    }),

    remove: vi.fn(async (ref) => {
        setDataAt(ref, null);
        return Promise.resolve();
<<<<<<< HEAD
    }),

    runTransaction: vi.fn(async (targetRef, updater) => {
      const current = getDataAt(targetRef);
      const next = updater(current === undefined ? null : current);
      if (next === undefined) {
        return {
          committed: false,
          snapshot: { val: () => current, exists: () => current !== null && current !== undefined },
        };
      }
      setDataAt(targetRef, next);
      return {
        committed: true,
        snapshot: { val: () => next, exists: () => next !== null && next !== undefined },
      };
    }),

    serverTimestamp: vi.fn(() => Date.now()),

    onDisconnect: vi.fn(() => ({
      set: vi.fn(async () => undefined),
      update: vi.fn(async () => undefined),
      remove: vi.fn(async () => undefined),
      cancel: vi.fn(async () => undefined),
    })),
=======
    })
>>>>>>> origin/main
  };
});

// Mock Session Storage
const sessionStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = value.toString(); },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; }
  };
})();

Object.defineProperty(window, 'sessionStorage', { value: sessionStorageMock });

// Reset DB before each test
beforeEach(() => {
    Object.keys(mockDbData).forEach(k => delete mockDbData[k]);
    Object.keys(mockListeners).forEach(k => delete mockListeners[k]);
    sessionStorage.clear();
});
