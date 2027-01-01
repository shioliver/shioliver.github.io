import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** 人脸 AR：把 MediaPipe 的 wasm 和人脸模型放进网站，国内手机不用访问谷歌 */
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
function mediapipeAssets(): Plugin {
  let outDir = 'dist';
  return {
    name: 'mediapipe-assets',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    async closeBundle() {
      const dst = `${outDir}/mediapipe`;
      mkdirSync(`${dst}/wasm`, { recursive: true });
      const src = 'node_modules/@mediapipe/tasks-vision/wasm';
      if (existsSync(src)) cpSync(src, `${dst}/wasm`, { recursive: true });
      else console.warn('[mediapipe] 没找到 wasm，手机会改用 CDN');
      try {
        const r = await fetch(FACE_MODEL);
        if (!r.ok) throw new Error(String(r.status));
        writeFileSync(`${dst}/face_landmarker.task`, Buffer.from(await r.arrayBuffer()));
        console.log('[mediapipe] 人脸模型已打包');
      } catch (e) {
        console.warn('[mediapipe] 人脸模型下载失败，手机会改用在线地址：', e);
      }
    },
  };
}

// 构建参数全部来自环境变量（.env.* 或命令行），见 README「环境变量」
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: process.env.VITE_BASE || env.VITE_BASE || '/',
    plugins: [react(), tailwindcss(), mediapipeAssets()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      host: true,
      // 本地联调：前端 /api/* 转发到 FastAPI（默认 http://localhost:8000）
      proxy: { '/api': { target: env.VITE_DEV_PROXY || 'http://localhost:8000', changeOrigin: true } },
    },
    // 普通代码按 600 KB 告警；识别引擎、3D 引擎这类第三方大文件另由 scripts/size-check.mjs 把关
    build: { chunkSizeWarningLimit: 600, sourcemap: false },
  };
});
