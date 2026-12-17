import { Readable, Writable } from 'node:stream';
import { getConfig } from '../src/config.js';
import { WholesaleLedger } from '../src/domain/ledger.js';
import { HindsightClient } from '../src/hindsight/client.js';
import { LlmAgentEngine } from '../src/llm/client.js';
import { ClothLedgerOrchestrator } from '../src/orchestrator.js';
import { createApp } from '../server.js';
import {
  SYNTHETIC_120_DATASET_META,
  SYNTHETIC_120_SHOPS,
  SYNTHETIC_120_DEALS
} from '../src/data/synthetic120Deals.js';

function createSimulatedHindsightFetch(delayMs = 3) {
  const remoteBanks = new Map();
  let currentInflight = 0;
  let peakInflight = 0;

  const fetchImpl = async (url, init) => {
    currentInflight += 1;
    if (currentInflight > peakInflight) peakInflight = currentInflight;

    try {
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
            id: `syn120_mem_${remoteBanks.get(bankId).length + 1}`,
            text: item.content,
            type: item.metadata?.type || 'order_outcome',
            scores: { final: 0.95 }
          });
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (url.endsWith('/memories/recall')) {
        const bankItems = remoteBanks.get(bankId);
        // Prioritize durable rules alongside growing episodic outcomes (mirroring Hindsight relevance)
        const rules = bankItems.filter((i) => i.type === 'preference' || i.type === 'credit_policy');
        const recent = bankItems
          .filter((i) => i.type !== 'preference' && i.type !== 'credit_policy')
          .slice(-8);
        const merged = [...rules, ...recent].slice(0, 12);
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
    } finally {
      currentInflight -= 1;
    }
  };

  fetchImpl.getStats = () => ({
    peakInflight,
    banksCreated: remoteBanks.size,
    getBankSize: (bankId) => (remoteBanks.get(bankId) || []).length
  });

  return fetchImpl;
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

function buildIsolatedHarness({ live, bankPrefix, maxConcurrent, simDelayMs }) {
  const baseCfg = getConfig();
  const config = live
    ? {
        ...baseCfg,
        hindsight: { ...baseCfg.hindsight, bankPrefix, memoryPath: null, maxConcurrent }
      }
    : {
        port: 0,
        hindsight: {
          apiUrl: 'https://synthetic-hindsight.local',
          apiKey: 'hsk_synthetic_120',
          bankPrefix,
          timeoutMs: 5000,
          retainTimeoutMs: 5000,
          maxConcurrent,
          memoryPath: null
        },
        llm: { enabled: false }
      };

  const ledger = new WholesaleLedger({ statePath: null, maxRecentOrders: 120 });
  // Keep stockout SKUs (CHD-401-IVR=0, LIN-201-WHT=18) untouched while sizing warehouse inventory for 120 deals
  const scaleStock = {
    'MDL-408-IVR': 3000,
    'BRC-512-EMR': 2000,
    'BRC-515-EMR': 2500,
    'LNC-209-WHT': 3000,
    'GZA-110-OXB': 2500,
    'TRS-318-CHR': 2500,
    'RYN-601-TER': 2000,
    'CMB-608-TER': 3500,
    'TNC-614-TER': 2500
  };
  for (const [sku, qty] of Object.entries(scaleStock)) {
    const item = ledger.getCatalogSku(sku);
    if (item) item.stockQty = qty;
  }

  for (const shop of SYNTHETIC_120_SHOPS) {
    ledger.upsertShop({ ...shop });
  }

  const fetchImpl = live ? globalThis.fetch : createSimulatedHindsightFetch(simDelayMs);
  const hindsight = new HindsightClient(config, fetchImpl, {
    memoryPath: null,
    maxConcurrent
  });
  const llm = new LlmAgentEngine(config, ledger, fetchImpl, { maxConcurrent });
  const orchestrator = new ClothLedgerOrchestrator({ ledger, hindsight, llm });
  const { handler } = createApp({ config, ledger, hindsight, llm, orchestrator });

  return { config, ledger, hindsight, orchestrator, handler, fetchImpl };
}

