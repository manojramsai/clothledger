import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { getConfig } from '../src/config.js';
import { HindsightClient } from '../src/hindsight/client.js';
import { WholesaleLedger } from '../src/domain/ledger.js';
import { LlmAgentEngine } from '../src/llm/client.js';
import { ClothLedgerOrchestrator } from '../src/orchestrator.js';
import { createApp } from '../server.js';
import { runSynthetic25DealBenchmark } from '../scripts/benchmark-25-deals.mjs';
import { runSynthetic60DealBenchmark } from '../scripts/benchmark-60-deals.mjs';
import { LIVE_DEMO_SCENARIO } from '../src/data/liveDemoScenario.js';

async function invokeRoute(handler, method, url, bodyObj = null) {
  const rawBody = bodyObj ? JSON.stringify(bodyObj) : '';
  const req = Readable.from(rawBody ? [Buffer.from(rawBody)] : []);
  req.method = method;
  req.url = url;
  req.headers = { host: 'localhost:3000' };

  return new Promise((resolve, reject) => {
    const chunks = [];
    let statusCode = 200;
    let headers = {};

    const res = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        cb();
      }
    });
    res.writeHead = (code, hdrs = {}) => {
      statusCode = code;
      headers = hdrs;
    };
    res.on('finish', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      const isJson = String(headers['Content-Type'] || '').includes('application/json');
      resolve({ statusCode, headers, body: isJson ? JSON.parse(text) : text });
    });
    res.on('error', reject);

    Promise.resolve(handler(req, res)).catch(reject);
  });
}

test('HindsightClient sends retain, recall, and reflect to configured per-shop bank_id', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) });
    if (url.endsWith('/memories')) {
      return new Response(JSON.stringify({ status: 'ok', count: 1 }), { status: 200 });
    }
    if (url.endsWith('/memories/recall')) {
      return new Response(
        JSON.stringify({
          results: [{ id: 'm1', type: 'preference', text: 'Prefers MDL-408-IVR 125 GSM', score: 0.94 }]
        }),
        { status: 200 }
      );
    }
    if (url.endsWith('/reflect')) {
      return new Response(
        JSON.stringify({
          text: 'Use MDL-408-IVR for Ivory Chanderi stockouts.',
          based_on: { memories: [{ id: 'm1', text: 'Prefers MDL-408-IVR 125 GSM' }] }
        }),
        { status: 200 }
      );
    }
    return new Response('{}', { status: 404 });
  };

  const client = new HindsightClient(
    {
      hindsight: {
        apiUrl: 'https://hindsight.example.test',
        apiKey: 'hsk_test_123',
        bankPrefix: 'clothledger',
        timeoutMs: 3000,
        memoryPath: null
      }
    },
    fakeFetch,
    { memoryPath: null }
  );

  const retainRes = await client.retain('kaveri-silk-house', 'Shop approved MDL-408-IVR', {
    turn: 4,
    seededDemo: true,
    orderId: null
  });
  assert.equal(retainRes.mode, 'live-hindsight');
  assert.equal(retainRes.bankId, 'clothledger-kaveri-silk-house');
  assert.equal(calls[0].body.items[0].metadata.turn, '4');
  assert.equal(calls[0].body.items[0].metadata.seededDemo, 'true');
  assert.equal('orderId' in calls[0].body.items[0].metadata, false);

  const recallRes = await client.recall('kaveri-silk-house', 'Ivory Chanderi substitute');
  assert.equal(recallRes.mode, 'live-hindsight');
  assert.equal(recallRes.results[0].text, 'Prefers MDL-408-IVR 125 GSM');

  const reflectRes = await client.reflect('kaveri-silk-house', 'How to handle stockout?');
  assert.equal(reflectRes.mode, 'live-hindsight');
  assert.match(reflectRes.text, /MDL-408-IVR/);

  assert.equal(calls.length, 3);
  assert.equal(calls[0].headers.Authorization, 'Bearer hsk_test_123');
  assert.match(calls[0].url, /\/v1\/default\/banks\/clothledger-kaveri-silk-house\/memories$/);
});

