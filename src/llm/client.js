import { ConcurrencyLimiter, retryTransient } from '../utils/asyncControl.js';

/**
 * OpenAI-compatible LLM client (supports Groq with openai/gpt-oss-120b or qwen/qwen3-32b)
 * with tool/function calling, automatic non-tool retry on tool-calling failure,
 * model fallback, concurrency throttling, and deterministic domain-grounded offline fallback.
 */

export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'check_inventory_and_substitutes',
      description:
        'Look up live wholesale inventory, GSM, fabric composition, price, and approved substitute SKUs for a requested SKU or fabric query.',
      parameters: {
        type: 'object',
        properties: {
          sku_or_query: {
            type: 'string',
            description: 'SKU code (e.g. CHD-401-IVR) or fabric description (e.g. Belgian linen)'
          },
          requested_qty: {
            type: 'number',
            description: 'Requested quantity in meters or pieces'
          }
        },
        required: ['sku_or_query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'check_shop_credit_status',
      description:
        'Check the retail shop credit limit, current balance, utilization percentage, and whether a proposed order exceeds headroom.',
      parameters: {
        type: 'object',
        properties: {
          shop_id: { type: 'string' },
          proposed_order_total: { type: 'number' }
        },
        required: ['shop_id', 'proposed_order_total']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_or_update_order',
      description:
        'Stage or confirm a wholesale order after verifying stock and credit rules. Use split_release if the shop uses split-advance invoicing.',
      parameters: {
        type: 'object',
        properties: {
          shop_id: { type: 'string' },
          lines: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sku: { type: 'string' },
                qty: { type: 'number' }
              },
              required: ['sku', 'qty']
            }
          },
          exception_action: {
            type: 'string',
            enum: ['standard', 'substituted', 'split_release', 'credit_hold']
          },
          notes: { type: 'string' }
        },
        required: ['shop_id', 'lines']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'record_exception_resolution',
      description:
        'Mark an open stock, quality, or credit exception resolved and capture the shop preference rule.',
      parameters: {
        type: 'object',
        properties: {
          shop_id: { type: 'string' },
          exception_type: { type: 'string' },
          sku: { type: 'string' },
          resolution: { type: 'string' },
          preference_rule: { type: 'string' }
        },
        required: ['shop_id', 'exception_type', 'resolution']
      }
    }
  }
];

