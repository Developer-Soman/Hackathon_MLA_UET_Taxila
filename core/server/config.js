import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import dotenv from 'dotenv';

const PROJECT_ROOT = process.cwd();
const PROJECT_ENV_PATH = path.join(PROJECT_ROOT, '.env');
const SECRETS_ENV_PATH = path.join(
  process.env.USERPROFILE || os.homedir(),
  'DebugSageSecrets',
  'gemini.env'
);

function parseEnvFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const raw = fs.readFileSync(filePath, 'utf8');
    return dotenv.parse(raw);
  } catch {
    return {};
  }
}

const projectEnv = parseEnvFile(PROJECT_ENV_PATH);
const secretsEnv = parseEnvFile(SECRETS_ENV_PATH);

function pickValue(key, fallback = '') {
  const fromSecrets = secretsEnv[key];
  if (typeof fromSecrets === 'string' && fromSecrets.trim() !== '') {
    return fromSecrets.trim();
  }
  const fromProject = projectEnv[key];
  if (typeof fromProject === 'string' && fromProject.trim() !== '') {
    return fromProject.trim();
  }
  const fromProcess = process.env[key];
  if (typeof fromProcess === 'string' && fromProcess.trim() !== '') {
    return fromProcess.trim();
  }
  return fallback;
}

// Keep API key private to this module
const PRIVATE_GEMINI_API_KEY = pickValue('GEMINI_API_KEY', '');

const model = pickValue('GEMINI_MODEL', 'gemini-3.5-flash-lite');
const fallbackModel = pickValue('GEMINI_FALLBACK_MODEL', '');
const perMinute = Math.max(1, Number.parseInt(pickValue('GEMINI_PER_MINUTE', '6'), 10) || 6);
const perDay = Math.max(1, Number.parseInt(pickValue('GEMINI_PER_DAY', '150'), 10) || 150);
const port = Math.max(1, Number.parseInt(pickValue('PORT', '3001'), 10) || 3001);

export function hasGeminiKey() {
  return PRIVATE_GEMINI_API_KEY.length > 0;
}

export function createGenAIClient(GoogleGenAIClass) {
  if (!PRIVATE_GEMINI_API_KEY) return null;
  return new GoogleGenAIClass({ apiKey: PRIVATE_GEMINI_API_KEY });
}

export function getPublicConfig() {
  const geminiKeyPresent = hasGeminiKey();
  return {
    port,
    model,
    fallbackModel,
    perMinute,
    perDay,
    geminiKeyPresent,
    mode: geminiKeyPresent ? 'live' : 'demo',
  };
}
