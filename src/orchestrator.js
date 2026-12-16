import crypto from 'node:crypto';
import { KeyedMutex } from './utils/asyncControl.js';
import { WholesaleLedger } from './domain/ledger.js';
import { LlmAgentEngine } from './llm/client.js';
import { LIVE_DEMO_SCENARIO } from './data/liveDemoScenario.js';

/**
 * Coordinates the end-to-end ClothLedger loop:
 * 1. Serializes mutations & memory loops per shopId (KeyedMutex) to prevent stock/credit races
 * 2. Recall + Reflect from Hindsight per-shop bank_id
 * 3. Run LLM agent (tool calling + safe fallbacks)
 * 4. Retain order outcome / exception resolution back to Hindsight
 */
export class ClothLedgerOrchestrator {
  constructor({ ledger, hindsight, llm }) {
    this.ledger = ledger;
    this.hindsight = hindsight;
    this.llm = llm;
    this.shopMutex = new KeyedMutex();
  }

  async getShopWorkspace(shopId, options = {}) {
    const shop = this.ledger.getShop(shopId);
    if (!shop) return null;

    const localMemories = this.hindsight.getLocalMemories(shopId);
    const shouldSkipRemoteRead = !options.refreshReflect && localMemories.length === 0;

    const recallRes = await this.hindsight.recall(
      shopId,
      `${shop.name} fabric substitution preferences credit policy delivery constraints exceptions`,
      { limit: 12, forceLocal: shouldSkipRemoteRead }
    );

    let reflectRes = !options.refreshReflect ? this.hindsight.getCachedReflection(shopId) : null;
    if (!reflectRes) {
      reflectRes = await this.hindsight.reflect(
        shopId,
        `Summarize active substitution rules, credit ceiling handling, and delivery constraints for ${shop.name}.`,
        { forceLocal: shouldSkipRemoteRead }
      );
    }

    return {
      shop,
      bankId: this.hindsight.getBankId(shopId),
      conversation: this.ledger.getConversation(shopId),
      memories: localMemories,
      recalled: recallRes.results,
      reflection: reflectRes,
      hindsightStatus: this.hindsight.getStatus()
    };
  }

  async refreshShopReflection(shopId) {
    const shop = this.ledger.getShop(shopId);
    if (!shop) return { error: `Unknown shop: ${shopId}`, statusCode: 404 };

    await this.hindsight.ensureBank(shop);
    const reflection = await this.hindsight.reflect(
      shopId,
      `Summarize active substitution rules, credit ceiling handling, and delivery constraints for ${shop.name}.`
    );
    return {
      bankId: this.hindsight.getBankId(shopId),
      reflection,
      hindsightStatus: this.hindsight.getStatus()
    };
  }

