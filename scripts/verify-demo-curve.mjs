import { Readable, Writable } from 'node:stream';
import assert from 'node:assert/strict';
import { WholesaleLedger } from '../src/domain/ledger.js';
import { HindsightClient } from '../src/hindsight/client.js';
import { LlmAgentEngine } from '../src/llm/client.js';
import { ClothLedgerOrchestrator } from '../src/orchestrator.js';
import { createApp } from '../server.js';

function createLocalRequester() {
  const ledger = new WholesaleLedger({ statePath: null });
  const config = {
    port: 0,
    hindsight: { apiUrl: '', apiKey: '', bankPrefix: 'clothledger-demo-check', timeoutMs: 2000, enabled: false, memoryPath: null },
    llm: { enabled: false }
  };
  const hindsight = new HindsightClient(config, globalThis.fetch, { memoryPath: null });
  const llm = new LlmAgentEngine(config, ledger);
  const orchestrator = new ClothLedgerOrchestrator({ ledger, hindsight, llm });
  const { handler } = createApp({ config, ledger, hindsight, llm, orchestrator });

  return async (method, urlPath, bodyObj = null) => {
    const rawBody = bodyObj ? JSON.stringify(bodyObj) : '';
    const req = Readable.from(rawBody ? [Buffer.from(rawBody)] : []);
    req.method = method;
    req.url = urlPath;
    req.headers = { host: 'localhost:3000' };

    return new Promise((resolve, reject) => {
      const chunks = [];
      let statusCode = 200;
      const res = new Writable({
        write(chunk, _enc, cb) {
          chunks.push(Buffer.from(chunk));
          cb();
        }
      });
      res.writeHead = (code) => {
        statusCode = code;
      };
      res.on('finish', () => {
        resolve({ statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
      });
      res.on('error', reject);
      Promise.resolve(handler(req, res)).catch(reject);
    });
  };
}

function createHttpRequester(baseUrl) {
  const normalized = baseUrl.replace(/\/+$/, '');
  return async (method, urlPath, bodyObj = null) => {
    const res = await fetch(`${normalized}${urlPath}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: bodyObj ? JSON.stringify(bodyObj) : undefined
    });
    const body = await res.json();
    return { statusCode: res.status, body };
  };
}

export async function runDemoWalkthroughCheck({ targetUrl = null } = {}) {
  const request = targetUrl ? createHttpRequester(targetUrl) : createLocalRequester();

  // 1. Health & shops baseline
  const health = await request('GET', '/api/health');
  assert.equal(health.statusCode, 200);
  assert.equal(health.body.ok, true);

  const shops = await request('GET', '/api/shops');
  assert.equal(shops.statusCode, 200);
  assert.ok(shops.body.shops.length >= 3);

  // 2. Turn 1 (Cold Start)
  const turn1Reset = await request('POST', '/api/demo/mode', {
    shopId: 'kaveri-silk-house',
    mode: 'turn1'
  });
  assert.equal(turn1Reset.statusCode, 200);
  assert.equal(turn1Reset.body.memories.length, 0);

  const turn1Chat = await request('POST', '/api/chat', {
    shopId: 'kaveri-silk-house',
    message: 'We need 80m Pure Chanderi (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR).'
  });
  assert.equal(turn1Chat.statusCode, 200);
  assert.equal(turn1Chat.body.hindsightTrace.recall.results.length, 0);
  assert.equal(turn1Chat.body.assistantMessage.meta.orderCreated, null);

  // 3. Mid-run explicit retain (learning a shop substitution rule)
  const midRetain = await request('POST', '/api/retain', {
    shopId: 'kaveri-silk-house',
    type: 'preference',
    content: 'Kaveri Silk rejects polyester CHD-402-IVR and approves MDL-408-IVR (125 GSM) as Ivory Chanderi substitute.'
  });
  assert.equal(midRetain.statusCode, 200);
  assert.ok(midRetain.body.memories.length >= 2);

  // 4. Turn 10 (Seeded Turns 2-9 -> 1-turn autonomous order resolution)
  const turn10Seed = await request('POST', '/api/demo/mode', {
    shopId: 'kaveri-silk-house',
    mode: 'turn10'
  });
  assert.equal(turn10Seed.statusCode, 200);
  assert.ok(turn10Seed.body.memories.length >= 5);

  const turn10Chat = await request('POST', '/api/chat', {
    shopId: 'kaveri-silk-house',
    message: 'Same festive bridal reorder: 80m CHD-401-IVR and 30m BRC-512-EMR.'
  });
  assert.equal(turn10Chat.statusCode, 200);
  assert.ok(turn10Chat.body.hindsightTrace.recall.results.length > 0);
  assert.ok(turn10Chat.body.assistantMessage.meta.orderCreated);

  // 5. Side-by-side comparison check on Metro Menswear (credit split-release)
  const compare = await request('POST', '/api/demo/compare', {
    shopId: 'metro-menswear-co'
  });
  assert.equal(compare.statusCode, 200);
  assert.equal(compare.body.turn1.recalledCount, 0);
  assert.ok(compare.body.turn10.recalledCount >= 3);
  assert.ok(compare.body.turn10.orderCreated);

  return {
    target: targetUrl || 'in-process',
    health: {
      hindsightMode: health.body.hindsight.mode,
      activeModel: health.body.activeModel
    },
    turn1: {
      recalledCount: turn1Chat.body.hindsightTrace.recall.results.length,
      orderCreated: Boolean(turn1Chat.body.assistantMessage.meta.orderCreated)
    },
    midRun: {
      memoriesAfterRetain: midRetain.body.memories.length
    },
    turn10: {
      recalledCount: turn10Chat.body.hindsightTrace.recall.results.length,
      orderId: turn10Chat.body.assistantMessage.meta.orderCreated.orderId,
      orderStatus: turn10Chat.body.assistantMessage.meta.orderCreated.status,
      items: turn10Chat.body.assistantMessage.meta.orderCreated.items.map((i) => `${i.qty} ${i.unit} ${i.sku}`)
    },
    compareMetro: {
      turn1Recalled: compare.body.turn1.recalledCount,
      turn10Recalled: compare.body.turn10.recalledCount,
      turn10OrderStatus: compare.body.turn10.orderCreated.status
    }
  };
}

const isCli = process.argv[1] && process.argv[1].endsWith('verify-demo-curve.mjs');
if (isCli) {
  const urlFlagIdx = process.argv.indexOf('--url');
  const targetUrl = urlFlagIdx >= 0 ? process.argv[urlFlagIdx + 1] : null;
  runDemoWalkthroughCheck({ targetUrl })
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