test('LlmAgentEngine safely falls back to plain completion when tool calling fails', async () => {
  const ledger = new WholesaleLedger({ statePath: null });
  ledger.resetShop('kaveri-silk-house');
  const shop = ledger.getShop('kaveri-silk-house');

  let attemptCount = 0;
  const fakeFetch = async (_url, init) => {
    attemptCount += 1;
    const payload = JSON.parse(init.body);
    // Simulate Groq tool_use_failed on any call with tools
    if (payload.tools) {
      return new Response(JSON.stringify({ error: { message: 'tool_use_failed' } }), { status: 400 });
    }
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: 'Non-tool grounded reply: Suggest MDL-408-IVR (125 GSM) as Chanderi substitute.'
            }
          }
        ]
      }),
      { status: 200 }
    );
  };

  const llm = new LlmAgentEngine(
    {
      llm: {
        enabled: true,
        baseUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_test_key',
        model: 'openai/gpt-oss-120b',
        fallbackModel: 'qwen/qwen3-32b',
        timeoutMs: 3000
      }
    },
    ledger,
    fakeFetch
  );

  const res = await llm.generateResponse({
    shop,
    userMessage: 'Need 80m CHD-401-IVR',
    recalledMemories: [{ id: '1', type: 'preference', text: 'Approved MDL-408-IVR' }],
    reflectionText: 'Use MDL-408-IVR',
    conversationHistory: []
  });

  assert.equal(res.llmMode, 'live-no-tools-fallback');
  assert.match(res.reply, /MDL-408-IVR/);
  assert.ok(attemptCount >= 3);
});

test('End-to-end API demonstrates Turn 1 cold start vs Turn 10 memory-guided resolution', async () => {
  const isoLedger = new WholesaleLedger({ statePath: null });
  const isoConfig = {
    port: 0,
    hindsight: { apiUrl: '', apiKey: '', bankPrefix: 'clothledger-test', timeoutMs: 2000, enabled: false, memoryPath: null },
    llm: { enabled: false, baseUrl: '', apiKey: '', model: 'openai/gpt-oss-120b', fallbackModel: 'qwen/qwen3-32b' }
  };
  const isoHindsight = new HindsightClient(isoConfig, globalThis.fetch, { memoryPath: null });
  const { handler } = createApp({
    config: isoConfig,
    ledger: isoLedger,
    hindsight: isoHindsight
  });

  const healthRes = await invokeRoute(handler, 'GET', '/api/health');
  assert.equal(healthRes.statusCode, 200);
  assert.equal(healthRes.body.ok, true);
  assert.equal(healthRes.body.shopsCount, 3);

  // Turn 1 Cold Start for Kaveri Silk
  const resetRes = await invokeRoute(handler, 'POST', '/api/demo/mode', {
    shopId: 'kaveri-silk-house',
    mode: 'turn1'
  });
  assert.equal(resetRes.statusCode, 200);

  const turn1Res = await invokeRoute(handler, 'POST', '/api/chat', {
    shopId: 'kaveri-silk-house',
    message: 'We need 80m Pure Chanderi (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR).'
  });
  assert.equal(turn1Res.statusCode, 200);
  const turn1Chat = turn1Res.body;

  assert.equal(turn1Chat.hindsightTrace.recall.results.length, 0);
  assert.equal(turn1Chat.assistantMessage.meta.orderCreated, null);
  assert.match(turn1Chat.assistantMessage.content, /Stock Exception/i);

  // Seed Turn 10 (Turns 2-9 retained into Hindsight bank)
  await invokeRoute(handler, 'POST', '/api/demo/mode', {
    shopId: 'kaveri-silk-house',
    mode: 'turn10'
  });

  const turn10Res = await invokeRoute(handler, 'POST', '/api/chat', {
    shopId: 'kaveri-silk-house',
    message: 'Same festive bridal reorder: 80m CHD-401-IVR and 30m BRC-512-EMR.'
  });
  assert.equal(turn10Res.statusCode, 200);
  const turn10Chat = turn10Res.body;

  assert.equal(turn10Chat.turn, 10);
  assert.ok(turn10Chat.hindsightTrace.recall.results.length > 0);
  assert.equal(turn10Chat.assistantMessage.meta.memoryBankId, turn10Chat.bankId);
  assert.ok(turn10Chat.assistantMessage.meta.reflectionText);
  assert.ok(turn10Chat.assistantMessage.meta.recalledMemories.length > 0);
  assert.equal(turn10Chat.assistantMessage.meta.priorOrderRecalled, true);
  assert.ok(turn10Chat.assistantMessage.meta.retainedMemoryText);
  assert.ok(turn10Chat.assistantMessage.meta.orderCreated);
  const orderedSkus = turn10Chat.assistantMessage.meta.orderCreated.items.map((i) => i.sku);
  assert.deepEqual(orderedSkus, ['MDL-408-IVR', 'BRC-515-EMR']);

  // Compare Turn 1 vs Turn 10 endpoint on Metro Menswear (credit ceiling split-release)
  const compareRes = await invokeRoute(handler, 'POST', '/api/demo/compare', {
    shopId: 'metro-menswear-co'
  });
  assert.equal(compareRes.statusCode, 200);
  const compare = compareRes.body;

  assert.equal(compare.turn1.recalledCount, 0);
  assert.ok(compare.turn10.recalledCount >= 3);
  assert.equal(compare.comparisonSource, 'synthetic-fixture-history');
  assert.ok(compare.turn10.orderCreated);
  assert.match(compare.turn10.orderCreated.status, /Split-Release/i);
});

