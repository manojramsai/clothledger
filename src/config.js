import fs from 'node:fs';
import path from 'node:path';
import tls from 'node:tls';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Loads additional CA certificates when SSL_CERT_FILE or NODE_EXTRA_CA_CERTS is configured
 * so Node fetch() honors system/environment trust bundles cleanly.
 */
export function configureCustomCaBundle() {
  const caPath = process.env.SSL_CERT_FILE || process.env.NODE_EXTRA_CA_CERTS;
  if (!caPath || typeof tls.setDefaultCACertificates !== 'function') return;
  try {
    if (!fs.existsSync(caPath)) return;
    const pemBundle = fs.readFileSync(caPath, 'utf8');
    if (pemBundle.includes('BEGIN CERTIFICATE')) {
      tls.setDefaultCACertificates([...tls.getCACertificates('default'), pemBundle]);
    }
  } catch {
    // Non-fatal if CA file cannot be read
  }
}

configureCustomCaBundle();

/**
 * Loads key=value pairs from .env into process.env without overriding
 * already-set environment variables.
 */
export function loadEnvFile(envPath = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadEnvFile();

export function getConfig() {
  const explicitBaseUrl = (process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || '').trim();
  const explicitProvider = (process.env.LLM_PROVIDER || '').trim().toLowerCase();

  const llmApiKey = (
    process.env.LLM_API_KEY ||
    process.env.GROQ_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.OPENAI_API_KEY ||
    ''
  ).trim();

  let provider = explicitProvider;
  if (!provider) {
    provider = 'openai-compatible';
  }

  const isGoogleKey = llmApiKey.startsWith('AQ.') || llmApiKey.startsWith('AIza');
  let llmBaseUrl = explicitBaseUrl.replace(/\/+$/, '');
  if (!llmBaseUrl) {
    if (provider === 'vertex-express') {
      llmBaseUrl = 'https://aiplatform.googleapis.com/v1/publishers/google/models';
    } else if (isGoogleKey) {
      llmBaseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai';
    } else {
      llmBaseUrl = 'https://api.groq.com/openai/v1';
    }
  }

  let defaultModel = 'openai/gpt-oss-120b';
  let defaultFallbackModel = 'qwen/qwen3-32b';
  if (provider === 'vertex-express' || llmBaseUrl.includes('googleapis.com')) {
    defaultModel = 'gemini-3.5-flash-lite';
    defaultFallbackModel = 'gemini-flash-latest';
  }

  const hindsightUrl = (process.env.HINDSIGHT_API_URL || '').trim().replace(/\/+$/, '');
  const hindsightApiKey = (process.env.HINDSIGHT_API_KEY || '').trim();

  return {
    port: Number(process.env.PORT || 3000),
    hindsight: {
      apiUrl: hindsightUrl,
      apiKey: hindsightApiKey,
      bankPrefix: (process.env.HINDSIGHT_BANK_PREFIX || 'clothledger').trim(),
      timeoutMs: Number(process.env.HINDSIGHT_TIMEOUT_MS || 15000),
      retainTimeoutMs: Number(process.env.HINDSIGHT_RETAIN_TIMEOUT_MS || 45000),
      enabled: Boolean(hindsightUrl)
    },
    llm: {
      provider,
      baseUrl: llmBaseUrl,
      apiKey: llmApiKey,
      model: (process.env.LLM_MODEL || defaultModel).trim(),
      fallbackModel: (process.env.LLM_FALLBACK_MODEL || defaultFallbackModel).trim(),
      timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 25000),
      enabled: Boolean(llmApiKey)
    }
  };
}
