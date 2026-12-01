import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync('src/services/storageManager.ts', 'utf8');

assert.ok(
  source.includes('getDirectoryHandle: (name: string, options?: { create?: boolean })'),
  'Directory handles must support creating nested project folders'
);
assert.ok(
  source.includes('(f.relativePath || f.name).replace(/\\\\/g, \'/\')'),
  'Export must preserve the imported relative path'
);
assert.ok(
  source.includes('targetDirectory.getDirectoryHandle(directoryName, { create: true })'),
  'Export must recreate each nested directory'
);
assert.ok(
  source.includes('segments[segments.length - 1] !== f.name'),
  'Export must ensure the relative path ends at the displayed file name'
);
assert.ok(
  !source.includes('handle.getFileHandle(f.name, { create: true })'),
  'Export must not flatten all imported files into the project root'
);
assert.ok(
  source.includes('await writable.abort?.()'),
  'Failed writes must abort the pending file write when supported'
);
assert.ok(
  source.includes("if (!handle.requestPermission)"),
  'Writes must fail closed when permission is denied and cannot be re-requested'
);

console.log('Storage manager path-preservation checks passed.');
