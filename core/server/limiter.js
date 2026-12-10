import rateLimit from 'express-rate-limit';
import { AppError } from './errors.js';
import { getPublicConfig } from './config.js';

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a minute and try again.',
      },
    });
  },
});

const minuteTimestamps = [];
let dayKey = new Date().toISOString().slice(0, 10);
let dayCount = 0;

function pruneMinuteWindow(now) {
  const cutoff = now - 60 * 1000;
  while (minuteTimestamps.length > 0 && minuteTimestamps[0] <= cutoff) {
    minuteTimestamps.shift();
  }
}

function resetDayIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== dayKey) {
    dayKey = today;
    dayCount = 0;
  }
}

export function consumeGeminiBudget() {
  const { perMinute, perDay } = getPublicConfig();
  const now = Date.now();
  pruneMinuteWindow(now);
  resetDayIfNeeded();

  if (minuteTimestamps.length >= perMinute) {
    throw new AppError(
      429,
      'GEMINI_MINUTE_BUDGET_EXCEEDED',
      `Per-minute Gemini budget (${perMinute}/min) reached. Try again shortly.`
    );
  }
  if (dayCount >= perDay) {
    throw new AppError(
      429,
      'GEMINI_DAILY_BUDGET_EXCEEDED',
      `Daily Gemini budget (${perDay}/day) reached.`
    );
  }

  minuteTimestamps.push(now);
  dayCount += 1;
}

export function getGeminiBudgetStatus() {
  const { perMinute, perDay } = getPublicConfig();
  pruneMinuteWindow(Date.now());
  resetDayIfNeeded();
  return {
    perMinuteLimit: perMinute,
    perMinuteUsed: minuteTimestamps.length,
    perDayLimit: perDay,
    perDayUsed: dayCount,
  };
}
