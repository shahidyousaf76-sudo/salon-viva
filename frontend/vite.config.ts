import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The backend allows http://localhost:3000, and /api is forwarded to it while developing
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    strictPort: true,
    proxy: { '/api': 'http://localhost:4000' },
  },
  preview: { port: 3000 },
});
