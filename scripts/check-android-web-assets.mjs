import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const outputDir = path.resolve(process.argv[2] || 'dist-android');
assert.ok(fs.existsSync(outputDir), `Android build output does not exist: ${outputDir}`);

const files = [];
const visit = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) visit(fullPath);
    else files.push(path.relative(outputDir, fullPath).split(path.sep).join('/'));
  }
};
visit(outputDir);

const forbidden = files.filter((file) =>
  /(^|\/)(sw\.js|service-worker\.js|manifest\.webmanifest|workbox-[^/]+\.js|pwa-[^/]+\.png|apple-touch-icon\.png)$/i.test(file)
);
assert.deepEqual(forbidden, [], `Android assets must not contain PWA files: ${forbidden.join(', ')}`);

const htmlPath = path.join(outputDir, 'index.html');
assert.ok(fs.existsSync(htmlPath), 'Android WebView bundle is missing index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
assert.ok(!/<link[^>]+rel=["']manifest["']/i.test(html), 'Android index.html must not link a PWA manifest');
assert.ok(!/serviceWorker\.register|registerSW\(/i.test(html), 'Android index.html must not register a Service Worker');

console.log('Android WebView assets are isolated from PWA manifest, Service Worker and Workbox output.');
