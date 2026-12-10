import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { getPublicConfig } from './config.js';
import * as errors from './errors.js';
import * as limiter from './limiter.js';
import * as cache from './cache.js';
import * as security from './security.js';
import * as http from './http.js';
import * as docs from './docs.js';
import * as gemini from './gemini.js';
import * as analyzer from './analyzer.js';
import { loadFeatures } from './featureLoader.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

app.use('/api', limiter.apiLimiter);

app.get('/api/health', (_req, res) => {
  const { geminiKeyPresent, model, mode } = getPublicConfig();
  res.json({
    ok: true,
    geminiKeyPresent,
    model,
    mode,
  });
});

const core = {
  config: { getPublicConfig },
  errors,
  limiter,
  cache,
  security,
  http,
  docs,
  gemini,
  analyzer,
};

await loadFeatures(app, core);

const distDir = path.join(process.cwd(), 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use('/api', errors.notFoundHandler);
app.use(errors.errorHandler);

const { port, mode, model } = getPublicConfig();
if (!process.env.VERCEL) {
  app.listen(port, '127.0.0.1', () => {
    console.log(`DebugSage API listening on http://127.0.0.1:${port} (mode=${mode}, model=${model})`);
  });
}

export default app;
