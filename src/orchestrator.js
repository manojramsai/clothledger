import crypto from 'node:crypto';

/**
 * Coordinates the end-to-end ClothLedger loop:
 * 1. Recall + Reflect from Hindsight per-shop bank_id
 * 2. Run LLM agent (tool calling + safe fallbacks)
 * 3. Retain order outcome / exception resolution back to Hindsight
 */
export class ClothLedgerOrchestrator {
  constructor({ ledger, hindsight, llm }) {
    this.ledger = ledger;
    this.hindsight = hindsight;
    this.llm = llm;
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
      shop,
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
        retainedMemoryId: retainRes?.memory?.id || null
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
  }

  async retainManualMemory({ shopId, content, type = 'preference' }) {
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
  }

  async setDemoMode(shopId, mode) {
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
  }

  /**
   * Produces a live side-by-side Turn 1 (Cold Start) vs Turn 10 (Memory-Informed) comparison
   * using isolated shop clones so live stock/balance and Hindsight credits are untouched.
   */
  async compareTurn1VsTurn10(shopId) {
    const shop = this.ledger.getShop(shopId);
    if (!shop) return { error: `Unknown shop: ${shopId}`, statusCode: 404 };

    const promptTurn1 = shop.demoPrompts?.turn1 || 'Send our usual repeat order.';
    const promptTurn10 = shop.demoPrompts?.turn10 || promptTurn1;

    const shopClone1 = JSON.parse(JSON.stringify(shop));
    const turn1Reflect = {
      mode: 'local-fallback',
      text: 'Cold-start bank (0 memories): No prior substitution preferences, credit policies, or dock constraints known.',
      basedOn: []
    };
    const turn1Response = this.llm._deterministicFallback({
      shop: shopClone1,
      userMessage: promptTurn1,
      recalledMemories: [],
      reflectionText: turn1Reflect.text,
      snapshot: this.llm._gatherGroundedSnapshot(shopClone1, promptTurn1)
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

    const originalCatalog = JSON.parse(JSON.stringify(this.ledger.catalog));
    const originalShop = JSON.parse(JSON.stringify(this.ledger.shops.get(shopId)));
    let turn10Response;
    try {
      const shopClone10 = JSON.parse(JSON.stringify(shop));
      const snapshot10 = this.llm._gatherGroundedSnapshot(shopClone10, promptTurn10);
      turn10Response = this.llm._deterministicFallback({
        shop: shopClone10,
        userMessage: promptTurn10,
        recalledMemories: tempBankItems,
        reflectionText: turn10Reflect,
        snapshot: snapshot10
      });
    } finally {
      this.ledger.catalog = originalCatalog;
      this.ledger.shops.set(shopId, originalShop);
      this.ledger._saveState();
    }

    return {
      shopId,
      shopName: shop.name,
      bankId: this.hindsight.getBankId(shopId),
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
}