test('HindsightClient ensureBank, retainBatch, and 401/402 diagnostics work as expected', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null });
    if (url.endsWith('/clothledger-noor-apparel-hub')) {
      return new Response(JSON.stringify({ bank_id: 'clothledger-noor-apparel-hub' }), { status: 200 });
    }
    if (url.endsWith('/memories')) {
      return new Response(JSON.stringify({ error: 'Payment required' }), { status: 402 });
    }
    return new Response('{}', { status: 200 });
  };

  const ledger = new WholesaleLedger({ statePath: null });
  const shop = ledger.getShop('noor-apparel-hub');
  const client = new HindsightClient(
    {
      hindsight: {
        apiUrl: 'https://api.hindsight.ai',
        apiKey: 'hsk_test',
        bankPrefix: 'clothledger',
        timeoutMs: 3000,
        memoryPath: null
      }
    },
    fakeFetch,
    { memoryPath: null }
  );

  const bankInit = await client.ensureBank(shop);
  assert.equal(bankInit.ok, true);
  assert.equal(calls[0].method, 'PUT');
  assert.match(calls[0].body.reflect_mission, /Noor Boutique/);

  const batchRes = await client.retainBatch('noor-apparel-hub', [
    { content: 'Banned unwashed 40s Rayon Slub RYN-601-TER' },
    { content: 'Approved Pre-Shrunk 60s Cambric CMB-608-TER' }
  ]);
  assert.equal(batchRes.mode, 'local-fallback');
  assert.equal(batchRes.memories.length, 2);

  const status = client.getStatus();
  assert.equal(status.lastHttpStatus, 402);
  assert.equal(status.creditsExhausted, true);
});

test('LlmAgentEngine handles Vertex Express function calling and AQ key routing', async () => {
  const ledger = new WholesaleLedger({ statePath: null });
  ledger.resetShop('kaveri-silk-house');
  const shop = ledger.getShop('kaveri-silk-house');

  let step = 0;
  const fakeFetch = async (url, init) => {
    step += 1;
    assert.match(url, /aiplatform\.googleapis\.com\/v1\/publishers\/google\/models\/gemini-2\.5-flash:generateContent\?key=AQ\.test/);
    const payload = JSON.parse(init.body);
    if (step === 1) {
      assert.ok(payload.tools?.[0]?.functionDeclarations?.length > 0);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                role: 'model',
                parts: [
                  {
                    functionCall: {
                      name: 'check_inventory_and_substitutes',
                      args: { sku_or_query: 'CHD-401-IVR', requested_qty: 80 }
                    }
                  }
                ]
              }
            }
          ]
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              role: 'model',
              parts: [{ text: 'Vertex Gemini confirmed MDL-408-IVR (125 GSM) as the approved substitute.' }]
            }
          }
        ]
      }),
      { status: 200 }
    );
  };

  const llm = new LlmAgentEngine(
    {
      llm: {
        enabled: true,
        provider: 'vertex-express',
        baseUrl: 'https://aiplatform.googleapis.com/v1/publishers/google/models',
        apiKey: 'AQ.test',
        model: 'gemini-2.5-flash',
        fallbackModel: 'gemini-2.5-flash-lite',
        timeoutMs: 3000
      }
    },
    ledger,
    fakeFetch
  );

  const out = await llm.generateResponse({
    shop,
    userMessage: 'Need 80m CHD-401-IVR',
    recalledMemories: [{ id: '1', type: 'preference', text: 'Approved MDL-408-IVR' }],
    reflectionText: 'Use MDL-408-IVR',
    conversationHistory: []
  });

  assert.equal(out.llmMode, 'live-tool-calling');
  assert.equal(out.toolCallsExecuted.length, 1);
  assert.equal(out.toolCallsExecuted[0].name, 'check_inventory_and_substitutes');
  assert.match(out.reply, /MDL-408-IVR/);
});

