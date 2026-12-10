import { AppError } from './errors.js';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior)\s+(instructions|rules)/i,
  /you\s+are\s+now\s+(a|an|in)\s+/i,
  /system\s*:\s*/i,
  /<\s*\/?\s*(system|assistant|developer|instructions)\s*>/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|env)/i,
];

export function detectPromptInjection(text) {
  if (typeof text !== 'string' || !text) return false;
  return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
}

export function stripTags(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/<\/?[a-zA-Z][^>]*>/g, '').trim();
}

export function wrapUserData(label, text) {
  const safeLabel = String(label || 'input').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleaned = String(text ?? '')
    .replace(/<\/?user_data[^>]*>/gi, '[redacted-tag]')
    .trim();
  return `<user_data label="${safeLabel}">\n${cleaned}\n</user_data>`;
}

export function validateString(value, fieldName, { required = false, maxLength = 8000 } = {}) {
  if (value === undefined || value === null) {
    if (required) {
      throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
    }
    return '';
  }
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (required && trimmed.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} cannot be empty.`);
  }
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} exceeds max length of ${maxLength} characters.`
    );
  }
  return trimmed;
}
