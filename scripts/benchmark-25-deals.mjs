import { Readable, Writable } from 'node:stream';
import { getConfig } from '../src/config.js';
import { WholesaleLedger } from '../src/domain/ledger.js';
import { HindsightClient } from '../src/hindsight/client.js';
import { LlmAgentEngine } from '../src/llm/client.js';
import { ClothLedgerOrchestrator } from '../src/orchestrator.js';
import { createApp } from '../server.js';
import {
  SYNTHETIC_DATASET_META,
  SYNTHETIC_SHOPS,
  SYNTHETIC_25_DEALS
} from '../src/data/synthetic25Deals.js';

function createSimulatedHindsightFetch(delayMs = 5) {
  const remoteBanks = new Map();
  return async (url, init) => {
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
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
          id: `syn_mem_${remoteBanks.get(bankId).length + 1}`,
          text: item.content,
          type: item.metadata?.type || 'order_outcome',
          scores: { final: 0.93 }
        });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
    if (url.endsWith('/memories/recall')) {
      return new Response(JSON.stringify({ results: remoteBanks.get(bankId).slice(-8) }), {
        status: 200
      });
    }
    if (url.endsWith('/reflect')) {
      const items = remoteBanks.get(bankId);
      return new Response(
        JSON.stringify({
          text: items.length ? items.map((i) => i.text).join(' | ') : 'Cold start',
          based_on: { memories: items.slice(-4) }
        }),
        { status: 200 }
      );
    }
    return new Response('{}', { status: 200 });
  };
}

function invokeHttpChat(handler, shopId, message) {
  const rawBody = JSON.stringify({ shopId, message, retainOutcome: true });
  const req = Readable.from([Buffer.from(rawBody)]);
  req.method = 'POST';
  req.url = '/api/chat';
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
}

function percentile(sorted, pct) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((pct / 100) * sorted.length));
  return sorted[idx];
}

