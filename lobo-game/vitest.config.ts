/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
<<<<<<< HEAD
    exclude: ['tests/rules/**', 'node_modules/**', 'dist/**'],
=======
>>>>>>> origin/main
  },
});