  async handleChatTurn({ shopId, message, retainOutcome = true }) {
    return this.shopMutex.withLock(shopId, async () => {
      const shop = this.ledger.getShop(shopId);
      if (!shop) {
        return { error: `Unknown shop: ${shopId}`, statusCode: 404 };
      }
      const trimmed = String(message || '').trim();
      if (!trimmed) {
        return { error: 'Message cannot be empty', statusCode: 400 };
      }

      await this.hindsight.ensureBank(shop);

      const turnNumber = this.ledger.incrementTurnCount(shopId);
      const userMsg = {
        id: `msg_${crypto.randomBytes(5).toString('hex')}`,
        role: 'user',
        content: trimmed,
        turn: turnNumber,
        timestamp: new Date().toISOString()
      };
      this.ledger.appendMessage(shopId, userMsg);

      // Step 1: Recall + Reflect BEFORE generating response
      const [recallRes, reflectRes] = await Promise.all([
        this.hindsight.recall(shopId, trimmed, { limit: 8 }),
        this.hindsight.reflect(
          shopId,
          `Given this incoming shop message: "${trimmed}", what substitution preferences, credit policies, or exception resolutions apply for ${shop.name}?`
        )
      ]);

      // Step 2: Generate agent response via configured LLM or fallback
      const history = this.ledger.getConversation(shopId).slice(0, -1);
      const agentOut = await this.llm.generateResponse({
        shop: this.ledger.getShop(shopId),
        userMessage: trimmed,
        recalledMemories: recallRes.results,
        reflectionText: reflectRes.text,
        conversationHistory: history
      });

      // Step 3: Retain new outcome/preference into Hindsight
      let retainRes = null;
      if (retainOutcome && agentOut.memorySummaryToRetain) {
        retainRes = await this.hindsight.retain(shopId, agentOut.memorySummaryToRetain, {
          turn: turnNumber,
          type: agentOut.orderCreated ? 'order_outcome' : 'exception_resolution',
          orderId: agentOut.orderCreated?.orderId || null
        });
      }

      const assistantMsg = {
        id: `msg_${crypto.randomBytes(5).toString('hex')}`,
        role: 'assistant',
        content: agentOut.reply,
        turn: turnNumber,
        timestamp: new Date().toISOString(),
        meta: {
          llmMode: agentOut.llmMode,
          modelUsed: agentOut.modelUsed || null,
          toolCalls: agentOut.toolCallsExecuted,
          orderCreated: agentOut.orderCreated,
          recalledCount: recallRes.results.length,
          hindsightMode: recallRes.mode,
          retainedMemoryId: retainRes?.memory?.id || null,
          memoryBankId: recallRes.bankId,
          recalledMemories: recallRes.results.map((memory) => ({
            id: memory.id,
            type: memory.metadata?.type || memory.type,
            text: memory.text,
            score: memory.score
          })),
          reflectionText: reflectRes.text,
          retainedMemoryText: retainRes?.memory?.text || null,
          priorOrderRecalled: recallRes.results.some((memory) =>
            memory.type === 'order_outcome' ||
            memory.metadata?.type === 'order_outcome' ||
            Boolean(memory.metadata?.orderId)
          )
        }
      };
      this.ledger.appendMessage(shopId, assistantMsg);

      return {
        turn: turnNumber,
        bankId: this.hindsight.getBankId(shopId),
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        shop: this.ledger.getShop(shopId),
        hindsightTrace: {
          recall: recallRes,
          reflect: reflectRes,
          retain: retainRes,
          allMemories: this.hindsight.getLocalMemories(shopId),
          hindsightStatus: this.hindsight.getStatus()
        }
      };
    });
  }

  async retainManualMemory({ shopId, content, type = 'preference' }) {
    return this.shopMutex.withLock(shopId, async () => {
      const shop = this.ledger.getShop(shopId);
      if (!shop) return { error: `Unknown shop: ${shopId}`, statusCode: 404 };
      const text = String(content || '').trim();
      if (!text) return { error: 'Memory content is required', statusCode: 400 };

      await this.hindsight.ensureBank(shop);
      const retainRes = await this.hindsight.retain(shopId, text, {
        type,
        source: 'manual-operator-retain'
      });
      const reflectRes = await this.hindsight.reflect(
        shopId,
        `Summarize updated rules and preferences for ${shop.name}.`
      );

      return {
        retain: retainRes,
        reflection: reflectRes,
        memories: this.hindsight.getLocalMemories(shopId),
        hindsightStatus: this.hindsight.getStatus()
      };
    });
  }

  async setDemoMode(shopId, mode) {
    return this.shopMutex.withLock(shopId, async () => {
      const shop = this.ledger.resetShop(shopId);
      if (!shop) return { error: `Unknown shop: ${shopId}`, statusCode: 404 };

      await this.hindsight.clearBank(shopId);

      if (mode === 'turn10') {
        await this.hindsight.ensureBank(shop);
        // Seed realistic Turns 2-9 in a single batched Hindsight call to save credits
        const batchItems = (shop.evolutionHistory || []).map((item) => ({
          content: item.content,
          timestamp: item.timestamp,
          metadata: {
            type: item.type,
            turn: item.turn,
            seededDemo: true
          }
        }));
        await this.hindsight.retainBatch(shopId, batchItems);
        this.ledger.setTurnCount(shopId, 9);
      } else {
        this.ledger.setTurnCount(shopId, 0);
      }

      return await this.getShopWorkspace(shopId, { refreshReflect: mode === 'turn10' });
    });
  }

