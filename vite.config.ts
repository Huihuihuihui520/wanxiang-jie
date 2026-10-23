import { defineConfig } from 'vite';

// base 用相对路径：同时兼容 GitHub Pages 子路径与 Capacitor 本地加载
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
});