async function executeLoadPass({ live, waveSize, bankPrefix, maxConcurrent, simDelayMs }) {
  const { ledger, hindsight, orchestrator, handler, fetchImpl } = buildIsolatedHarness({
    live,
    bankPrefix,
    maxConcurrent,
    simDelayMs
  });

  for (const shop of SYNTHETIC_120_SHOPS) {
    if (shop.initialMemory) {
      const isCreditRule =
        shop.creditLimit <= 100000 || shop.outstandingBalance / shop.creditLimit > 0.85;
      await orchestrator.retainManualMemory({
        shopId: shop.id,
        type: isCreditRule ? 'credit_policy' : 'preference',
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
    const cpDeals = SYNTHETIC_120_DEALS.filter((d) => d.checkpoint === cp);

    if (cp === 'C2' && !postC1RulesRetained) {
      postC1RulesRetained = true;
      for (const shop of SYNTHETIC_120_SHOPS) {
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
          const reply = res.body?.assistantMessage?.content || '';
          const order = res.body?.assistantMessage?.meta?.orderCreated || null;
          const recalledCount = res.body?.hindsightTrace?.recall?.results?.length || 0;
          const storedMemoryCount = (res.body?.hindsightTrace?.allMemories || []).length;

          const entry = {
            dealId: deal.dealId,
            shopId: deal.shopId,
            category: deal.category,
            checkpoint: deal.checkpoint,
            statusCode: res.statusCode,
            latencyMs,
            recalledCount,
            storedMemoryCount,
            orderId: order?.orderId || null,
            orderStatus: order?.status || 'COLD_START_ESCALATION',
            exceptionAction: order?.exceptionAction || 'cold_start_clarification',
            orderedSkus: order ? order.items.map((x) => x.sku) : [],
            totalInr: order?.total || 0,
            triggeredStockoutSub: /Auto-Resolved Stockout/i.test(reply),
            triggeredQualityBanSub: /Quality Policy Applied/i.test(reply),
            triggeredDyeLotUpgrade: /Dye-Lot Memory Applied/i.test(reply)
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

  // Verify KeyedMutex turn integrity per dealer
  let keyedMutexVerified = true;
  for (const shop of SYNTHETIC_120_SHOPS) {
    const expectedTurns = SYNTHETIC_120_DEALS.filter((d) => d.shopId === shop.id).length;
    const actualTurns = ledger.getShop(shop.id)?.turnCount || 0;
    if (actualTurns !== expectedTurns) {
      keyedMutexVerified = false;
    }
  }

  const simStats = typeof fetchImpl.getStats === 'function' ? fetchImpl.getStats() : null;

  return {
    dealOutcomes,
    checkpointBuckets,
    totalElapsedMs,
    throughputDealsPerSec: Number(
      (dealOutcomes.length / Math.max(0.001, totalElapsedMs / 1000)).toFixed(1)
    ),
    latencyP50Ms: percentile(latencies, 50),
    latencyP95Ms: percentile(latencies, 95),
    concurrencyLimiterPeak: simStats?.peakInflight ?? null,
    concurrencyCap: maxConcurrent,
    keyedMutexVerified,
    hindsightCalls: hindsight.getStatus().apiCalls
  };
}

/**
 * Runs the 120-deal synthetic benchmark across 16 synthetic dealers in concurrent waves
 * and optionally compares against a 120-deal sequential baseline on an isolated harness.
 */
export async function runSynthetic120DealBenchmark({
  live = false,
  waveSize = 16,
  maxConcurrent = 4,
  includeSequentialBaseline = true,
  simDelayMs = 3
} = {}) {
  const concurrentPass = await executeLoadPass({
    live,
    waveSize,
    bankPrefix: 'clothledger-scale120-conc',
    maxConcurrent,
    simDelayMs
  });

  const dealOutcomes = concurrentPass.dealOutcomes;
  const httpOkDeals = dealOutcomes.filter((d) => d.statusCode === 200);
  const coldStartEscalations = dealOutcomes.filter((d) => !d.orderId);
  const autoResolvedOrders = dealOutcomes.filter((d) => Boolean(d.orderId));

  const autoSubstituted = dealOutcomes.filter((d) => d.exceptionAction === 'substituted');
  const splitReleased = dealOutcomes.filter((d) => d.exceptionAction === 'split_release');
  const creditHolds = dealOutcomes.filter((d) => d.exceptionAction === 'credit_hold');
  const standardConfirmed = dealOutcomes.filter((d) => d.exceptionAction === 'standard');

  const stockoutSubCount = dealOutcomes.filter((d) => d.triggeredStockoutSub).length;
  const qualityBanSubCount = dealOutcomes.filter((d) => d.triggeredQualityBanSub).length;
  const dyeLotUpgradeCount = dealOutcomes.filter((d) => d.triggeredDyeLotUpgrade).length;

  const totalGmvInr = dealOutcomes.reduce((sum, d) => sum + d.totalInr, 0);
  const rescuedRevenueInr = dealOutcomes
    .filter((d) => d.exceptionAction === 'substituted' || d.exceptionAction === 'split_release')
    .reduce((sum, d) => sum + d.totalInr, 0);

  const sameDealerRepeatRecognition = SYNTHETIC_120_SHOPS.map((shop) => {
    const dealerDeals = dealOutcomes.filter((d) => d.shopId === shop.id);
    const firstDeal = dealerDeals[0];
    const lastDeal = dealerDeals[dealerDeals.length - 1];
    const c2ToC4Repeats = dealerDeals.filter((d) => d.checkpoint !== 'C1');
    const c2ToC4Resolved = c2ToC4Repeats.filter((d) => Boolean(d.orderId));
    return {
      shopId: shop.id,
      shopName: shop.name,
      city: shop.city,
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
    Object.entries(concurrentPass.checkpointBuckets).map(([cp, items]) => [
      cp,
      {
        deals: items.length,
        avgRecalledMemories: Number(
          (items.reduce((s, x) => s + x.recalledCount, 0) / Math.max(1, items.length)).toFixed(2)
        ),
        avgBankMemoriesStored: Number(
          (items.reduce((s, x) => s + x.storedMemoryCount, 0) / Math.max(1, items.length)).toFixed(2)
        ),
        ordersResolved: items.filter((x) => Boolean(x.orderId)).length,
        coldStartEscalations: items.filter((x) => !x.orderId).length
      }
    ])
  );

  let loadComparison = {
    syntheticComparisonNotice:
      'SYNTHETIC LOAD BENCHMARK — in-process Node HTTP handler with simulated Hindsight latency, not production SLA.',
    concurrentWave: {
      waveSize,
      totalElapsedMs: concurrentPass.totalElapsedMs,
      throughputDealsPerSec: concurrentPass.throughputDealsPerSec,
      latencyP50Ms: concurrentPass.latencyP50Ms,
      latencyP95Ms: concurrentPass.latencyP95Ms,
      http200Count: httpOkDeals.length,
      ordersResolvedCount: autoResolvedOrders.length,
      concurrencyLimiterPeak: concurrentPass.concurrencyLimiterPeak,
      concurrencyCap: concurrentPass.concurrencyCap,
      keyedMutexVerified: concurrentPass.keyedMutexVerified
    },
    sequentialBaseline: null
  };

  if (includeSequentialBaseline) {
    const seqPass = await executeLoadPass({
      live,
      waveSize: 1,
      bankPrefix: 'clothledger-scale120-seq',
      maxConcurrent,
      simDelayMs
    });
    const seqMap = new Map(seqPass.dealOutcomes.map((d) => [d.dealId, d]));
    let parityMatches = 0;
    for (const d of dealOutcomes) {
      const seqD = seqMap.get(d.dealId);
      if (
        seqD &&
        seqD.exceptionAction === d.exceptionAction &&
        JSON.stringify(seqD.orderedSkus) === JSON.stringify(d.orderedSkus)
      ) {
        parityMatches += 1;
      }
    }
    const speedup = Number(
      (seqPass.totalElapsedMs / Math.max(1, concurrentPass.totalElapsedMs)).toFixed(2)
    );
    loadComparison.sequentialBaseline = {
      waveSize: 1,
      totalElapsedMs: seqPass.totalElapsedMs,
      throughputDealsPerSec: seqPass.throughputDealsPerSec,
      latencyP50Ms: seqPass.latencyP50Ms,
      latencyP95Ms: seqPass.latencyP95Ms,
      http200Count: seqPass.dealOutcomes.filter((d) => d.statusCode === 200).length,
      ordersResolvedCount: seqPass.dealOutcomes.filter((d) => Boolean(d.orderId)).length,
      parityMatched: parityMatches === dealOutcomes.length,
      outcomeParityWithConcurrent: `${parityMatches}/${dealOutcomes.length}`
    };
    loadComparison.concurrentSpeedupFactor = `${speedup}x`;
  } else {
    loadComparison.sequentialBaseline = {
      skipped: true,
      reason: live
        ? 'Skipped extra live pass to conserve Hindsight credits (pass --with-sequential to force both passes).'
        : 'Skipped via --concurrent-only flag.'
    };
  }

  // Conservative SYNTHETIC operational ROI projection vs $50/month (~₹4,250/mo) B2B subscription
  const exceptionsResolved = autoSubstituted.length + splitReleased.length + creditHolds.length;
  const opsHoursSaved = Number(((exceptionsResolved * 12) / 60).toFixed(1));
  const subscriptionUsd = 50;
  const subscriptionInr = 4250;
  const rescuedMultiple = Number((rescuedRevenueInr / subscriptionInr).toFixed(1));

  return {
    meta: SYNTHETIC_120_DATASET_META,
    mode: live ? 'live-hindsight-synthetic-deals' : 'synthetic-http-simulation',
    totals: {
      synthetic: true,
      dealsAttempted: dealOutcomes.length,
      http200Count: httpOkDeals.length,
      ordersResolvedCount: autoResolvedOrders.length,
      coldStartEscalationsCount: coldStartEscalations.length,
      failedDeals: dealOutcomes.length - httpOkDeals.length,
      shopsCount: SYNTHETIC_120_SHOPS.length,
      totalElapsedMs: concurrentPass.totalElapsedMs,
      throughputDealsPerSec: concurrentPass.throughputDealsPerSec,
      latencyP50Ms: concurrentPass.latencyP50Ms,
      latencyP95Ms: concurrentPass.latencyP95Ms,
      keyedMutexVerified: concurrentPass.keyedMutexVerified,
      concurrencyLimiterPeak: concurrentPass.concurrencyLimiterPeak
    },
    loadComparison,
    memoryCheckpoints: checkpoints,
    sameDealerRepeatRecognition,
    exceptionBreakdown: {
      synthetic: true,
      autoSubstitutedOrdersCount: autoSubstituted.length,
      ruleApplicationsDetail: {
        stockoutAutoSubstitutions: stockoutSubCount,
        shrinkageQualityBanSubstitutions: qualityBanSubCount,
        dyeLotUpgradeSubstitutions: dyeLotUpgradeCount
      },
      splitReleaseCount: splitReleased.length,
      creditHoldCount: creditHolds.length,
      standardConfirmedCount: standardConfirmed.length,
      coldStartEscalationsCount: coldStartEscalations.length
    },
    b2bValueStory: {
      syntheticProjection: true,
      disclaimer:
        'SYNTHETIC BENCHMARK ROI ONLY — derived strictly from 120 synthetic cloth deals across 16 synthetic dealers.',
      monthlyPriceUsd: subscriptionUsd,
      monthlyPriceApproxInr: subscriptionInr,
      totalSyntheticGmvProcessedInr: totalGmvInr,
      syntheticExceptionRescuedGmvInr: rescuedRevenueInr,
      syntheticExceptionsResolvedAutomatically: exceptionsResolved,
      estimatedOpsHoursSaved: opsHoursSaved,
      syntheticRescuedGmvToSubscriptionMultiple: `${rescuedMultiple}x`
    },
    hindsightCalls: concurrentPass.hindsightCalls
  };
}

const isCli = process.argv[1] && process.argv[1].endsWith('benchmark-120-deals.mjs');
if (isCli) {
  const live = process.argv.includes('--live');
  const skipSeq = process.argv.includes('--concurrent-only');
  const forceSeqLive = process.argv.includes('--with-sequential');
  const waveArg = process.argv.find((a) => a.startsWith('--wave-size='));
  const waveSize = waveArg ? Math.max(1, Number(waveArg.split('=')[1]) || 16) : 16;

  runSynthetic120DealBenchmark({
    live,
    waveSize,
    includeSequentialBaseline: !skipSeq && (!live || forceSeqLive)
  })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      const seqFailed =
        report.loadComparison.sequentialBaseline &&
        !report.loadComparison.sequentialBaseline.skipped &&
        (!report.loadComparison.sequentialBaseline.parityMatched ||
          report.loadComparison.sequentialBaseline.http200Count !== report.totals.dealsAttempted);
      if (report.totals.failedDeals > 0 || !report.totals.keyedMutexVerified || seqFailed) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