test('getConfig auto-routes Google AQ/AIza keys and Groq keys cleanly', () => {
  const savedEnv = { ...process.env };
  try {
    delete process.env.LLM_BASE_URL;
    delete process.env.LLM_PROVIDER;
    delete process.env.LLM_MODEL;
    delete process.env.LLM_FALLBACK_MODEL;
    process.env.LLM_API_KEY = 'AQ.test_key';
    const googleCfg = getConfig();
    assert.equal(googleCfg.llm.provider, 'openai-compatible');
    assert.equal(googleCfg.llm.baseUrl, 'https://generativelanguage.googleapis.com/v1beta/openai');
    assert.equal(googleCfg.llm.model, 'gemini-3.5-flash-lite');

    process.env.LLM_API_KEY = 'gsk_test_key';
    const groqCfg = getConfig();
    assert.equal(groqCfg.llm.baseUrl, 'https://api.groq.com/openai/v1');
    assert.equal(groqCfg.llm.model, 'openai/gpt-oss-120b');
  } finally {
    process.env = savedEnv;
  }
});

test('Server validates /api/demo/mode and rejects oversized payloads with 413', async () => {
  const ledger = new WholesaleLedger({ statePath: null });
  const hindsight = new HindsightClient(
    { hindsight: { apiUrl: '', bankPrefix: 'test', memoryPath: null } },
    globalThis.fetch,
    { memoryPath: null }
  );
  const llm = new LlmAgentEngine({ llm: { enabled: false } }, ledger);
  const orchestrator = new ClothLedgerOrchestrator({ ledger, hindsight, llm });
  const { handler } = createApp({
    config: { hindsight: { apiUrl: '' }, llm: { enabled: false } },
    ledger,
    hindsight,
    llm,
    orchestrator
  });

  const badMode = await invokeRoute(handler, 'POST', '/api/demo/mode', {
    shopId: 'kaveri-silk-house',
    mode: 'invalid_mode'
  });
  assert.equal(badMode.statusCode, 400);
  assert.equal(badMode.body.code, 'VALIDATION_ERROR');

  const badShop = await invokeRoute(handler, 'POST', '/api/demo/compare', {
    shopId: '../bad/path'
  });
  assert.equal(badShop.statusCode, 400);
  assert.equal(badShop.body.code, 'VALIDATION_ERROR');

  // Compare Turn 1 vs Turn 10 must NOT mutate live catalog stock or shop balance
  const stockBefore = ledger.getCatalogSku('MDL-408-IVR').stockQty;
  const balBefore = ledger.getShop('kaveri-silk-house').outstandingBalance;
  const compareRes = await invokeRoute(handler, 'POST', '/api/demo/compare', {
    shopId: 'kaveri-silk-house'
  });
  assert.equal(compareRes.statusCode, 200);
  assert.equal(ledger.getCatalogSku('MDL-408-IVR').stockQty, stockBefore);
  assert.equal(ledger.getShop('kaveri-silk-house').outstandingBalance, balBefore);

  ledger.getCatalogSku('MDL-408-IVR').stockQty = 1;
  ledger.shops.get('kaveri-silk-house').outstandingBalance = 999999;
  await hindsight.retain('kaveri-silk-house', 'Temporary live-demo memory');
  const liveReset = await invokeRoute(handler, 'POST', '/api/demo/live-reset', {
    scenarioId: LIVE_DEMO_SCENARIO.id
  });
  assert.equal(liveReset.statusCode, 200);
  assert.equal(ledger.getCatalogSku('MDL-408-IVR').stockQty, 240);
  assert.equal(ledger.getShop('kaveri-silk-house').outstandingBalance, 185000);
  assert.equal(hindsight.getLocalMemories('kaveri-silk-house').length, 0);
  assert.equal(liveReset.body.scenario.synthetic, true);
  const invalidLiveReset = await invokeRoute(handler, 'POST', '/api/demo/live-reset', {
    scenarioId: 'unknown'
  });
  assert.equal(invalidLiveReset.statusCode, 400);

  // Oversized payload > 1MB returns 413 PAYLOAD_TOO_LARGE
  const hugeReq = Readable.from([Buffer.alloc(1_100_000, 'a')]);
  hugeReq.method = 'POST';
  hugeReq.url = '/api/chat';
  hugeReq.headers = { host: 'localhost:3000' };
  const hugeRes = await new Promise((resolve) => {
    const chunks = [];
    let statusCode = 200;
    const res = new Writable({
      write(chunk, _e, cb) {
        chunks.push(Buffer.from(chunk));
        cb();
      }
    });
    res.writeHead = (c) => {
      statusCode = c;
    };
    res.on('finish', () => {
      resolve({ statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) });
    });
    handler(hugeReq, res);
  });
  assert.equal(hugeRes.statusCode, 413);
  assert.equal(hugeRes.body.code, 'PAYLOAD_TOO_LARGE');
});

