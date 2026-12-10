import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const FEATURES_DIR = path.join(ROOT, 'features');
const REQUIRED_FIELDS = ['id', 'name', 'description', 'route', 'apiBase', 'order'];
const DISALLOWED_IMPORTS = ['@google/genai', 'dotenv', 'node:http', 'node:https'];

let errors = 0;

function fail(msg) {
  console.error(`FAIL: ${msg}`);
  errors += 1;
}

if (!fs.existsSync(FEATURES_DIR)) {
  fail('features/ directory is missing.');
} else {
  const dirs = fs.readdirSync(FEATURES_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
  if (dirs.length === 0) {
    fail('No features found.');
  }

  for (const dir of dirs) {
    const fPath = path.join(FEATURES_DIR, dir.name);
    const manifestPath = path.join(fPath, 'manifest.json');
    const routesPath = path.join(fPath, 'server', 'routes.js');
    const pagePath = path.join(fPath, 'client', 'Page.jsx');

    if (!fs.existsSync(manifestPath)) {
      fail(`${dir.name}: missing manifest.json`);
      continue;
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    for (const field of REQUIRED_FIELDS) {
      if (manifest[field] === undefined || manifest[field] === '') {
        fail(`${dir.name}: manifest.json missing "${field}"`);
      }
    }

    if (!fs.existsSync(routesPath)) {
      fail(`${dir.name}: missing server/routes.js`);
    } else {
      const routeSrc = fs.readFileSync(routesPath, 'utf8');
      for (const bad of DISALLOWED_IMPORTS) {
        if (routeSrc.includes(bad)) {
          fail(`${dir.name}: server/routes.js must not import "${bad}" directly; use core.`);
        }
      }
      const mod = await import(pathToFileURL(routesPath).href);
      if (typeof mod.default !== 'function') {
        fail(`${dir.name}: server/routes.js must default-export register({ router, core }).`);
      }
    }

    if (!fs.existsSync(pagePath)) {
      fail(`${dir.name}: missing client/Page.jsx`);
    }
  }
}

if (errors > 0) {
  process.exit(1);
}
console.log('Feature check passed.');
