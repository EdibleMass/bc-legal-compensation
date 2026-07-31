import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// No `define` block here on purpose. This config used to inline
// process.env.GEMINI_API_KEY into the client bundle, which meant any key placed
// in .env.local would have shipped in the public JavaScript. Nothing in this
// app calls an API, so there is no key to inline.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    hmr: process.env.DISABLE_HMR !== 'true',
  },
});
