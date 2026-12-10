import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';

export async function loadFeatures(app, core) {
  const featuresDir = path.join(process.cwd(), 'features');
  if (!fs.existsSync(featuresDir)) return [];

  const entries = fs.readdirSync(featuresDir, { withFileTypes: true });
  const loaded = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const featureDir = path.join(featuresDir, entry.name);
    const manifestPath = path.join(featureDir, 'manifest.json');
    const routesPath = path.join(featureDir, 'server', 'routes.js');

    if (!fs.existsSync(manifestPath) || !fs.existsSync(routesPath)) {
      continue;
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const mod = await import(pathToFileURL(routesPath).href);
    if (typeof mod.default !== 'function') {
      throw new Error(`Feature ${entry.name} routes.js must export default function register({ router, core })`);
    }

    const router = express.Router();
    mod.default({ router, core });

    const mountPath = manifest.apiBase || `/api/${manifest.id}`;
    app.use(mountPath, router);
    loaded.push(manifest);
  }

  return loaded.sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}
