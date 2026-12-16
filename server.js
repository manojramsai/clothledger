import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR, getConfig } from './src/config.js';
import { HindsightClient } from './src/hindsight/client.js';
import { WholesaleLedger } from './src/domain/ledger.js';
import { LlmAgentEngine } from './src/llm/client.js';
import { ClothLedgerOrchestrator } from './src/orchestrator.js';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function apiError(res, status, code, message) {
  return sendJson(res, status, { error: message, code });
}

function validateText(value, field, { min = 1, max = 4000 } = {}) {
  if (typeof value !== 'string') return `${field} must be a string`;
  const text = value.trim();
  if (text.length < min) return `${field} is required`;
  if (text.length > max) return `${field} must be ${max} characters or fewer`;
  return null;
}

function validateShopId(value) {
  if (typeof value !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value) || value.length > 100) {
    return 'shopId must be a valid shop identifier';
  }
  return null;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > 1_000_000) {
        settled = true;
        chunks.length = 0;
        req.resume();
        reject(Object.assign(new Error('Request payload too large'), { statusCode: 413, code: 'PAYLOAD_TOO_LARGE' }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400, code: 'INVALID_JSON' }));
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function serveStaticFile(res, urlPath) {
  const safePath = urlPath === '/' ? '/index.html' : urlPath;
  const resolved = path.resolve(PUBLIC_DIR, `.${safePath}`);
  if (!resolved.startsWith(PUBLIC_DIR) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(resolved).pipe(res);
}

export function createApp(customDeps = {}) {
  const config = customDeps.config || getConfig();
  const ledger = customDeps.ledger || new WholesaleLedger();
  const hindsight = customDeps.hindsight || new HindsightClient(config);
  const llm = customDeps.llm || new LlmAgentEngine(config, ledger);
  const orchestrator =
    customDeps.orchestrator || new ClothLedgerOrchestrator({ ledger, hindsight, llm });

  const handler = async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = reqUrl.pathname;

      if (req.method === 'GET' && pathname === '/api/health') {
        const hindsightStatus = hindsight.getStatus();
        return sendJson(res, 200, {
          ok: true,
          status: 'ok',
          service: 'clothledger-memory-agent',
          hindsight: {
            ready: !config.hindsight?.apiUrl || hindsightStatus.mode === 'live-hindsight',
            configured: Boolean(config.hindsight?.apiUrl),
            mode: hindsightStatus.mode,
            lastHttpStatus: hindsightStatus.lastHttpStatus,
            lastCheckedAt: hindsightStatus.lastCheckedAt
          },
          llm: {
            enabled: config.llm.enabled,
            provider: config.llm.provider,
            model: config.llm.model,
            fallbackModel: config.llm.fallbackModel
          },
          activeModel: config.llm.model || null,
          shopsCount: ledger.listShops().length,
          runtimeMetrics: orchestrator.getRuntimeMetrics()
        });
      }

      if (req.method === 'GET' && pathname === '/api/shops') {
        return sendJson(res, 200, { shops: ledger.listShops() });
      }

      if (req.method === 'GET' && pathname.startsWith('/api/shops/')) {
        let shopId;
        try { shopId = decodeURIComponent(pathname.slice('/api/shops/'.length)); }
        catch { return apiError(res, 400, 'INVALID_SHOP_ID', 'Shop id is malformed'); }
        const invalidShopId = validateShopId(shopId);
        if (invalidShopId) return apiError(res, 400, 'INVALID_SHOP_ID', invalidShopId);
        const refreshReflect = reqUrl.searchParams.get('refreshReflect') === '1';
        const workspace = await orchestrator.getShopWorkspace(shopId, { refreshReflect });
        if (!workspace) return apiError(res, 404, 'NOT_FOUND', 'Shop not found');
        return sendJson(res, 200, workspace);
      }

      if (req.method === 'GET' && pathname === '/api/catalog') {
        return sendJson(res, 200, { catalog: ledger.getCatalog() });
      }

      if (req.method === 'POST' && pathname === '/api/chat') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError(res, 400, 'INVALID_BODY', 'Request body must be a JSON object');
        const invalidShopId = validateShopId(body.shopId);
        if (invalidShopId) return apiError(res, 400, 'VALIDATION_ERROR', invalidShopId);
        const invalidMessage = validateText(body.message, 'message', { max: 8000 });
        if (invalidMessage) return apiError(res, 400, 'VALIDATION_ERROR', invalidMessage);
        if (body.retainOutcome !== undefined && typeof body.retainOutcome !== 'boolean') return apiError(res, 400, 'VALIDATION_ERROR', 'retainOutcome must be a boolean');
        const result = await orchestrator.handleChatTurn({
          shopId: body.shopId,
          message: body.message,
          retainOutcome: body.retainOutcome !== false
        });
        if (result.error) return apiError(res, result.statusCode || 400, result.statusCode === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', result.error);
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/retain') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError(res, 400, 'INVALID_BODY', 'Request body must be a JSON object');
        const invalidShopId = validateShopId(body.shopId);
        if (invalidShopId) return apiError(res, 400, 'VALIDATION_ERROR', invalidShopId);
        const invalidContent = validateText(body.content, 'content', { max: 8000 });
        if (invalidContent) return apiError(res, 400, 'VALIDATION_ERROR', invalidContent);
        const memoryTypes = ['preference', 'credit_policy', 'exception_resolution', 'delivery_constraint', 'order_outcome'];
        if (body.type !== undefined && (typeof body.type !== 'string' || !memoryTypes.includes(body.type))) return apiError(res, 400, 'VALIDATION_ERROR', 'type must be a supported memory type');
        const result = await orchestrator.retainManualMemory({
          shopId: body.shopId,
          content: body.content,
          type: body.type || 'preference'
        });
        if (result.error) return apiError(res, result.statusCode || 400, result.statusCode === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', result.error);
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/reflect') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError(res, 400, 'INVALID_BODY', 'Request body must be a JSON object');
        const invalidShopId = validateShopId(body.shopId);
        if (invalidShopId) return apiError(res, 400, 'VALIDATION_ERROR', invalidShopId);
        const result = await orchestrator.refreshShopReflection(body.shopId);
        if (result.error) return apiError(res, result.statusCode || 400, result.statusCode === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', result.error);
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/demo/mode') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError(res, 400, 'INVALID_BODY', 'Request body must be a JSON object');
        const invalidShopId = validateShopId(body.shopId);
        if (invalidShopId) return apiError(res, 400, 'VALIDATION_ERROR', invalidShopId);
        const mode = body.mode || 'turn1';
        if (mode !== 'turn1' && mode !== 'turn10') return apiError(res, 400, 'VALIDATION_ERROR', 'mode must be turn1 or turn10');
        const result = await orchestrator.setDemoMode(body.shopId, mode);
        if (result.error) return apiError(res, result.statusCode || 400, result.statusCode === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', result.error);
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/demo/live-reset') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError(res, 400, 'INVALID_BODY', 'Request body must be a JSON object');
        if (typeof body.scenarioId !== 'string') return apiError(res, 400, 'VALIDATION_ERROR', 'scenarioId is required');
        const result = await orchestrator.resetLiveDemo(body.scenarioId);
        if (result.error) return apiError(res, result.statusCode || 400, result.statusCode === 503 ? 'REMOTE_RESET_FAILED' : 'VALIDATION_ERROR', result.error);
        return sendJson(res, 200, result);
      }

      if (req.method === 'POST' && pathname === '/api/demo/compare') {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError(res, 400, 'INVALID_BODY', 'Request body must be a JSON object');
        const invalidShopId = validateShopId(body.shopId);
        if (invalidShopId) return apiError(res, 400, 'VALIDATION_ERROR', invalidShopId);
        const result = await orchestrator.compareTurn1VsTurn10(body.shopId);
        if (result.error) return apiError(res, result.statusCode || 400, result.statusCode === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR', result.error);
        return sendJson(res, 200, result);
      }

      if (req.method === 'GET') {
        return serveStaticFile(res, pathname);
      }

      return apiError(res, 404, 'NOT_FOUND', 'Not found');
    } catch (err) {
      return apiError(res, err.statusCode || 500, err.code || 'INTERNAL_ERROR', err.statusCode ? err.message : 'Request could not be completed');
    }
  };

  const server = http.createServer(handler);
  server.requestTimeout = 60_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 10_000;
  return { server, handler, config, ledger, hindsight, llm, orchestrator };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(ROOT_DIR, 'server.js');
if (isMain) {
  const { server, config } = createApp();
  server.listen(config.port, () => {
    console.log(`ClothLedger Memory Agent listening on http://localhost:${config.port}`);
  });
}
