import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT_DIR } from '../config.js';
import { ConcurrencyLimiter, retryTransient } from '../utils/asyncControl.js';

const DEFAULT_RUNTIME_MEMORY_PATH = path.join(ROOT_DIR, 'data', 'runtime-memory.json');

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
  'where', 'will', 'would', 'should', 'could', 'about', 'into', 'your', 'our',
  'shop', 'order', 'cloth', 'they', 'them', 'their', 'need', 'want', 'please'
]);

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\-/]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function classifyMemoryType(content, metadata = {}) {
  if (metadata?.type) return metadata.type;
  const lower = String(content || '').toLowerCase();
  if (lower.includes('credit') || lower.includes('invoice') || lower.includes('limit') || lower.includes('payment')) {
    return 'credit_policy';
  }
  if (lower.includes('substit') || lower.includes('reject') || lower.includes('never') || lower.includes('prefer') || lower.includes('gsm')) {
    return 'preference';
  }
  if (lower.includes('exception') || lower.includes('stockout') || lower.includes('shortage') || lower.includes('return') || lower.includes('mismatch')) {
    return 'exception_resolution';
  }
  if (lower.includes('deliver') || lower.includes('dock') || lower.includes('tuesday') || lower.includes('thursday') || lower.includes('window')) {
    return 'delivery_constraint';
  }
  return 'order_outcome';
}

function stringifyMetadata(meta = {}) {
  const out = {};
  for (const [k, v] of Object.entries(meta || {})) {
    if (v === null || v === undefined) continue;
    out[k] = typeof v === 'string' ? v : String(v);
  }
  return out;
}

/**
 * Hindsight REST client with automatic local memory-bank fallback and mirror
 * so ClothLedger runs seamlessly both against live Hindsight Cloud/Docker and offline.
 */
export class HindsightClient {
  constructor(config, fetchImpl = globalThis.fetch, options = {}) {
    this.config = config;
    this.fetch = fetchImpl;
    this.memoryPath =
      options.memoryPath !== undefined
        ? options.memoryPath
        : config.hindsight?.memoryPath !== undefined
          ? config.hindsight.memoryPath
          : DEFAULT_RUNTIME_MEMORY_PATH;
    this.limiter = new ConcurrencyLimiter(
      options.maxConcurrent || config.hindsight?.maxConcurrent || 4
    );
    this.banks = new Map();
    this.initializedBanks = new Set();
    this.reflectCache = new Map();
    this._saveDirty = false;
    this._savePromise = null;
    this.apiCalls = { config: 0, retain: 0, recall: 0, reflect: 0 };
    this.lastStatus = {
      configured: Boolean(config.hindsight?.apiUrl),
      mode: config.hindsight?.apiUrl ? 'live-hindsight' : 'local-fallback',
      lastHttpStatus: null,
      authError: false,
      creditsExhausted: false,
      lastError: null,
      lastCheckedAt: null
    };
    this._loadLocalStore();
  }

  getBankId(shopId) {
    const prefix = this.config.hindsight?.bankPrefix || 'clothledger';
    return `${prefix}-${shopId}`;
  }

  _headers() {
    const headers = { 'Content-Type': 'application/json' };
    if (this.config.hindsight?.apiKey) {
      headers.Authorization = `Bearer ${this.config.hindsight.apiKey}`;
    }
    return headers;
  }

