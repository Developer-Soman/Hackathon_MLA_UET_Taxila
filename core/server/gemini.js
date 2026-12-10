import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { createGenAIClient, getPublicConfig, hasGeminiKey } from './config.js';
import { consumeGeminiBudget } from './limiter.js';
import { wrap as cacheWrap } from './cache.js';
import { AppError } from './errors.js';

export { Type as SchemaType };

const TIMEOUT_MS = 25_000;
const CACHE_TTL_MS = 30 * 60 * 1000;
const DEFAULT_MAX_OUTPUT_TOKENS = 4096;

let cachedClient = null;

function getClient() {
  if (!hasGeminiKey()) return null;
  if (!cachedClient) {
    cachedClient = createGenAIClient(GoogleGenAI);
  }
  return cachedClient;
}

export function hashCacheKey(feature, payload) {
  const serialized = JSON.stringify({ feature, payload });
  return `${feature}:${crypto.createHash('sha256').update(serialized).digest('hex')}`;
}

function extractStatusCode(err) {
  return (
    err?.status ||
    err?.statusCode ||
    err?.response?.status ||
    (typeof err?.message === 'string' && /\b(429|503)\b/.test(err.message)
      ? Number(err.message.match(/\b(429|503)\b/)[1])
      : 0)
  );
}

function mapGeminiError(err) {
  if (err instanceof AppError) return err;
  const status = extractStatusCode(err);
  if (status === 429) {
    return new AppError(429, 'GEMINI_RATE_LIMIT', 'Gemini rate limit reached. Please try again shortly.');
  }
  if (status === 503) {
    return new AppError(503, 'GEMINI_UNAVAILABLE', 'Gemini service is temporarily unavailable.');
  }
  if (err?.code === 'GEMINI_TIMEOUT') {
    return new AppError(504, 'GEMINI_TIMEOUT', 'Gemini request timed out after 25s.');
  }
  return new AppError(502, 'GEMINI_ERROR', 'Gemini analysis failed.');
}

async function callModelWithTimeout(
  client,
  { model, systemInstruction, contents, responseSchema, maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS }
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  const timeoutPromise = new Promise((_, reject) => {
    controller.signal.addEventListener('abort', () => {
      const err = new Error('Timed out');
      err.code = 'GEMINI_TIMEOUT';
      reject(err);
    });
  });

  try {
    const apiPromise = client.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema,
        maxOutputTokens,
        abortSignal: controller.signal,
      },
    });

    const response = await Promise.race([apiPromise, timeoutPromise]);
    const text = response?.text;
    if (!text) {
      throw new AppError(502, 'GEMINI_EMPTY', 'Gemini returned an empty response.');
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

export async function generateJson({
  feature,
  cacheInput,
  systemInstruction,
  contents,
  responseSchema,
  maxOutputTokens = DEFAULT_MAX_OUTPUT_TOKENS,
  demoFallback,
}) {
  const cacheKey = hashCacheKey(feature, cacheInput);

  const { value, cached } = await cacheWrap(cacheKey, CACHE_TTL_MS, async () => {
    const { model, fallbackModel, mode } = getPublicConfig();

    if (mode === 'demo' || !hasGeminiKey()) {
      return {
        mode: 'demo',
        model: 'demo',
        data: typeof demoFallback === 'function' ? demoFallback() : demoFallback,
      };
    }

    const client = getClient();
    consumeGeminiBudget();

    const start = Date.now();
    let activeModel = model;
    let status = 'ok';

    try {
      const data = await callModelWithTimeout(client, {
        model: activeModel,
        systemInstruction,
        contents,
        responseSchema,
        maxOutputTokens,
      });
      console.log(
        JSON.stringify({ feature, model: activeModel, ms: Date.now() - start, status })
      );
      return { mode: 'live', model: activeModel, data };
    } catch (err) {
      const code = extractStatusCode(err);
      if ((code === 429 || code === 503) && fallbackModel) {
        console.log(
          JSON.stringify({
            feature,
            model: activeModel,
            ms: Date.now() - start,
            status: `retry_${code}`,
          })
        );
        activeModel = fallbackModel;
        const retryStart = Date.now();
        try {
          const data = await callModelWithTimeout(client, {
            model: activeModel,
            systemInstruction,
            contents,
            responseSchema,
            maxOutputTokens,
          });
          console.log(
            JSON.stringify({
              feature,
              model: activeModel,
              ms: Date.now() - retryStart,
              status: 'ok',
            })
          );
          return { mode: 'live', model: activeModel, data };
        } catch (retryErr) {
          status = `error_${extractStatusCode(retryErr) || 'failed'}`;
          console.log(
            JSON.stringify({
              feature,
              model: activeModel,
              ms: Date.now() - retryStart,
              status,
            })
          );
          throw mapGeminiError(retryErr);
        }
      }

      status = `error_${code || err?.code || 'failed'}`;
      console.log(
        JSON.stringify({ feature, model: activeModel, ms: Date.now() - start, status })
      );
      throw mapGeminiError(err);
    }
  });

  return { ...value, cached };
}
