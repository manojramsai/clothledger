import { Readable, Writable } from 'node:stream';
import { getConfig } from '../src/config.js';
import { WholesaleLedger } from '../src/domain/ledger.js';
import { HindsightClient } from '../src/hindsight/client.js';
import { LlmAgentEngine } from '../src/llm/client.js';
import { ClothLedgerOrchestrator } from '../src/orchestrator.js';
import { createApp } from '../server.js';
import {
  SYNTHETIC_60_DATASET_META,
  SYNTHETIC_60_SHOPS,
  SYNTHETIC_60_DEALS
} from '../src/data/synthetic60Deals.js';

function createSimulatedHindsightFetch(delayMs = 4) {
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
          id: `syn60_mem_${remoteBanks.get(bankId).length + 1}`,
          text: item.content,
          type: item.metadata?.type || 'order_outcome',
          scores: { final: 0.94 }
        });
      }
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
    if (url.endsWith('/memories/recall')) {
      const bankItems = remoteBanks.get(bankId);
      // Prioritize durable preference/policy rules alongside recent outcomes (mirroring Hindsight relevance)
      const rules = bankItems.filter((i) => i.type === 'preference' || i.type === 'credit_policy');
      const recent = bankItems.filter((i) => i.type !== 'preference' && i.type !== 'credit_policy').slice(-6);
      const merged = [...rules, ...recent].slice(0, 10);
      return new Response(JSON.stringify({ results: merged }), { status: 200 });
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

function invokeJsonRoute(handler, method, urlPath, bodyObj) {
  const rawBody = JSON.stringify(bodyObj);
  const req = Readable.from([Buffer.from(rawBody)]);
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
}

function percentile(sorted, pct) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((pct / 100) * sorted.length));
  return sorted[idx];
}