  _loadLocalStore() {
    if (!this.memoryPath) return;
    try {
      if (fs.existsSync(this.memoryPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.memoryPath, 'utf8'));
        for (const [bankId, items] of Object.entries(parsed.banks || {})) {
          this.banks.set(bankId, Array.isArray(items) ? items : []);
        }
      }
    } catch {
      this.banks = new Map();
    }
  }

  _saveLocalStore() {
    if (!this.memoryPath) return;
    this._saveDirty = true;
    if (this._savePromise) return;
    this._savePromise = this._drainSaves();
  }

  async _drainSaves() {
    while (this._saveDirty && this.memoryPath) {
      this._saveDirty = false;
      const tmpPath = `${this.memoryPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      try {
        await fs.promises.mkdir(path.dirname(this.memoryPath), { recursive: true });
        const banksObj = Object.fromEntries(this.banks.entries());
        await fs.promises.writeFile(
          tmpPath,
          JSON.stringify({ updatedAt: new Date().toISOString(), banks: banksObj }, null, 2),
          'utf8'
        );
        await fs.promises.rename(tmpPath, this.memoryPath);
      } catch {
        try {
          await fs.promises.unlink(tmpPath);
        } catch {
          // Ignore cleanup error
        }
      }
    }
    this._savePromise = null;
  }

  async flush() {
    if (this._savePromise) {
      await this._savePromise;
    }
  }

  _saveToLocalBank(bankId, content, metadata = {}, timestamp = new Date().toISOString()) {
    const existing = this.banks.get(bankId) || [];
    const normalized = content.trim();
    const dedup = existing.find((m) => m.text === normalized);
    if (dedup) {
      dedup.timestamp = timestamp;
      dedup.metadata = { ...dedup.metadata, ...metadata };
      this._saveLocalStore();
      return dedup;
    }

    const item = {
      id: `mem_${crypto.randomBytes(6).toString('hex')}`,
      bankId,
      type: classifyMemoryType(normalized, metadata),
      text: normalized,
      metadata,
      timestamp
    };
    existing.push(item);
    this.banks.set(bankId, existing);
    this._saveLocalStore();
    return item;
  }

  clearLocalBank(shopId) {
    const bankId = this.getBankId(shopId);
    this.banks.set(bankId, []);
    this.reflectCache.delete(bankId);
    this._saveLocalStore();
    return { bankId, cleared: true };
  }

  getCachedReflection(shopId) {
    return this.reflectCache.get(this.getBankId(shopId)) || null;
  }

  getLocalMemories(shopId) {
    const bankId = this.getBankId(shopId);
    return [...(this.banks.get(bankId) || [])].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  _recordSuccess(httpStatus = 200) {
    this.lastStatus = {
      configured: true,
      mode: 'live-hindsight',
      lastHttpStatus: httpStatus,
      authError: false,
      creditsExhausted: false,
      lastError: null,
      lastCheckedAt: new Date().toISOString()
    };
  }

  _recordFailure(err) {
    const status = err?.status || null;
    this.lastStatus = {
      configured: true,
      mode: 'local-fallback',
      lastHttpStatus: status,
      authError: status === 401 || status === 403,
      creditsExhausted: status === 402,
      lastError: err?.name === 'AbortError' ? 'Hindsight request timed out' : (status ? `Hindsight request failed (HTTP ${status})` : 'Hindsight request failed'),
      lastCheckedAt: new Date().toISOString()
    };
  }

  async _requestHindsight(method, endpointPath, body = null, timeoutOverrideMs = null) {
    const baseUrl = this.config.hindsight?.apiUrl;
    if (!baseUrl) {
      throw new Error('HINDSIGHT_API_URL is not configured');
    }
    const url = `${baseUrl}${endpointPath}`;
    return this.limiter.run(() =>
      retryTransient(async () => {
        const controller = new AbortController();
        const timer = setTimeout(
          () => controller.abort(),
          timeoutOverrideMs || this.config.hindsight?.timeoutMs || 15000
        );

        try {
          const init = {
            method,
            headers: this._headers(),
            signal: controller.signal
          };
          if (body !== null && method !== 'GET' && method !== 'DELETE') {
            init.body = JSON.stringify(body);
          }
          const res = await this.fetch(url, init);
          if (!res.ok) {
            await res.text().catch(() => '');
            const err = new Error(`Hindsight request failed (HTTP ${res.status})`);
            err.status = res.status;
            throw err;
          }
          const data = await res.json().catch(() => ({}));
          this._recordSuccess(res.status);
          return { data, url, status: res.status };
        } finally {
          clearTimeout(timer);
        }
      })
    );
  }

  async _postHindsight(endpointPath, body, timeoutOverrideMs = null) {
    return this._requestHindsight('POST', endpointPath, body, timeoutOverrideMs);
  }

  /**
   * Initialize a shop's Hindsight bank with domain mission & background context.
   * Uses PUT /v1/default/banks/{bank_id} (CreateBankRequest) and caches per session.
   */
  async ensureBank(shop) {
    const bankId = this.getBankId(shop.id);
    if (!this.config.hindsight?.apiUrl || this.initializedBanks.has(bankId)) {
      return { ok: true, bankId, cached: true };
    }

    const createBankPayload = {
      name: `${shop.name} (${shop.city})`,
      retain_mission:
        'Extract durable B2B textile wholesale facts: approved and rejected SKUs, GSM tolerances, dye-lot or shrinkage issues, credit split-release policies, and receiving dock delivery constraints.',
      reflect_mission: `You are the wholesale memory bank for ${shop.name} (${shop.city}), buyer ${shop.owner}, terms ${shop.paymentTerms}, credit limit INR ${shop.creditLimit}. Synthesize active fabric substitution rules, credit handling, and delivery constraints.`,
      disposition_skepticism: 3,
      disposition_literalism: 4,
      disposition_empathy: 3
    };

    try {
      this.apiCalls.config += 1;
      await this._requestHindsight(
        'PUT',
        `/v1/default/banks/${encodeURIComponent(bankId)}`,
        createBankPayload
      );
      this.initializedBanks.add(bankId);
      return { ok: true, bankId, mode: 'live-hindsight' };
    } catch (err) {
      this._recordFailure(err);
      return { ok: false, bankId, error: err.message };
    }
  }

  /**
   * Clears local memories and reports whether configured remote Hindsight memory also cleared.
   */
  async clearBank(shopId) {
    const res = this.clearLocalBank(shopId);
    if (this.config.hindsight?.apiUrl) {
      try {
        await this._requestHindsight(
          'DELETE',
          `/v1/default/banks/${encodeURIComponent(res.bankId)}/memories`
        );
        return { ...res, remoteCleared: true };
      } catch {
        return { ...res, remoteCleared: false };
      }
    }
    return { ...res, remoteCleared: null };
  }

  /**
   * Retain an order outcome, preference, or exception resolution into Hindsight.
   */
  async retain(shopId, content, metadata = {}) {
    const res = await this.retainBatch(shopId, [{ content, metadata }]);
    return {
      ...res,
      memory: res.memories[0]
    };
  }

  /**
   * Batch retain multiple items into a shop bank in a single API call to conserve credits.
   */
  async retainBatch(shopId, rawItems = []) {
    const bankId = this.getBankId(shopId);
    const startedAt = Date.now();
    const memories = [];
    const apiItems = [];

    for (const raw of rawItems) {
      const content = String(raw.content || '').trim();
      if (!content) continue;
      const metadata = raw.metadata || {};
      const timestamp = raw.timestamp || metadata.timestamp || new Date().toISOString();
      const localRecord = this._saveToLocalBank(bankId, content, metadata, timestamp);
      memories.push(localRecord);
      apiItems.push({
        content,
        metadata: stringifyMetadata({ ...metadata, shop_id: shopId, domain: 'clothledger' }),
        timestamp
      });
    }

    this.reflectCache.delete(bankId);

    if (!this.config.hindsight?.apiUrl || apiItems.length === 0) {
      return {
        ok: true,
        mode: 'local-fallback',
        bankId,
        endpoint: 'local://retain',
        latencyMs: Date.now() - startedAt,
        memories
      };
    }

    try {
      this.apiCalls.retain += 1;
      const retainTimeout = this.config.hindsight?.retainTimeoutMs || 45000;
      let result;
      try {
        result = await this._postHindsight(
          `/v1/default/banks/${encodeURIComponent(bankId)}/memories`,
          { items: apiItems, async: false },
          retainTimeout
        );
      } catch (err) {
        if (err.status === 404 && apiItems.length === 1) {
          result = await this._postHindsight(
            `/v1/default/banks/${encodeURIComponent(bankId)}/memories/retain`,
            apiItems[0],
            retainTimeout
          );
        } else {
          throw err;
        }
      }

      return {
        ok: true,
        mode: 'live-hindsight',
        bankId,
        endpoint: result.url,
        latencyMs: Date.now() - startedAt,
        memories,
        remote: result.data
      };
    } catch (err) {
      this._recordFailure(err);
      return {
        ok: true,
        mode: 'local-fallback',
        fallbackReason: err.name === 'AbortError' ? 'Hindsight request timed out' : (err.status ? `Hindsight request failed (HTTP ${err.status})` : 'Hindsight request failed'),
        bankId,
        endpoint: 'local://retain',
        latencyMs: Date.now() - startedAt,
        memories
      };
    }
  }

  /**
   * Recall relevant memories for a shop query.
   */
  async recall(shopId, query, options = {}) {
    const bankId = this.getBankId(shopId);
    const limit = options.limit || 8;
    const startedAt = Date.now();

    if (this.config.hindsight?.apiUrl && !options.forceLocal) {
      try {
        this.apiCalls.recall += 1;
        const { data, url } = await this._postHindsight(
          `/v1/default/banks/${encodeURIComponent(bankId)}/memories/recall`,
          {
            query,
            max_tokens: options.maxTokens || 1600
          }
        );

        const rawResults = Array.isArray(data.results)
          ? data.results
          : Array.isArray(data.memories)
            ? data.memories
            : [];

        const normalized = rawResults.slice(0, limit).map((item, idx) => {
          const rawScore = item.scores?.final ?? item.score;
          return {
            id: item.id || `remote_${idx}`,
            type: item.type || item.category || classifyMemoryType(item.text || item.content),
            text: item.text || item.content || '',
            score: typeof rawScore === 'number' ? Number(rawScore.toFixed(3)) : Number((0.95 - idx * 0.05).toFixed(3)),
            timestamp: item.timestamp || item.occurred_start || item.mentioned_at || new Date().toISOString(),
            metadata: item.metadata || item.context || {}
          };
        });

        const localMirror = normalized.length === 0 ? this._localRecall(bankId, query, limit) : [];
        const finalResults = normalized.length > 0 ? normalized : localMirror;

        return {
          ok: true,
          mode: 'live-hindsight',
          supplementedFromLocalMirror: normalized.length === 0 && localMirror.length > 0,
          bankId,
          endpoint: url,
          latencyMs: Date.now() - startedAt,
          results: finalResults
        };
      } catch (err) {
        this._recordFailure(err);
      }
    }

    const localResults = this._localRecall(bankId, query, limit);
    return {
      ok: true,
      mode: 'local-fallback',
      fallbackReason: this.lastStatus.lastError || undefined,
      bankId,
      endpoint: 'local://recall',
      latencyMs: Date.now() - startedAt,
      results: localResults
    };
  }

  _localRecall(bankId, query, limit = 8) {
    const items = this.banks.get(bankId) || [];
    if (items.length === 0) return [];

    const queryTokens = tokenize(query);
    const upperQuery = String(query || '').toUpperCase();
    const skuMatches = upperQuery.match(/\b[A-Z]{2,5}-\d{3,4}(?:-[A-Z0-9]+)?\b/g) || [];
    const now = Date.now();

    const scored = items.map((item) => {
      const textLower = item.text.toLowerCase();
      const textTokens = new Set(tokenize(item.text));
      let overlap = 0;
      for (const qt of queryTokens) {
        if (textTokens.has(qt)) overlap += 1;
        else if (textLower.includes(qt)) overlap += 0.5;
      }

      let skuBonus = 0;
      for (const sku of skuMatches) {
        if (item.text.toUpperCase().includes(sku)) skuBonus += 0.35;
      }

      const typePriority =
        item.type === 'preference' || item.type === 'credit_policy' || item.type === 'exception_resolution'
          ? 0.12
          : 0.05;

      const ageHours = Math.max(0, (now - new Date(item.timestamp).getTime()) / 3600000);
      const recencyScore = Math.max(0, 0.15 - Math.min(0.15, ageHours / 2000));

      const lexicalScore = queryTokens.length > 0 ? Math.min(0.75, overlap / Math.max(2, queryTokens.length * 0.6)) : 0.35;
      const score = Number(Math.min(0.99, Math.max(0.18, lexicalScore + skuBonus + typePriority + recencyScore)).toFixed(3));

      return { ...item, score };
    });

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  /**
   * Reflect on a shop's accumulated memory bank to synthesize actionable guidance.
   */
  async reflect(shopId, query, options = {}) {
    const bankId = this.getBankId(shopId);
    const startedAt = Date.now();

    if (this.config.hindsight?.apiUrl && !options.forceLocal) {
      try {
        this.apiCalls.reflect += 1;
        const { data, url } = await this._postHindsight(
          `/v1/default/banks/${encodeURIComponent(bankId)}/reflect`,
          {
            query,
            budget: options.budget || 'low'
          },
          Math.max(25000, this.config.hindsight?.timeoutMs || 25000)
        );

        const memories = data.based_on?.memories || data.citations || [];
        const localMirror = this._localRecall(bankId, query, 8);
        const liveSaysEmpty =
          !data.text ||
          (memories.length === 0 &&
            localMirror.length > 0 &&
            /don't have|no information|no memories|cannot find|no relevant/i.test(data.text));

        if (!liveSaysEmpty) {
          const res = {
            ok: true,
            mode: 'live-hindsight',
            bankId,
            endpoint: url,
            latencyMs: Date.now() - startedAt,
            text: data.text || '',
            basedOn: memories.map((m, idx) => ({
              id: m.id || `cite_${idx}`,
              type: m.type || classifyMemoryType(m.text),
              text: m.text || ''
            })),
            usage: data.usage || null
          };
          this.reflectCache.set(bankId, res);
          return res;
        }
      } catch (err) {
        this._recordFailure(err);
      }
    }

    const recalled = this._localRecall(bankId, query, 8);
    if (recalled.length === 0) {
      const cold = {
        ok: true,
        mode: 'local-fallback',
        bankId,
        endpoint: 'local://reflect',
        latencyMs: Date.now() - startedAt,
        text: 'Cold-start memory bank: No historical order outcomes, substitution preferences, or exception resolutions retained yet for this shop. Confirm fabric specs, substitute approval, credit terms, and delivery slot explicitly.',
        basedOn: []
      };
      this.reflectCache.set(bankId, cold);
      return cold;
    }

    const prefs = recalled.filter((m) => m.type === 'preference');
    const credits = recalled.filter((m) => m.type === 'credit_policy');
    const exceptions = recalled.filter((m) => m.type === 'exception_resolution');
    const delivery = recalled.filter((m) => m.type === 'delivery_constraint');
    const orders = recalled.filter((m) => m.type === 'order_outcome');

    const sections = [];
    if (prefs.length) {
      sections.push(`Fabric & Substitution Rules: ${prefs.map((m) => m.text).join(' | ')}`);
    }
    if (credits.length) {
      sections.push(`Credit & Invoicing Posture: ${credits.map((m) => m.text).join(' | ')}`);
    }
    if (exceptions.length) {
      sections.push(`Past Exception Resolutions: ${exceptions.map((m) => m.text).join(' | ')}`);
    }
    if (delivery.length) {
      sections.push(`Delivery Constraints: ${delivery.map((m) => m.text).join(' | ')}`);
    }
    if (orders.length && sections.length < 3) {
      sections.push(`Recent Order History: ${orders.slice(0, 2).map((m) => m.text).join(' | ')}`);
    }

    const localReflect = {
      ok: true,
      mode: 'local-fallback',
      fallbackReason: this.lastStatus.lastError || undefined,
      bankId,
      endpoint: 'local://reflect',
      latencyMs: Date.now() - startedAt,
      text: sections.join('\n'),
      basedOn: recalled.slice(0, 5).map((m) => ({
        id: m.id,
        type: m.type,
        text: m.text
      }))
    };
    this.reflectCache.set(bankId, localReflect);
    return localReflect;
  }

  getStatus() {
    return {
      ...this.lastStatus,
      apiCalls: { ...this.apiCalls },
      limiter: this.limiter.stats(),
      bankPrefix: this.config.hindsight?.bankPrefix || 'clothledger',
      localBankCounts: Object.fromEntries(
        Array.from(this.banks.entries()).map(([bankId, list]) => [bankId, list.length])
      )
    };
  }
}
