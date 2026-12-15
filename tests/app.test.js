import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable, Writable } from 'node:stream';
import { getConfig } from '../src/config.js';
import { HindsightClient } from '../src/hindsight/client.js';
import { WholesaleLedger } from '../src/domain/ledger.js';
import { LlmAgentEngine } from '../src/llm/client.js';
import { createApp } from '../server.js';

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
        timeoutMs: 3000
      }
    },
    fakeFetch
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
  const ledger = new WholesaleLedger();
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
  const { handler } = createApp({
    config: {
      port: 0,
      hindsight: { apiUrl: '', apiKey: '', bankPrefix: 'clothledger-test', timeoutMs: 2000, enabled: false },
      llm: { enabled: false, baseUrl: '', apiKey: '', model: 'openai/gpt-oss-120b', fallbackModel: 'qwen/qwen3-32b' }
    }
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

  const ledger = new WholesaleLedger();
  const shop = ledger.getShop('noor-apparel-hub');
  const client = new HindsightClient(
    {
      hindsight: {
        apiUrl: 'https://api.hindsight.ai',
        apiKey: 'hsk_test',
        bankPrefix: 'clothledger',
        timeoutMs: 3000
      }
    },
    fakeFetch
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
  const ledger = new WholesaleLedger();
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
