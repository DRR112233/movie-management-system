import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// 单页构建时用：BUILD_TARGET=popup|options|visual，输出 IIFE 单文件，避免扩展内 type="module" 的 MIME 问题
const target = process.env.BUILD_TARGET as string | undefined;
const isSingle = target && ['popup', 'options', 'visual'].includes(target);

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    // IIFE 构建时移除 type="module"，否则 Chrome 扩展可能报 application/octet-stream
    isSingle
      ? {
          name: 'strip-module-type',
          transformIndexHtml(html: string) {
            return html.replace(/\s*type="module"\s*/g, ' ');
          },
        }
      : undefined,
  ].filter(Boolean),
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  build: isSingle
    ? {
        outDir: 'dist',
        emptyOutDir: process.env.CLEAN_DIST === '1',
        rollupOptions: {
          input: path.resolve(__dirname, `${target}.html`),
          output: {
            format: 'iife',
            name: target === 'popup' ? 'Popup' : target === 'options' ? 'Options' : 'Visual',
            entryFileNames: '[name].js',
            chunkFileNames: '[name].js',
            assetFileNames: '[name].[ext]',
            inlineDynamicImports: true,
          },
        },
      }
    : {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
          input: {
            popup: path.resolve(__dirname, 'popup.html'),
            options: path.resolve(__dirname, 'options.html'),
            visual: path.resolve(__dirname, 'visual.html'),
          },
          output: {
            entryFileNames: '[name].js',
            chunkFileNames: '[name]-[hash].js',
            assetFileNames: '[name]-[hash].[ext]',
          },
        },
      },
});
