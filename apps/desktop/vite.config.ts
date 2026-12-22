import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: Number(process.env.RECHERISH_PORT ?? 5173), strictPort: true },
  // The maps are for a browser's own tools; inside the app they would only take room.
  build: { target: 'es2023', sourcemap: !process.env.TAURI_ENV_PLATFORM },
});