  /** Reset the synthetic live walkthrough to fixture shop/catalog state. */
  async resetLiveDemo(scenarioId) {
    if (scenarioId !== LIVE_DEMO_SCENARIO.id) {
      return { error: 'Unknown live demo scenario', statusCode: 400 };
    }

    const shopIds = Object.keys(LIVE_DEMO_SCENARIO.shops).map(
      (key) => LIVE_DEMO_SCENARIO.shops[key]
    );
    const performReset = async () => {
      this.ledger.resetAll();
      await this.ledger.flush();
      const resetBanks = await Promise.all(shopIds.map(async (shopId) => {
        const shop = this.ledger.getShop(shopId);
        await this.hindsight.ensureBank(shop);
        return this.hindsight.clearBank(shopId);
      }));
      if (resetBanks.some((bank) => bank.remoteCleared === false)) {
        return {
          error: 'Local demo data reset, but at least one remote Hindsight bank could not be cleared. Check Hindsight status before continuing.',
          statusCode: 503
        };
      }

      return {
        scenario: LIVE_DEMO_SCENARIO,
        resetShops: shopIds,
        catalogRestored: true,
        hindsightBanksCleared: resetBanks.map(({ bankId, remoteCleared }) => ({
          bankId,
          local: true,
          remote: remoteCleared
        }))
      };
    };

    // Lock in stable order so concurrent chats/retains cannot race the global baseline reset.
    return this.shopMutex.withLock(shopIds[0], () =>
      this.shopMutex.withLock(shopIds[1], performReset)
    );
  }

  /**
   * Produces a live side-by-side Turn 1 (Cold Start) vs Turn 10 (Memory-Informed) comparison
   * using an isolated in-memory scratch ledger so live shop/catalog state is never mutated.
   */
  async compareTurn1VsTurn10(shopId) {
    const shop = this.ledger.getShop(shopId);
    if (!shop) return { error: `Unknown shop: ${shopId}`, statusCode: 404 };

    const promptTurn1 = shop.demoPrompts?.turn1 || 'Send our usual repeat order.';
    const promptTurn10 = shop.demoPrompts?.turn10 || promptTurn1;

    const scratchLedger1 = new WholesaleLedger({ statePath: null });
    scratchLedger1.catalog = JSON.parse(JSON.stringify(this.ledger.catalog));
    scratchLedger1.upsertShop(JSON.parse(JSON.stringify(shop)));
    const scratchLlm1 = new LlmAgentEngine({ llm: { enabled: false } }, scratchLedger1);

    const shopClone1 = scratchLedger1.getShop(shopId);
    const turn1Reflect = {
      mode: 'local-fallback',
      text: 'Cold-start bank (0 memories): No prior substitution preferences, credit policies, or dock constraints known.',
      basedOn: []
    };
    const turn1Response = scratchLlm1._deterministicFallback({
      shop: shopClone1,
      userMessage: promptTurn1,
      recalledMemories: [],
      reflectionText: turn1Reflect.text,
      snapshot: scratchLlm1._gatherGroundedSnapshot(shopClone1, promptTurn1)
    });

    const tempBankItems = (shop.evolutionHistory || []).map((ev, idx) => ({
      id: `sim_${idx + 1}`,
      type: ev.type,
      text: ev.content,
      score: 0.96 - idx * 0.03,
      timestamp: ev.timestamp
    }));

    const turn10Reflect =
      'Synthesized Shop Rules:\n' +
      tempBankItems.map((m) => `• [${m.type}] ${m.text}`).join('\n');

    const scratchLedger10 = new WholesaleLedger({ statePath: null });
    scratchLedger10.catalog = JSON.parse(JSON.stringify(this.ledger.catalog));
    scratchLedger10.upsertShop(JSON.parse(JSON.stringify(shop)));
    const scratchLlm10 = new LlmAgentEngine({ llm: { enabled: false } }, scratchLedger10);

    const shopClone10 = scratchLedger10.getShop(shopId);
    const turn10Response = scratchLlm10._deterministicFallback({
      shop: shopClone10,
      userMessage: promptTurn10,
      recalledMemories: tempBankItems,
      reflectionText: turn10Reflect,
      snapshot: scratchLlm10._gatherGroundedSnapshot(shopClone10, promptTurn10)
    });

    return {
      shopId,
      shopName: shop.name,
      bankId: this.hindsight.getBankId(shopId),
      comparisonSource: 'synthetic-fixture-history',
      turn1: {
        prompt: promptTurn1,
        recalledCount: 0,
        reflection: turn1Reflect.text,
        reply: turn1Response.reply,
        orderCreated: turn1Response.orderCreated
      },
      turn10: {
        prompt: promptTurn10,
        recalledCount: tempBankItems.length,
        recalledMemories: tempBankItems,
        reflection: turn10Reflect,
        reply: turn10Response.reply,
        orderCreated: turn10Response.orderCreated
      }
    };
  }

  getRuntimeMetrics() {
    return {
      activeShopLocks: this.shopMutex.activeCount(),
      llmLimiter: this.llm.getLimiterStats?.() || null,
      hindsightLimiter: this.hindsight.limiter?.stats?.() || null
    };
  }
}