export async function runSynthetic60DealBenchmark({ live = false, waveSize = 6 } = {}) {
  const baseCfg = getConfig();
  const config = live
    ? {
        ...baseCfg,
        hindsight: { ...baseCfg.hindsight, bankPrefix: 'clothledger-scale60', memoryPath: null }
      }
    : {
        port: 0,
        hindsight: {
          apiUrl: 'https://synthetic-hindsight.local',
          apiKey: 'hsk_synthetic_scale',
          bankPrefix: 'clothledger-scale60',
          timeoutMs: 5000,
          retainTimeoutMs: 5000,
          maxConcurrent: 4,
          memoryPath: null
        },
        llm: { enabled: false }
      };

  const ledger = new WholesaleLedger({ statePath: null, maxRecentOrders: 60 });
  // Ensure ample wholesale warehouse inventory for 60 synthetic deals while keeping CHD-401-IVR=0 & LIN-201-WHT=18
  const scaleStock = {
    'MDL-408-IVR': 1200,
    'BRC-515-EMR': 900,
    'LNC-209-WHT': 1200,
    'GZA-110-OXB': 900,
    'TRS-318-CHR': 900,
    'CMB-608-TER': 1200,
    'TNC-614-TER': 900
  };
  for (const [sku, qty] of Object.entries(scaleStock)) {
    const item = ledger.getCatalogSku(sku);
    if (item) item.stockQty = qty;
  }

  for (const shop of SYNTHETIC_60_SHOPS) {
    ledger.upsertShop({ ...shop });
  }

  const fetchImpl = live ? globalThis.fetch : createSimulatedHindsightFetch(4);
  const hindsight = new HindsightClient(config, fetchImpl, { memoryPath: null, maxConcurrent: 4 });
  const llm = new LlmAgentEngine(config, ledger, fetchImpl, { maxConcurrent: 4 });
  const orchestrator = new ClothLedgerOrchestrator({ ledger, hindsight, llm });
  const { handler } = createApp({ config, ledger, hindsight, llm, orchestrator });

  // Seed initial memories only for established dealers (cold-start onboarding shops stay at 0 memories for C1)
  for (const shop of SYNTHETIC_60_SHOPS) {
    if (shop.initialMemory) {
      await orchestrator.retainManualMemory({
        shopId: shop.id,
        type: shop.creditLimit <= 100000 || shop.outstandingBalance / shop.creditLimit > 0.85 ? 'credit_policy' : 'preference',
        content: shop.initialMemory
      });
    }
  }

  const startedAt = Date.now();
  const dealOutcomes = [];
  const checkpointBuckets = { C1: [], C2: [], C3: [], C4: [] };
  const checkpointOrder = ['C1', 'C2', 'C3', 'C4'];
  let postC1RulesRetained = false;

  for (const cp of checkpointOrder) {
    const cpDeals = SYNTHETIC_60_DEALS.filter((d) => d.checkpoint === cp);

    // After C1 completes, retain learned buyer preferences for the 3 cold-start onboarding dealers
    if (cp === 'C2' && !postC1RulesRetained) {
      postC1RulesRetained = true;
      for (const shop of SYNTHETIC_60_SHOPS) {
        if (shop.postC1LearnedRule) {
          await invokeJsonRoute(handler, 'POST', '/api/retain', {
            shopId: shop.id,
            type: shop.id === 'indore-suiting-arcade' ? 'credit_policy' : 'preference',
            content: shop.postC1LearnedRule
          });
        }
      }
    }

    for (let i = 0; i < cpDeals.length; i += waveSize) {
      const wave = cpDeals.slice(i, i + waveSize);
      const waveResults = await Promise.all(
        wave.map(async (deal) => {
          const t0 = Date.now();
          const res = await invokeJsonRoute(handler, 'POST', '/api/chat', {
            shopId: deal.shopId,
            message: deal.message,
            retainOutcome: true
          });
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
            orderStatus: order?.status || 'COLD_START_ESCALATION',
            exceptionAction: order?.exceptionAction || 'cold_start_clarification',
            orderedSkus: order ? order.items.map((x) => x.sku) : [],
            totalInr: order?.total || 0
          };
          checkpointBuckets[cp].push(entry);
          return entry;
        })
      );
      dealOutcomes.push(...waveResults);
    }
  }

  const totalElapsedMs = Date.now() - startedAt;
  const latencies = dealOutcomes.map((d) => d.latencyMs).sort((a, b) => a - b);
  const httpOkDeals = dealOutcomes.filter((d) => d.statusCode === 200);
  const coldStartEscalations = dealOutcomes.filter((d) => !d.orderId);
  const autoResolvedOrders = dealOutcomes.filter((d) => Boolean(d.orderId));

  const autoSubstituted = dealOutcomes.filter((d) => d.exceptionAction === 'substituted');
  const splitReleased = dealOutcomes.filter((d) => d.exceptionAction === 'split_release');
  const creditHolds = dealOutcomes.filter((d) => d.exceptionAction === 'credit_hold');
  const standardConfirmed = dealOutcomes.filter((d) => d.exceptionAction === 'standard');

  const totalGmvInr = dealOutcomes.reduce((sum, d) => sum + d.totalInr, 0);
  const rescuedRevenueInr = dealOutcomes
    .filter((d) => d.exceptionAction === 'substituted' || d.exceptionAction === 'split_release')
    .reduce((sum, d) => sum + d.totalInr, 0);

  // Per-dealer repeat order recognition report across C1 -> C4
  const sameDealerRepeatRecognition = SYNTHETIC_60_SHOPS.map((shop) => {
    const dealerDeals = dealOutcomes.filter((d) => d.shopId === shop.id);
    const firstDeal = dealerDeals[0];
    const lastDeal = dealerDeals[dealerDeals.length - 1];
    const c2ToC4Repeats = dealerDeals.filter((d) => d.checkpoint !== 'C1');
    const c2ToC4Resolved = c2ToC4Repeats.filter((d) => Boolean(d.orderId));
    return {
      shopId: shop.id,
      shopName: shop.name,
      onboardingType: shop.initialMemory ? 'pre-seeded' : 'cold-start-learned-mid-run',
      totalDeals: dealerDeals.length,
      firstDealRecalled: firstDeal?.recalledCount || 0,
      firstDealOutcome: firstDeal?.orderStatus || 'NONE',
      lastDealRecalled: lastDeal?.recalledCount || 0,
      lastDealOutcome: lastDeal?.orderStatus || 'NONE',
      recallGrowth: (lastDeal?.recalledCount || 0) - (firstDeal?.recalledCount || 0),
      c2ToC4RepeatOrdersResolved: `${c2ToC4Resolved.length}/${c2ToC4Repeats.length}`,
      dealerGmvInr: dealerDeals.reduce((s, d) => s + d.totalInr, 0)
    };
  });

  const checkpoints = Object.fromEntries(
    Object.entries(checkpointBuckets).map(([cp, items]) => [
      cp,
      {
        deals: items.length,
        avgRecalledMemories: Number(
          (items.reduce((s, x) => s + x.recalledCount, 0) / Math.max(1, items.length)).toFixed(2)
        ),
        ordersResolved: items.filter((x) => Boolean(x.orderId)).length,
        coldStartEscalations: items.filter((x) => !x.orderId).length
      }
    ])
  );

  // Conservative synthetic ROI model vs $50/month (~₹4,250/mo) subscription
  const exceptionsResolved = autoSubstituted.length + splitReleased.length + creditHolds.length;
  const opsHoursSaved = Number(((exceptionsResolved * 12) / 60).toFixed(1));
  const subscriptionUsd = 50;
  const subscriptionInr = 4250;
  const rescuedMultiple = Number((rescuedRevenueInr / subscriptionInr).toFixed(1));

  return {
    meta: SYNTHETIC_60_DATASET_META,
    mode: live ? 'live' : 'synthetic-http-simulation',
    totals: {
      dealsAttempted: dealOutcomes.length,
      http200Count: httpOkDeals.length,
      ordersResolvedCount: autoResolvedOrders.length,
      coldStartEscalationsCount: coldStartEscalations.length,
      failedDeals: dealOutcomes.length - httpOkDeals.length,
      shopsCount: SYNTHETIC_60_SHOPS.length,
      totalElapsedMs,
      throughputDealsPerSec: Number((dealOutcomes.length / Math.max(0.001, totalElapsedMs / 1000)).toFixed(1)),
      latencyP50Ms: percentile(latencies, 50),
      latencyP95Ms: percentile(latencies, 95)
    },
    memoryCheckpoints: checkpoints,
    sameDealerRepeatRecognition,
    exceptionBreakdown: {
      autoSubstitutedCount: autoSubstituted.length,
      splitReleaseCount: splitReleased.length,
      creditHoldCount: creditHolds.length,
      standardConfirmedCount: standardConfirmed.length,
      coldStartEscalationsCount: coldStartEscalations.length
    },
    b2bValueStory: {
      syntheticProjection: true,
      note: 'Derived strictly from synthetic 60-deal benchmark across 12 synthetic dealers.',
      monthlyPriceUsd: subscriptionUsd,
      monthlyPriceApproxInr: subscriptionInr,
      totalGmvProcessedInr: totalGmvInr,
      exceptionRescuedGmvInr: rescuedRevenueInr,
      exceptionsResolvedAutomatically: exceptionsResolved,
      estimatedOpsHoursSaved: opsHoursSaved,
      rescuedGmvToSubscriptionMultiple: `${rescuedMultiple}x`
    },
    hindsightCalls: hindsight.getStatus().apiCalls
  };
}

const isCli = process.argv[1] && process.argv[1].endsWith('benchmark-60-deals.mjs');
if (isCli) {
  const live = process.argv.includes('--live');
  runSynthetic60DealBenchmark({ live })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (report.totals.failedDeals > 0) process.exitCode = 1;
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
