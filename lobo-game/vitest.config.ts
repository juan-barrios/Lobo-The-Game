/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify('test-api-key'),
    'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify('demo-lobo-the-game.firebaseapp.com'),
    'import.meta.env.VITE_FIREBASE_DATABASE_URL': JSON.stringify('http://127.0.0.1:9100?ns=demo-lobo-the-game'),
    'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify('demo-lobo-the-game'),
    'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify('000000000000'),
    'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify('1:000000000000:web:test'),
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    exclude: ['tests/rules/**', 'node_modules/**', 'dist/**'],
  },
});
