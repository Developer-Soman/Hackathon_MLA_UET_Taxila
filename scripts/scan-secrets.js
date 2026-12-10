import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PATTERN = new RegExp('AI' + 'za');

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  '.vite',
  'coverage',
  '_backups',
  'DebugSageSecrets',
]);

function isIgnoredFile(relPath, name) {
  if (name === '.env' || name === 'Thumbs.db') return true;
  if (name.startsWith('.env.') && name !== '.env.example') return true;
  if (name.endsWith('.env') || name.endsWith('.key') || name.endsWith('.pem') || name.endsWith('.log')) {
    return true;
  }
  if (relPath === path.join('scripts', 'scan-secrets.js')) return false;
  return false;
}

const hits = [];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT, full);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        walk(full);
      }
    } else if (entry.isFile()) {
      if (isIgnoredFile(rel, entry.name)) continue;
      try {
        const content = fs.readFileSync(full, 'utf8');
        if (PATTERN.test(content)) {
          hits.push(rel);
        }
      } catch {
        // skip unreadable binary files
      }
    }
  }
}

walk(ROOT);

if (hits.length > 0) {
  for (const file of hits) {
    console.log(file);
  }
  process.exit(1);
} else {
  console.log('No secrets found.');
}
