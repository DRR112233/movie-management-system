import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

function runVite(buildTarget, cleanDist = '0') {
  const r = spawnSync('npx', ['vite', 'build'], {
    cwd: root,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, BUILD_TARGET: buildTarget, CLEAN_DIST: cleanDist },
  });
  if (r.status !== 0) throw new Error(`Vite build failed for ${buildTarget}`);
}

// 先清空 dist，再分别打包三页（IIFE 单文件，避免扩展内 module MIME 问题）
if (fs.existsSync(dist)) {
  fs.rmSync(dist, { recursive: true });
}
fs.mkdirSync(dist, { recursive: true });

runVite('popup', '1');
runVite('options', '0');
runVite('visual', '0');

// 复制扩展必要文件
const copy = (name) => {
  const src = path.join(root, name);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(dist, name));
    console.log('Copied:', name);
  }
};
['manifest.json', 'background.js', 'content_script.js', 'demo-data.json', 'tmdb.js', 'llm-meta.js'].forEach(copy);
console.log('Extension build done. Load the "dist" folder in chrome://extensions/');
