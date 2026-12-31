import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

// 构建参数全部来自环境变量（.env.* 或命令行），见 README「环境变量」
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: process.env.VITE_BASE || env.VITE_BASE || '/',
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      host: true,
      // 本地联调：前端 /api/* 转发到 FastAPI（默认 http://localhost:8000）
      proxy: { '/api': { target: env.VITE_DEV_PROXY || 'http://localhost:8000', changeOrigin: true } },
    },
    build: { chunkSizeWarningLimit: 4000, sourcemap: false },
  };
});