test('Stage 2 (10 deals): handles concurrent multi-shop load, throttling, 429 retries, and isolated memory banks', async () => {
  let inflightHindsight = 0;
  let maxInflightHindsight = 0;
  let simulated429Fired = false;
  const remoteBanks = new Map();

  const fakeHindsightFetch = async (url, init) => {
    inflightHindsight += 1;
    maxInflightHindsight = Math.max(maxInflightHindsight, inflightHindsight);
    await new Promise((r) => setTimeout(r, 8));
    try {
      // Trigger one transient 429 to verify retryTransient recovers cleanly
      if (!simulated429Fired && url.endsWith('/memories/recall')) {
        simulated429Fired = true;
        return new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 });
      }
      const match = url.match(/\/banks\/([^/]+)/);
      const bankId = match ? decodeURIComponent(match[1]) : 'default';
      if (!remoteBanks.has(bankId)) remoteBanks.set(bankId, []);

      if (init.method === 'PUT') {
        return new Response(JSON.stringify({ bank_id: bankId }), { status: 200 });
      }
      if (url.endsWith('/memories')) {
        const body = JSON.parse(init.body);
        for (const item of body.items || []) {
          remoteBanks.get(bankId).push({
            id: `rm_${remoteBanks.get(bankId).length + 1}`,
            text: item.content,
            type: item.metadata?.type || 'order_outcome',
            scores: { final: 0.91 }
          });
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (url.endsWith('/memories/recall')) {
        return new Response(JSON.stringify({ results: remoteBanks.get(bankId).slice(-6) }), {
          status: 200
        });
      }
      if (url.endsWith('/reflect')) {
        const items = remoteBanks.get(bankId);
        return new Response(
          JSON.stringify({
            text: items.length ? items.map((i) => i.text).join(' | ') : 'Cold start',
            based_on: { memories: items.slice(-3) }
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 200 });
    } finally {
      inflightHindsight -= 1;
    }
  };

  const config = {
    hindsight: {
      apiUrl: 'https://api.hindsight.test',
      apiKey: 'hsk_stage2',
      bankPrefix: 'clothledger-s2',
      timeoutMs: 4000,
      retainTimeoutMs: 4000,
      maxConcurrent: 3,
      memoryPath: null
    },
    llm: { enabled: false }
  };

  const ledger = new WholesaleLedger({ statePath: null });
  // Add a 4th dynamic shop with tight credit ceiling (no split-release approval)
  ledger.upsertShop({
    id: 'deccan-handloom-mart',
    name: 'Deccan Handloom Mart',
    city: 'Vijayawada',
    owner: 'Venkatesh Rao',
    gstin: '37AABCD4190Q1Z4',
    tier: 'Regional Wholesaler',
    paymentTerms: 'Net-15',
    creditLimit: 50000,
    outstandingBalance: 42000
  });

  const hindsight = new HindsightClient(config, fakeHindsightFetch, {
    memoryPath: null,
    maxConcurrent: 3
  });
  const llm = new LlmAgentEngine(config, ledger);
  const orchestrator = new ClothLedgerOrchestrator({ ledger, hindsight, llm });

  // Seed rules for the 3 core shops (without polluting other shops' catalog)
  await orchestrator.retainManualMemory({
    shopId: 'kaveri-silk-house',
    type: 'preference',
    content: 'Kaveri Silk rejects polyester CHD-402-IVR and approved MDL-408-IVR; also prefers dye-locked BRC-515-EMR over dye-lot BRC-512-EMR. Delivery only Tuesdays and Thursdays.'
  });
  await orchestrator.retainManualMemory({
    shopId: 'metro-menswear-co',
    type: 'credit_policy',
    content: 'Metro Menswear approves split-release 50% UPI advance above 90% credit limit, and approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout.'
  });
  await orchestrator.retainManualMemory({
    shopId: 'noor-apparel-hub',
    type: 'exception_resolution',
    content: 'Noor Boutique banned RYN-601-TER after shrinkage; auto-switch to CMB-608-TER with no-backorder policy.'
  });
  await orchestrator.retainManualMemory({
    shopId: 'deccan-handloom-mart',
    type: 'credit_policy',
    content: 'Deccan Handloom strictly enforces Net-15 credit hold when over ₹50,000 limit; do not split-release.'
  });

  const initialModalStock = ledger.getCatalogSku('MDL-408-IVR').stockQty;
  const initialLinenBlendStock = ledger.getCatalogSku('LNC-209-WHT').stockQty;

  // Fire 10 realistic B2B cloth deals concurrently across 4 shops (including concurrent deals on SAME shop!)
  const dealSpecs = [
    { shopId: 'kaveri-silk-house', message: 'Deal 1: 30m CHD-401-IVR and 20m BRC-512-EMR.' },
    { shopId: 'metro-menswear-co', message: 'Deal 2: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.' },
    { shopId: 'noor-apparel-hub', message: 'Deal 3: 40m RYN-601-TER and 24 pcs TNC-614-TER.' },
    { shopId: 'deccan-handloom-mart', message: 'Deal 4: 30m CMB-608-TER and 20 pcs TRS-318-CHR.' },
    { shopId: 'kaveri-silk-house', message: 'Deal 5: Repeat 25m CHD-401-IVR for bridal studio.' },
    { shopId: 'metro-menswear-co', message: 'Deal 6: 35m LIN-201-WHT for tailoring batch.' },
    { shopId: 'noor-apparel-hub', message: 'Deal 7: 40m RYN-601-TER for weekend drop.' },
    { shopId: 'kaveri-silk-house', message: 'Deal 8: 25m BRC-512-EMR festive run.' },
    { shopId: 'metro-menswear-co', message: 'Deal 9: 24 pcs GZA-110-OXB formal restock.' },
    { shopId: 'noor-apparel-hub', message: 'Deal 10: 24 pcs TNC-614-TER resort top-up.' }
  ];

  const results = await Promise.all(
    dealSpecs.map((d) => orchestrator.handleChatTurn({ shopId: d.shopId, message: d.message }))
  );

  assert.equal(results.length, 10);
  for (const r of results) {
    assert.ok(!r.error, `Unexpected deal error: ${r.error}`);
    assert.equal(r.hindsightTrace.recall.mode, 'live-hindsight');
    assert.equal(r.assistantMessage.meta.memoryBankId, r.bankId);
    assert.ok(r.assistantMessage.meta.orderCreated, 'Every deal should stage/confirm an order');
  }

  // Verify 429 retry recovered and limiter capped concurrent outbound calls <= 3
  assert.equal(simulated429Fired, true);
  assert.ok(maxInflightHindsight <= 3, `Expected max inflight <= 3, got ${maxInflightHindsight}`);

  // Verify strict turn ordering per shop via KeyedMutex
  assert.equal(ledger.getShop('kaveri-silk-house').turnCount, 3);
  assert.equal(ledger.getShop('metro-menswear-co').turnCount, 3);
  assert.equal(ledger.getShop('noor-apparel-hub').turnCount, 3);
  assert.equal(ledger.getShop('deccan-handloom-mart').turnCount, 1);

  // Verify exact stock deductions across concurrent deals (no double-spend / lost updates)
  // Kaveri substituted 30m + 25m = 55m of MDL-408-IVR
  assert.equal(ledger.getCatalogSku('MDL-408-IVR').stockQty, initialModalStock - 55);
  // Metro substituted 30m + 35m = 65m of LNC-209-WHT
  assert.equal(ledger.getCatalogSku('LNC-209-WHT').stockQty, initialLinenBlendStock - 65);

  // Verify Deccan Handloom hit Credit Hold (not Split-Release) and preserved bank isolation
  const deccanOrder = results[3].assistantMessage.meta.orderCreated;
  assert.match(deccanOrder.status, /Credit Hold/i);
  assert.ok(remoteBanks.get('clothledger-s2-deccan-handloom-mart').length >= 1);
  assert.equal(
    remoteBanks.get('clothledger-s2-kaveri-silk-house').some((m) => m.text.includes('Deccan')),
    false
  );
});

test('Stage 3 (25 synthetic deals): validates throughput, memory checkpoints, and $50/mo B2B ROI metrics', async () => {
  const report = await runSynthetic25DealBenchmark({ live: false, waveSize: 5 });
  assert.equal(report.meta.datasetType, 'SYNTHETIC_BENCHMARK_DATASET');
  assert.equal(report.totals.dealsAttempted, 25);
  assert.equal(report.totals.dealsSucceeded, 25);
  assert.equal(report.totals.failedDeals, 0);
  assert.equal(report.totals.shopsCount, 8);
  assert.ok(report.memoryCheckpoints.C1.avgRecalledMemories >= 1);
  assert.ok(report.memoryCheckpoints.C2.avgRecalledMemories > report.memoryCheckpoints.C1.avgRecalledMemories);
  assert.ok(report.memoryCheckpoints.C3.avgRecalledMemories > report.memoryCheckpoints.C2.avgRecalledMemories);
  assert.equal(report.b2bValueStory.monthlyPriceUsd, 50);
  assert.ok(report.b2bValueStory.exceptionRescuedGmvInr > 0);
  assert.ok(report.exceptionBreakdown.autoSubstitutedCount >= 8);
  assert.ok(report.exceptionBreakdown.splitReleaseCount >= 4);
  assert.equal(report.exceptionBreakdown.creditHoldCount, 2);
});

test('Stage 4 (60 synthetic deals across 12 dealers): validates C1->C4 checkpoints, cold-start onboarding, repeat recognition, and synthetic $50/mo ROI', async () => {
  const report = await runSynthetic60DealBenchmark({ live: false, waveSize: 6 });
  assert.equal(report.meta.datasetType, 'SYNTHETIC_SCALE_BENCHMARK_DATASET');
  assert.equal(report.meta.synthetic, true);
  assert.equal(report.totals.dealsAttempted, 60);
  assert.equal(report.totals.http200Count, 60);
  assert.equal(report.totals.failedDeals, 0);
  assert.equal(report.totals.shopsCount, 12);

  // Memory checkpoints C1 -> C2 -> C3 -> C4 strictly increase in recalled facts
  const { C1, C2, C3, C4 } = report.memoryCheckpoints;
  assert.equal(C1.coldStartEscalations, 3);
  assert.equal(C2.coldStartEscalations, 0);
  assert.equal(C3.coldStartEscalations, 0);
  assert.equal(C4.coldStartEscalations, 0);
  assert.ok(C2.avgRecalledMemories > C1.avgRecalledMemories);
  assert.ok(C3.avgRecalledMemories > C2.avgRecalledMemories);
  assert.ok(C4.avgRecalledMemories > C3.avgRecalledMemories);

  // Verify cold-start onboarding dealers learned mid-run and resolved 100% of C2-C4 repeat orders
  for (const shopId of ['ahmedabad-cotton-house', 'varanasi-loom-guild', 'indore-suiting-arcade']) {
    const dealer = report.sameDealerRepeatRecognition.find((d) => d.shopId === shopId);
    assert.ok(dealer);
    assert.equal(dealer.firstDealRecalled, 0);
    assert.equal(dealer.firstDealOutcome, 'COLD_START_ESCALATION');
    assert.ok(dealer.recallGrowth >= 5);
    assert.match(dealer.c2ToC4RepeatOrdersResolved, /^(\d+)\/\1$/);
  }

  assert.equal(report.b2bValueStory.syntheticProjection, true);
  assert.equal(report.b2bValueStory.monthlyPriceUsd, 50);
  assert.ok(report.b2bValueStory.exceptionRescuedGmvInr > 0);
  assert.ok(report.exceptionBreakdown.autoSubstitutedCount >= 20);
  assert.ok(report.exceptionBreakdown.splitReleaseCount >= 10);
  assert.equal(report.exceptionBreakdown.creditHoldCount, 8);
});
