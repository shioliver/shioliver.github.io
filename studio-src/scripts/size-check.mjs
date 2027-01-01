// 打包体积检查：首屏主文件或手机导览页超过上限就报错（防止以后又悄悄变大）
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const dir = 'dist/assets';
const LIMITS = [
  // [文件名开头, 压缩后上限 KB, 说明]
  ['index-', 180, '首屏主文件'],
  ['GuidePage-', 60, '手机导览页'],
  ['WorkbenchPage-', 40, '工作台'],
];
const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
let fail = 0;
for (const [prefix, kb, name] of LIMITS) {
  const hits = files.filter((f) => f.startsWith(prefix));
  if (!hits.length) continue;
  const size = Math.max(...hits.map((f) => gzipSync(readFileSync(join(dir, f))).length)) / 1024;
  const ok = size <= kb;
  if (!ok) fail++;
  console.log(`${ok ? 'OK ' : 'FAIL'} ${name}：压缩后 ${size.toFixed(1)} KB（上限 ${kb} KB）`);
}
const total = files.reduce((n, f) => n + statSync(join(dir, f)).size, 0) / 1024;
console.log(`全部 JS 合计（未压缩）：${total.toFixed(0)} KB`);
process.exit(fail ? 1 : 0);
