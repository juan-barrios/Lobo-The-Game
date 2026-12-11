import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase } from "firebase/database";

/**
 * `npm run dev:emulators` starts Vite in "emulator" mode. In that mode the app talks to the local
 * Firebase Auth and Realtime Database emulators under the isolated demo project, so it runs
 * without a real Firebase project or any credentials and never touches production data.
 */
const useEmulators = import.meta.env.MODE === 'emulator';
const EMULATOR_PROJECT_ID = 'demo-lobo-the-game';
const EMULATOR_HOST = '127.0.0.1';
const AUTH_EMULATOR_PORT = 9199;
const DATABASE_EMULATOR_PORT = 9100;

const firebaseConfig = useEmulators
  ? {
      apiKey: 'demo-api-key',
      authDomain: `${EMULATOR_PROJECT_ID}.firebaseapp.com`,
      databaseURL: `http://${EMULATOR_HOST}:${DATABASE_EMULATOR_PORT}?ns=${EMULATOR_PROJECT_ID}`,
      projectId: EMULATOR_PROJECT_ID,
      messagingSenderId: '000000000000',
      appId: '1:000000000000:web:emulator',
    }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID
    };

const missingVariables = Object.entries(firebaseConfig)
  .filter(([, value]) => typeof value !== 'string' || value.trim() === '')
  .map(([key]) => key);

if (missingVariables.length > 0) {
  throw new Error(`Missing required Firebase configuration: ${missingVariables.join(', ')}. Copy .env.local.example to .env.local and provide the authorized project values, or run "npm run dev:emulators" to use the local emulators.`);
}

export const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const database = getDatabase(app);

if (useEmulators) {
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${AUTH_EMULATOR_PORT}`, { disableWarnings: true });
  connectDatabaseEmulator(database, EMULATOR_HOST, DATABASE_EMULATOR_PORT);
}