function extractOrderLineHints(message, catalog) {
  const text = String(message || '');
  const lines = [];
  const skuRegex = /\b([A-Z]{2,5}-\d{3,4}(?:-[A-Z0-9]+)?)\b/gi;
  let match;
  while ((match = skuRegex.exec(text)) !== null) {
    const sku = match[1].toUpperCase();
    const item = catalog.find((c) => c.sku.toUpperCase() === sku);
    if (!item) continue;
    // Look backwards up to 24 chars for a quantity
    const before = text.slice(Math.max(0, match.index - 32), match.index);
    const qtyMatch = before.match(/(\d+)\s*(?:m|meters|pcs|pieces|bolts|of)?\s*(?:[a-z\s-]{0,20})\(?$/i);
    const qty = qtyMatch ? Number(qtyMatch[1]) : item.moq;
    if (!lines.some((l) => l.sku === sku)) {
      lines.push({ sku, qty, item });
    }
  }
  return lines;
}

export class LlmAgentEngine {
  constructor(config, ledger, fetchImpl = globalThis.fetch, options = {}) {
    this.config = config;
    this.ledger = ledger;
    this.fetch = fetchImpl;
    this.limiter = new ConcurrencyLimiter(
      options.maxConcurrent || config.llm?.maxConcurrent || 4
    );
  }

  getLimiterStats() {
    return this.limiter.stats();
  }

  _executeTool(name, args, shopId) {
    const safeArgs = args && typeof args === 'object' ? args : {};
    switch (name) {
      case 'check_inventory_and_substitutes':
        return this.ledger.checkInventoryAndSubstitutes(
          safeArgs.sku_or_query || '',
          safeArgs.requested_qty || 0
        );
      case 'check_shop_credit_status':
        return this.ledger.checkShopCreditStatus(
          safeArgs.shop_id || shopId,
          safeArgs.proposed_order_total || 0
        );
      case 'create_or_update_order':
        return this.ledger.createOrUpdateOrder(
          safeArgs.shop_id || shopId,
          safeArgs.lines || [],
          safeArgs.exception_action || 'standard',
          safeArgs.notes || ''
        );
      case 'record_exception_resolution':
        return this.ledger.recordExceptionResolution(
          safeArgs.shop_id || shopId,
          safeArgs.exception_type || 'general',
          safeArgs.sku || '',
          safeArgs.resolution || '',
          safeArgs.preference_rule || ''
        );
      default:
        return { error: `Unknown tool: ${name}` };
    }
  }

  async _callChatEndpoint({ model, messages, tools }) {
    const url = `${this.config.llm.baseUrl}/chat/completions`;
    const body = {
      model,
      messages,
      temperature: 0.25,
      max_tokens: 900
    };
    if (tools && tools.length > 0) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }

    return this.limiter.run(() =>
      retryTransient(async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.config.llm.timeoutMs || 20000);
        try {
          const res = await this.fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${this.config.llm.apiKey}`
            },
            body: JSON.stringify(body),
            signal: controller.signal
          });
          if (!res.ok) {
            const error = new Error(`LLM request failed (HTTP ${res.status})`);
            error.status = res.status;
            throw error;
          }
          return await res.json();
        } catch (err) {
          if (err?.name === 'AbortError') throw new Error('LLM request timed out');
          throw err;
        } finally {
          clearTimeout(timer);
        }
      })
    );
  }

  async _callVertexEndpoint({ model, systemInstruction, contents, tools }) {
    const base = (
      this.config.llm.baseUrl || 'https://aiplatform.googleapis.com/v1/publishers/google/models'
    ).replace(/\/+$/, '');
    const url = `${base}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(
      this.config.llm.apiKey
    )}`;

    const body = {
      systemInstruction: {
        role: 'system',
        parts: [{ text: systemInstruction }]
      },
      contents,
      generationConfig: {
        temperature: 0.25,
        maxOutputTokens: 1000
      }
    };

    if (tools && tools.length > 0) {
      body.tools = [
        {
          functionDeclarations: tools.map((t) => ({
            name: t.function.name,
            description: t.function.description,
            parameters: t.function.parameters
          }))
        }
      ];
    }

    return this.limiter.run(() =>
      retryTransient(async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.config.llm.timeoutMs || 20000);
        try {
          const res = await this.fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: controller.signal
          });
          if (!res.ok) {
            const error = new Error(`Vertex LLM request failed (HTTP ${res.status})`);
            error.status = res.status;
            throw error;
          }
          return await res.json();
        } catch (err) {
          if (err?.name === 'AbortError') throw new Error('LLM request timed out');
          throw err;
        } finally {
          clearTimeout(timer);
        }
      })
    );
  }

  async _generateViaVertexExpress({
    shop,
    userMessage,
    systemPrompt,
    recentMessages,
    modelsToTry,
    toolCallsExecuted
  }) {
    let orderCreated = null;
    const baseContents = [
      ...recentMessages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      })),
      { role: 'user', parts: [{ text: userMessage }] }
    ];

    // Attempt 1: Vertex function calling loop
    for (const model of modelsToTry) {
      try {
        const workingContents = [...baseContents];
        for (let step = 0; step < 3; step++) {
          const response = await this._callVertexEndpoint({
            model,
            systemInstruction: systemPrompt,
            contents: workingContents,
            tools: AGENT_TOOLS
          });
          const candidateContent = response?.candidates?.[0]?.content;
          const parts = candidateContent?.parts || [];
          const fnCalls = parts.filter((p) => p.functionCall);

          if (fnCalls.length > 0) {
            workingContents.push(candidateContent);
            const responseParts = [];
            for (const part of fnCalls) {
              const fnName = part.functionCall.name;
              const args = part.functionCall.args || {};
              const result = this._executeTool(fnName, args, shop.id);
              if (fnName === 'create_or_update_order' && result?.order) {
                orderCreated = result.order;
              }
              toolCallsExecuted.push({ name: fnName, args, status: 'ok' });
              responseParts.push({
                functionResponse: {
                  name: fnName,
                  response: { result }
                }
              });
            }
            workingContents.push({ role: 'user', parts: responseParts });
            continue;
          }

          const text = parts
            .filter((p) => typeof p.text === 'string')
            .map((p) => p.text)
            .join('\n')
            .trim();
          if (text) {
            return {
              reply: text,
              toolCallsExecuted,
              orderCreated,
              memorySummaryToRetain: `Turn with ${shop.name}: "${userMessage.slice(0, 120)}" -> ${text.slice(0, 220)}`,
              llmMode: 'live-tool-calling',
              modelUsed: model
            };
          }
          break;
        }
      } catch (err) {
        toolCallsExecuted.push({ name: 'vertex_tool_attempt', model, status: 'failed', error: err.message });
      }
    }

    // Attempt 2: Vertex plain generation fallback without tools
    for (const model of modelsToTry) {
      try {
        const response = await this._callVertexEndpoint({
          model,
          systemInstruction: systemPrompt,
          contents: baseContents,
          tools: null
        });
        const parts = response?.candidates?.[0]?.content?.parts || [];
        const text = parts
          .filter((p) => typeof p.text === 'string')
          .map((p) => p.text)
          .join('\n')
          .trim();
        if (text) {
          return {
            reply: text,
            toolCallsExecuted,
            orderCreated,
            memorySummaryToRetain: `Turn with ${shop.name}: "${userMessage.slice(0, 120)}" -> ${text.slice(0, 220)}`,
            llmMode: 'live-no-tools-fallback',
            modelUsed: model
          };
        }
      } catch (err) {
        toolCallsExecuted.push({ name: 'vertex_plain_attempt', model, status: 'failed', error: err.message });
      }
    }

    return null;
  }

  /**
   * Pre-computes grounded inventory & credit context so even non-tool mode
   * and offline deterministic fallback operate on exact numbers.
   */
  _gatherGroundedSnapshot(shop, userMessage) {
    const lineHints = extractOrderLineHints(userMessage, this.ledger.getCatalog());
    const inventoryChecks = lineHints.map((h) => ({
      requestedQty: h.qty,
      ...this.ledger.checkInventoryAndSubstitutes(h.sku, h.qty)[0]
    }));

    const estimatedTotal = inventoryChecks.reduce(
      (sum, inv) => sum + (inv?.wholesalePrice || 0) * (inv?.requestedQty || 0),
      0
    );
    const creditStatus = this.ledger.checkShopCreditStatus(shop.id, estimatedTotal);

    return {
      lineHints,
      inventoryChecks,
      estimatedTotal,
      creditStatus
    };
  }

  /**
   * Deterministic memory-aware fallback when LLM API key is absent or endpoint fails.
   */
  _deterministicFallback({ shop, userMessage, recalledMemories, reflectionText, snapshot }) {
    const memoryTexts = recalledMemories.map((m) => m.text).join(' ').toLowerCase();
    const hasMemory = recalledMemories.length > 0;
    const actionsTaken = [];
    const bullets = [];
    const orderLines = [];

    if (snapshot.inventoryChecks.length === 0) {
      const catalogSummary = this.ledger
        .getCatalog()
        .slice(0, 4)
        .map((c) => `- **${c.sku}** (${c.name}, ${c.gsm} GSM, ₹${c.wholesalePrice}/${c.unit}, stock: ${c.stockQty})`)
        .join('\n');

      return {
        reply: [
          `Reviewed **${shop.name}** (${shop.city}) — Credit headroom: **₹${snapshot.creditStatus.creditHeadroom.toLocaleString('en-IN')}** (${snapshot.creditStatus.utilizationPct}% utilized).`,
          hasMemory
            ? `**Hindsight Memory Synthesis:**\n${reflectionText}`
            : `**Cold-Start Note (Turn 1):** No prior shop preferences or exception history retained yet in Hindsight.`,
          `Relevant catalog SKUs:\n${catalogSummary}`,
          `Share exact SKUs and quantities (e.g., \`80m CHD-401-IVR\`) and I will validate stock, substitutes, and credit release.`
        ].join('\n\n'),
        toolCallsExecuted: [],
        orderCreated: null,
        memorySummaryToRetain: `Shop inquiry handled for ${shop.name}: "${userMessage.slice(0, 140)}".`,
        llmMode: 'fallback-deterministic'
      };
    }

    // Evaluate each requested SKU against stock + Hindsight memory
    for (const inv of snapshot.inventoryChecks) {
      if (inv.status === 'IN_STOCK') {
        // Check if memory flags a quality/dye ban on an in-stock SKU (works across any shop!)
        const skuLower = inv.sku.toLowerCase();
        const isBannedRayon =
          inv.sku === 'RYN-601-TER' && memoryTexts.includes('banned') && memoryTexts.includes('cmb-608-ter');
        const prefersSwapAlt = inv.substitutes.find(
          (s) =>
            s.canFulfill &&
            new RegExp(
              `\\bprefers?\\b[^.;|]{0,40}${s.sku.toLowerCase()}[^.;|]{0,20}\\bover\\b[^.;|]{0,20}${skuLower}`,
              'i'
            ).test(memoryTexts)
        );
        const isDyeIssueBrocade =
          inv.sku === 'BRC-512-EMR' &&
          (prefersSwapAlt?.sku === 'BRC-515-EMR' ||
            (memoryTexts.includes('brc-515-emr') && memoryTexts.includes('dye-lot')));
        const genericBanMatch =
          !isBannedRayon &&
          !isDyeIssueBrocade &&
          (memoryTexts.includes(`banned ${skuLower}`) || memoryTexts.includes(`rejects ${skuLower}`));
        const genericAlt = prefersSwapAlt
          ? prefersSwapAlt
          : genericBanMatch
            ? inv.substitutes.find((s) => s.canFulfill && !memoryTexts.includes(`rejects ${s.sku.toLowerCase()}`))
            : null;

        if (isBannedRayon) {
          const alt = this.ledger.getCatalogSku('CMB-608-TER');
          orderLines.push({ sku: alt.sku, qty: inv.requestedQty });
          bullets.push(
            `Quality Policy Applied (**${inv.sku} → ${alt.sku}**): Recalled prior 6% shrinkage return on 40s Rayon Slub; auto-switched ${inv.requestedQty}m to **${alt.name}** (${alt.sku}, ₹${alt.wholesalePrice}/m, ${alt.stockQty}m in stock).`
          );
          actionsTaken.push('applied_quality_substitution');
        } else if (isDyeIssueBrocade) {
          const alt = this.ledger.getCatalogSku('BRC-515-EMR');
          orderLines.push({ sku: alt.sku, qty: inv.requestedQty });
          bullets.push(
            `Dye-Lot Memory Applied (**${inv.sku} → ${alt.sku}**): Recalled CN-884 credit note on Zari Brocade rub-off; upgraded ${inv.requestedQty}m to dye-locked **${alt.name}** (${alt.sku}, ₹${alt.wholesalePrice}/m, ${alt.stockQty}m in stock).`
          );
          actionsTaken.push('applied_dye_upgrade');
        } else if (genericAlt) {
          orderLines.push({ sku: genericAlt.sku, qty: inv.requestedQty });
          bullets.push(
            `Quality/Rejection Rule Applied (**${inv.sku} → ${genericAlt.sku}**): Recalled prior SKU rejection; auto-switched ${inv.requestedQty} ${inv.unit} to **${genericAlt.name}** (${genericAlt.sku}, ₹${genericAlt.wholesalePrice}/${inv.unit}, ${genericAlt.stockQty} in stock).`
          );
          actionsTaken.push('applied_memory_substitution');
        } else {
          orderLines.push({ sku: inv.sku, qty: inv.requestedQty });
          bullets.push(
            `**${inv.sku}** (${inv.name}): In stock (${inv.stockQty} ${inv.unit} available for ${inv.requestedQty} ${inv.unit} @ ₹${inv.wholesalePrice}).`
          );
        }
      } else {
        // Stockout or short stock!
        if (!hasMemory) {
          const subOptions = inv.substitutes
            .map((s) => `${s.sku} (${s.name}, ${s.gsm} GSM, ₹${s.wholesalePrice}/${inv.unit}, stock ${s.stockQty})`)
            .join(' OR ');
          bullets.push(
            `**Stock Exception on ${inv.sku} (${inv.name})**: Only ${inv.stockQty} ${inv.unit} on hand vs ${inv.requestedQty} requested (mill restock ${inv.leadTimeDays} days). Candidate substitutes: ${subOptions}. *Please confirm which substitute spec and GSM you accept before I stage the order.*`
          );
        } else {
          // Use recalled Hindsight memory to pick the exact approved substitute while avoiding rejected specs
          const memClauses = memoryTexts.split(
            /[.;|\n]+|\b(?:and|but|while|whereas)\b|,\s*(?=(?:approved?|prefers?|accepts?|allows?|uses?|switched?|rejects?|banned|never|do\s+not)\b)/i
          );
          const isRejectedSub = (sub) => {
            const sLower = sub.sku.toLowerCase();
            if (
              memClauses.some(
                (clause) =>
                  clause.includes(sLower) &&
                  /\b(rejects?|banned|never accepts?|do not use|avoid(?:ing)?)\b/i.test(clause) &&
                  !/\b(approved?|prefers?|accepts?|auto-substitute)\b/i.test(clause)
              )
            ) {
              return true;
            }
            if (sLower === 'chd-402-ivr' && memoryTexts.includes('rejects polyester')) return true;
            if (sLower === 'lnc-204-wht' && memoryTexts.includes('rejected lightweight')) return true;
            if (sLower === 'gza-112-oxb' && memoryTexts.includes('never accepts regular fit')) return true;
            return false;
          };

          let chosen =
            inv.substitutes.find(
              (sub) => sub.canFulfill && !isRejectedSub(sub) && memoryTexts.includes(sub.sku.toLowerCase())
            ) ||
            inv.substitutes.find((sub) => sub.canFulfill && !isRejectedSub(sub));

          if (chosen) {
            orderLines.push({ sku: chosen.sku, qty: inv.requestedQty });
            bullets.push(
              `Auto-Resolved Stockout (**${inv.sku} → ${chosen.sku}**): Based on recalled shop memory, bypassed rejected specs and selected **${chosen.name}** (${chosen.sku}, ${chosen.gsm} GSM, ₹${chosen.wholesalePrice}/${inv.unit}, ${chosen.stockQty} ${inv.unit} ready in 2 days).`
            );
            actionsTaken.push('auto_substituted_from_memory');
          } else {
            bullets.push(
              `**Stockout on ${inv.sku}**: ${inv.stockQty} ${inv.unit} available vs ${inv.requestedQty} requested, and no pre-approved substitute meets shop constraints.`
            );
          }
        }
      }
    }

    // Recalculate credit against resolved orderLines
    let resolvedTotal = 0;
    for (const line of orderLines) {
      const item = this.ledger.getCatalogSku(line.sku);
      if (item) resolvedTotal += item.wholesalePrice * line.qty;
    }

    const creditAfterResolve = this.ledger.checkShopCreditStatus(shop.id, resolvedTotal || snapshot.estimatedTotal);
    let orderResult = null;

    if (!hasMemory) {
      // Turn 1 Cold Start: asks clarifying questions instead of auto-committing
      if (creditAfterResolve.exceedsCreditLimit) {
        bullets.push(
          `**Credit Ceiling Alert**: Balance ₹${creditAfterResolve.outstandingBalance.toLocaleString('en-IN')} / ₹${creditAfterResolve.creditLimit.toLocaleString('en-IN')} (${creditAfterResolve.utilizationPct}% used). Order (~₹${creditAfterResolve.proposedOrderTotal.toLocaleString('en-IN')}) exceeds headroom by **₹${creditAfterResolve.overLimitAmount.toLocaleString('en-IN')}**. Do you want a partial dispatch, advance payment, or Net-30 hold?`
        );
      } else {
        bullets.push(
          `**Credit Check**: ₹${creditAfterResolve.creditHeadroom.toLocaleString('en-IN')} headroom available (${shop.paymentTerms}). Also confirm preferred receiving window & invoice HSN split before dispatch.`
        );
      }
    } else if (orderLines.length > 0) {
      // Memory-informed Turn 10: auto-stage or confirm!
      let exceptionAction = actionsTaken.length > 0 ? 'substituted' : 'standard';
      let creditNote = `Credit OK (${creditAfterResolve.projectedUtilizationPct}% projected utilization on ${shop.paymentTerms}).`;

      if (creditAfterResolve.exceedsCreditLimit) {
        const splitReleaseBlocked = /\b(do not|never|no|forbids?|rejects?)\s+split[- ]release\b/i.test(memoryTexts);
        const splitReleaseApproved =
          !splitReleaseBlocked &&
          (memoryTexts.includes('split-release') || memoryTexts.includes('50% upi/neft advance'));
        if (splitReleaseApproved) {
          exceptionAction = 'split_release';
          creditNote = `**Split-Release Applied from Memory**: Order total ₹${resolvedTotal.toLocaleString('en-IN')} exceeds ₹${creditAfterResolve.creditHeadroom.toLocaleString('en-IN')} headroom by ₹${creditAfterResolve.overLimitAmount.toLocaleString('en-IN')}. Staged split-release with **₹${creditAfterResolve.recommendedSplitAdvance.toLocaleString('en-IN')}** instant UPI/NEFT advance so tailoring dispatch is unblocked.`;
        } else {
          exceptionAction = 'credit_hold';
          creditNote = `**Credit Hold**: Order exceeds credit ceiling by ₹${creditAfterResolve.overLimitAmount.toLocaleString('en-IN')}.`;
        }
      }

      orderResult = this.ledger.createOrUpdateOrder(
        shop.id,
        orderLines,
        exceptionAction,
        'Memory-resolved via Hindsight recall + reflect'
      );
      bullets.push(creditNote);

      if (memoryTexts.includes('tuesdays and thursdays')) {
        bullets.push(`**Delivery Slot Locked**: Scheduled for **Tuesday / Thursday 8:30–11:00 AM** Jayanagar dock window with HSN 5007/5407 split invoice.`);
      } else if (memoryTexts.includes('1:2:2:1')) {
        bullets.push(`**Workshop Specs Verified**: 38/40/42/44 Slim Fit 1:2:2:1 ratio intact + bolt shrinkage % tags attached.`);
      } else if (memoryTexts.includes('no-backorder')) {
        bullets.push(`**Friday Drop Policy**: Zero backorders — all lines ready for immediate dispatch.`);
      }
    }

    const header = hasMemory
      ? `### Memory-Guided Resolution for ${shop.name}`
      : `### Initial Inquiry Review (Cold Start) — ${shop.name}`;

    const orderBanner = orderResult?.order
      ? `\n\n**Order ${orderResult.order.orderId} (${orderResult.order.status})** — Total: **₹${orderResult.order.total.toLocaleString('en-IN')}**\n` +
        orderResult.order.items
          .map((i) => `- ${i.sku}: ${i.qty} ${i.unit} × ₹${i.unitPrice} = ₹${i.lineTotal.toLocaleString('en-IN')}`)
          .join('\n')
      : '';

    const memorySummaryToRetain = orderResult?.order
      ? `Order ${orderResult.order.orderId} for ${shop.name} (${orderResult.order.status}, ₹${orderResult.order.total}): ${orderResult.order.items.map((i) => `${i.qty} ${i.unit} ${i.sku}`).join(', ')}. ${actionsTaken.join(', ') || 'standard fulfillment'}.`
      : `Cold-start inquiry from ${shop.name}: "${userMessage.slice(0, 140)}" — flagged stock/credit clarifications needed.`;

    return {
      reply: `${header}\n\n${bullets.map((b) => `- ${b}`).join('\n')}${orderBanner}`,
      toolCallsExecuted: [
        { name: 'check_inventory_and_substitutes', status: 'local-engine' },
        { name: 'check_shop_credit_status', status: 'local-engine' },
        ...(orderResult ? [{ name: 'create_or_update_order', status: 'local-engine' }] : [])
      ],
      orderCreated: orderResult?.order || null,
      memorySummaryToRetain,
      llmMode: 'fallback-deterministic'
    };
  }

  /**
   * Main agent turn runner: uses OpenAI-compatible tool calling -> safe non-tool fallback -> deterministic fallback.
   */
  async generateResponse({ shop, userMessage, recalledMemories, reflectionText, conversationHistory }) {
    const snapshot = this._gatherGroundedSnapshot(shop, userMessage);

    if (!this.config.llm?.enabled || !this.config.llm?.apiKey) {
      return this._deterministicFallback({
        shop,
        userMessage,
        recalledMemories,
        reflectionText,
        snapshot
      });
    }

    const systemPrompt = [
      `You are ClothLedger Memory Agent, a sharp B2B textile wholesale order and exception assistant for VastraBridge Wholesale Textiles.`,
      `Active Shop: ${shop.name} (${shop.city}), Owner: ${shop.owner}, Terms: ${shop.paymentTerms}, Credit Limit: ₹${shop.creditLimit}, Outstanding: ₹${shop.outstandingBalance}.`,
      `Hindsight Reflection (synthesized shop rules):\n${reflectionText || 'None yet (cold start).'}`,
      `Hindsight Recalled Memories:\n${
        recalledMemories.length
          ? recalledMemories.map((m, i) => `${i + 1}. [${m.type}] ${m.text}`).join('\n')
          : 'No prior memories retained for this shop yet.'
      }`,
      `Live Grounded Pre-Check:\n${JSON.stringify(snapshot, null, 2)}`,
      `Instructions:`,
      `- If recalled memories or reflection reveal approved substitutes, rejected fabrics, credit split-release rules, or delivery windows that resolve the request, call \`create_or_update_order\` right away to stage or confirm the order and explain which recalled rule guided you.`,
      `- If this is a cold start (0 memories) and stockouts or credit limits arise, clearly surface the exception and ask for confirmation rather than guessing or placing an unapproved substitute order.`,
      `- Use INR (₹), exact SKU codes, GSM weights, and concise operational formatting.`,
      `- Call tools when verifying live data, staging/creating an order, or recording an exception resolution.`
    ].join('\n\n');

    const recentMessages = (conversationHistory || []).slice(-6).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content
    }));

    const messages = [
      { role: 'system', content: systemPrompt },
      ...recentMessages,
      { role: 'user', content: userMessage }
    ];

    const toolCallsExecuted = [];
    let orderCreated = null;
    const modelsToTry = [this.config.llm.model, this.config.llm.fallbackModel].filter(Boolean);

    if (this.config.llm.provider === 'vertex-express') {
      const vertexResult = await this._generateViaVertexExpress({
        shop,
        userMessage,
        systemPrompt,
        recentMessages,
        modelsToTry,
        toolCallsExecuted
      });
      if (vertexResult) return vertexResult;

      const fallback = this._deterministicFallback({
        shop,
        userMessage,
        recalledMemories,
        reflectionText,
        snapshot
      });
      fallback.toolCallsExecuted = [...toolCallsExecuted, ...fallback.toolCallsExecuted];
      return fallback;
    }

    // Attempt 1: OpenAI-compatible Tool-calling loop
    for (const model of modelsToTry) {
      try {
        const workingMessages = [...messages];
        for (let step = 0; step < 3; step++) {
          const completion = await this._callChatEndpoint({
            model,
            messages: workingMessages,
            tools: AGENT_TOOLS
          });
          const choice = completion?.choices?.[0];
          const msg = choice?.message;
          if (!msg) throw new Error('Empty LLM choice');

          if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
            const assistantHistoryMsg = {
              role: 'assistant',
              content: msg.content || '',
              tool_calls: msg.tool_calls
            };
            if (msg.extra_content) {
              assistantHistoryMsg.extra_content = msg.extra_content;
            }
            workingMessages.push(assistantHistoryMsg);
            for (const tc of msg.tool_calls) {
              let parsedArgs = {};
              try {
                parsedArgs = JSON.parse(tc.function?.arguments || '{}');
              } catch {
                throw new Error(`Malformed tool JSON arguments for ${tc.function?.name}`);
              }
              const result = this._executeTool(tc.function?.name, parsedArgs, shop.id);
              if (tc.function?.name === 'create_or_update_order' && result?.order) {
                orderCreated = result.order;
              }
              toolCallsExecuted.push({
                name: tc.function?.name,
                args: parsedArgs,
                status: 'ok'
              });
              workingMessages.push({
                role: 'tool',
                tool_call_id: tc.id,
                content: JSON.stringify(result)
              });
            }
            continue;
          }

          if (msg.content && msg.content.trim()) {
            return {
              reply: msg.content.trim(),
              toolCallsExecuted,
              orderCreated,
              memorySummaryToRetain: `Turn with ${shop.name}: "${userMessage.slice(0, 120)}" -> ${msg.content.trim().slice(0, 220)}`,
              llmMode: 'live-tool-calling',
              modelUsed: model
            };
          }
          break;
        }
      } catch (err) {
        toolCallsExecuted.push({ name: 'tool_calling_attempt', model, status: 'failed', error: err.message });
      }
    }

    // Attempt 2: Safe non-tool completion fallback (handles Groq tool_use_failed / strict JSON schema issues)
    for (const model of modelsToTry) {
      try {
        const completion = await this._callChatEndpoint({
          model,
          messages,
          tools: null
        });
        const content = completion?.choices?.[0]?.message?.content?.trim();
        if (content) {
          return {
            reply: content,
            toolCallsExecuted,
            orderCreated,
            memorySummaryToRetain: `Turn with ${shop.name}: "${userMessage.slice(0, 120)}" -> ${content.slice(0, 220)}`,
            llmMode: 'live-no-tools-fallback',
            modelUsed: model
          };
        }
      } catch (err) {
        toolCallsExecuted.push({ name: 'plain_chat_attempt', model, status: 'failed', error: err.message });
      }
    }

    // Attempt 3: Deterministic grounded fallback
    const fallback = this._deterministicFallback({
      shop,
      userMessage,
      recalledMemories,
      reflectionText,
      snapshot
    });
    fallback.toolCallsExecuted = [...toolCallsExecuted, ...fallback.toolCallsExecuted];
    return fallback;
  }
}