export async function runSynthetic25DealBenchmark({ live = false, waveSize = 5 } = {}) {
  const baseCfg = getConfig();
  const config = live
    ? {
        ...baseCfg,
        hindsight: { ...baseCfg.hindsight, bankPrefix: 'clothledger-bench25', memoryPath: null }
      }
    : {
        port: 0,
        hindsight: {
          apiUrl: 'https://synthetic-hindsight.local',
          apiKey: 'hsk_synthetic',
          bankPrefix: 'clothledger-bench25',
          timeoutMs: 5000,
          retainTimeoutMs: 5000,
          maxConcurrent: 4,
          memoryPath: null
        },
        llm: { enabled: false }
      };

  const ledger = new WholesaleLedger({ statePath: null });
  // Ensure generous wholesale warehouse stock for 25-deal synthetic benchmark while keeping CHD-401-IVR=0 & LIN-201-WHT=18
  const stockBoosts = {
    'MDL-408-IVR': 400,
    'BRC-515-EMR': 300,
    'LNC-209-WHT': 500,
    'GZA-110-OXB': 300,
    'TRS-318-CHR': 300,
    'CMB-608-TER': 500,
    'TNC-614-TER': 300
  };
  for (const [sku, qty] of Object.entries(stockBoosts)) {
    const item = ledger.getCatalogSku(sku);
    if (item) item.stockQty = qty;
  }

  for (const shop of SYNTHETIC_SHOPS) {
    ledger.upsertShop({ ...shop });
  }

  const fetchImpl = live ? globalThis.fetch : createSimulatedHindsightFetch(5);
  const hindsight = new HindsightClient(config, fetchImpl, { memoryPath: null, maxConcurrent: 4 });
  const llm = new LlmAgentEngine(config, ledger, fetchImpl, { maxConcurrent: 4 });
  const orchestrator = new ClothLedgerOrchestrator({ ledger, hindsight, llm });
  const { handler } = createApp({ config, ledger, hindsight, llm, orchestrator });

  // Seed initial memories per shop
  for (const shop of SYNTHETIC_SHOPS) {
    await orchestrator.retainManualMemory({
      shopId: shop.id,
      type: 'preference',
      content: shop.seedMemory
    });
  }

  const startedAt = Date.now();
  const dealOutcomes = [];
  const checkpointStats = { C1: [], C2: [], C3: [] };

  // Execute 25 deals in concurrent waves of waveSize (simulating realistic busy wholesale desk bursts)
  for (let i = 0; i < SYNTHETIC_25_DEALS.length; i += waveSize) {
    const wave = SYNTHETIC_25_DEALS.slice(i, i + waveSize);
    const waveResults = await Promise.all(
      wave.map(async (deal) => {
        const t0 = Date.now();
        const res = await invokeHttpChat(handler, deal.shopId, deal.message);
        const latencyMs = Date.now() - t0;
        const order = res.body?.assistantMessage?.meta?.orderCreated || null;
        const recalledCount = res.body?.hindsightTrace?.recall?.results?.length || 0;
        const entry = {
          dealId: deal.dealId,
          shopId: deal.shopId,
          category: deal.category,
          checkpoint: deal.checkpoint,
          statusCode: res.statusCode,
          latencyMs,
          recalledCount,
          orderId: order?.orderId || null,
          orderStatus: order?.status || 'NONE',
          exceptionAction: order?.exceptionAction || 'none',
          totalInr: order?.total || 0
        };
        checkpointStats[deal.checkpoint].push(entry);
        return entry;
      })
    );
    dealOutcomes.push(...waveResults);
  }

  const totalElapsedMs = Date.now() - startedAt;
  const latencies = dealOutcomes.map((d) => d.latencyMs).sort((a, b) => a - b);

  const succeeded = dealOutcomes.filter((d) => d.statusCode === 200 && d.orderId);
  const autoSubstituted = dealOutcomes.filter((d) => d.exceptionAction === 'substituted');
  const splitReleased = dealOutcomes.filter((d) => d.exceptionAction === 'split_release');
  const creditHolds = dealOutcomes.filter((d) => d.exceptionAction === 'credit_hold');
  const totalGmvInr = dealOutcomes.reduce((sum, d) => sum + d.totalInr, 0);
  const rescuedRevenueInr = dealOutcomes
    .filter((d) => d.exceptionAction === 'substituted' || d.exceptionAction === 'split_release')
    .reduce((sum, d) => sum + d.totalInr, 0);

  // Conservative operational ROI model for $50/month (~₹4,250/mo) B2B value story
  const exceptionsResolved = autoSubstituted.length + splitReleased.length + creditHolds.length;
  const minutesSavedPerException = 12;
  const opsHoursSaved = Number(((exceptionsResolved * minutesSavedPerException) / 60).toFixed(1));
  const subscriptionUsd = 50;
  const subscriptionInr = 4250;
  const valueMultipleOnRescuedGmv = Number((rescuedRevenueInr / subscriptionInr).toFixed(1));

  const checkpoints = Object.fromEntries(
    Object.entries(checkpointStats).map(([cp, items]) => [
      cp,
      {
        deals: items.length,
        avgRecalledMemories: Number(
          (items.reduce((s, x) => s + x.recalledCount, 0) / Math.max(1, items.length)).toFixed(2)
        ),
        ordersResolved: items.filter((x) => Boolean(x.orderId)).length
      }
    ])
  );

  return {
    meta: SYNTHETIC_DATASET_META,
    mode: live ? 'live' : 'synthetic-http-simulation',
    totals: {
      dealsAttempted: dealOutcomes.length,
      dealsSucceeded: succeeded.length,
      failedDeals: dealOutcomes.length - succeeded.length,
      shopsCount: SYNTHETIC_SHOPS.length,
      totalElapsedMs,
      throughputDealsPerSec: Number((dealOutcomes.length / Math.max(0.001, totalElapsedMs / 1000)).toFixed(1)),
      latencyP50Ms: percentile(latencies, 50),
      latencyP95Ms: percentile(latencies, 95)
    },
    memoryCheckpoints: checkpoints,
    exceptionBreakdown: {
      autoSubstitutedCount: autoSubstituted.length,
      splitReleaseCount: splitReleased.length,
      creditHoldCount: creditHolds.length,
      standardConfirmedCount: dealOutcomes.filter((d) => d.exceptionAction === 'standard').length
    },
    b2bValueStory: {
      monthlyPriceUsd: subscriptionUsd,
      monthlyPriceApproxInr: subscriptionInr,
      totalGmvProcessedInr: totalGmvInr,
      exceptionRescuedGmvInr: rescuedRevenueInr,
      exceptionsResolvedAutomatically: exceptionsResolved,
      estimatedOpsHoursSaved: opsHoursSaved,
      rescuedGmvToSubscriptionMultiple: `${valueMultipleOnRescuedGmv}x`
    },
    hindsightCalls: hindsight.getStatus().apiCalls,
    dealOutcomes
  };
}

const isCli = process.argv[1] && process.argv[1].endsWith('benchmark-25-deals.mjs');
if (isCli) {
  const live = process.argv.includes('--live');
  runSynthetic25DealBenchmark({ live })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (report.totals.failedDeals > 0) process.exitCode = 1;
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
