import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT_DIR } from '../config.js';
import { CATALOG, findCatalogItem, searchCatalog } from '../data/catalog.js';
import { cloneInitialShops } from '../data/shops.js';

const DEFAULT_RUNTIME_STATE_PATH = path.join(ROOT_DIR, 'data', 'runtime-state.json');

/**
 * In-memory + atomic JSON-persisted B2B wholesale ledger managing shop credit,
 * stock allocations, orders, exceptions, and bounded conversation turn states.
 */
export class WholesaleLedger {
  constructor(options = {}) {
    this.statePath =
      options.statePath === undefined ? DEFAULT_RUNTIME_STATE_PATH : options.statePath;
    this.maxConversationMessages = options.maxConversationMessages || 60;
    this.maxRecentOrders = options.maxRecentOrders || 50;
    this.shops = new Map();
    this.catalog = JSON.parse(JSON.stringify(CATALOG));
    this.conversations = new Map();
    this.turnCounts = new Map();
    this._saveDirty = false;
    this._savePromise = null;
    this._initDefaults();
    this._loadState();
  }

  _initDefaults() {
    this.shops.clear();
    this.conversations.clear();
    this.turnCounts.clear();
    this.catalog = JSON.parse(JSON.stringify(CATALOG));

    for (const shop of cloneInitialShops()) {
      this.shops.set(shop.id, shop);
      this.conversations.set(shop.id, []);
      this.turnCounts.set(shop.id, 0);
    }
  }

  _loadState() {
    if (!this.statePath) return;
    try {
      if (!fs.existsSync(this.statePath)) return;
      const saved = JSON.parse(fs.readFileSync(this.statePath, 'utf8'));
      if (Array.isArray(saved.shops)) {
        for (const s of saved.shops) this.shops.set(s.id, s);
      }
      if (Array.isArray(saved.catalog)) {
        this.catalog = saved.catalog;
      }
      if (saved.conversations) {
        for (const [k, v] of Object.entries(saved.conversations)) {
          this.conversations.set(k, Array.isArray(v) ? v : []);
        }
      }
      if (saved.turnCounts) {
        for (const [k, v] of Object.entries(saved.turnCounts)) {
          this.turnCounts.set(k, Number(v) || 0);
        }
      }
    } catch {
      this._initDefaults();
    }
  }

  _snapshotStateJson() {
    return JSON.stringify(
      {
        updatedAt: new Date().toISOString(),
        shops: Array.from(this.shops.values()),
        catalog: this.catalog,
        conversations: Object.fromEntries(this.conversations.entries()),
        turnCounts: Object.fromEntries(this.turnCounts.entries())
      },
      null,
      2
    );
  }

  _saveState() {
    if (!this.statePath) return;
    this._saveDirty = true;
    if (this._savePromise) return;
    this._savePromise = this._drainSaves();
  }

  async _drainSaves() {
    while (this._saveDirty && this.statePath) {
      this._saveDirty = false;
      const tmpPath = `${this.statePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      try {
        await fs.promises.mkdir(path.dirname(this.statePath), { recursive: true });
        await fs.promises.writeFile(tmpPath, this._snapshotStateJson(), 'utf8');
        await fs.promises.rename(tmpPath, this.statePath);
      } catch {
        try {
          await fs.promises.unlink(tmpPath);
        } catch {
          // Ignore cleanup failure
        }
      }
    }
    this._savePromise = null;
  }

  async flush() {
    if (this._savePromise) {
      await this._savePromise;
    }
  }

  resetShop(shopId) {
    const initial = cloneInitialShops().find((s) => s.id === shopId);
    if (!initial) return null;
    this.shops.set(shopId, initial);
    this.conversations.set(shopId, []);
    this.turnCounts.set(shopId, 0);
    // Note: intentionally preserve this.catalog across other shops; use resetAll() for full reset.
    this._saveState();
    return initial;
  }

  resetAll() {
    this._initDefaults();
    this._saveState();
  }

  upsertShop(shopData) {
    if (!shopData || !shopData.id) throw new Error('shopData.id is required');
    const existing = this.shops.get(shopData.id);
    const merged = {
      recentOrders: [],
      openExceptions: [],
      evolutionHistory: [],
      paymentTerms: 'Net-30',
      creditLimit: 250000,
      outstandingBalance: 0,
      ...existing,
      ...shopData
    };
    this.shops.set(merged.id, merged);
    if (!this.conversations.has(merged.id)) this.conversations.set(merged.id, []);
    if (!this.turnCounts.has(merged.id)) this.turnCounts.set(merged.id, 0);
    this._saveState();
    return this.getShop(merged.id);
  }

  listShops() {
    return Array.from(this.shops.values()).map((shop) => ({
      ...shop,
      turnCount: this.turnCounts.get(shop.id) || 0,
      creditHeadroom: Math.max(0, shop.creditLimit - shop.outstandingBalance),
      creditUtilizationPct: Math.round((shop.outstandingBalance / shop.creditLimit) * 100)
    }));
  }

  getShop(shopId) {
    const shop = this.shops.get(shopId);
    if (!shop) return null;
    return {
      ...shop,
      turnCount: this.turnCounts.get(shopId) || 0,
      creditHeadroom: Math.max(0, shop.creditLimit - shop.outstandingBalance),
      creditUtilizationPct: Math.round((shop.outstandingBalance / shop.creditLimit) * 100)
    };
  }

  getConversation(shopId) {
    return this.conversations.get(shopId) || [];
  }

  appendMessage(shopId, msg) {
    const history = this.conversations.get(shopId) || [];
    history.push(msg);
    if (history.length > this.maxConversationMessages) {
      history.splice(0, history.length - this.maxConversationMessages);
    }
    this.conversations.set(shopId, history);
    this._saveState();
    return history;
  }

  setTurnCount(shopId, count) {
    this.turnCounts.set(shopId, count);
    this._saveState();
  }

  incrementTurnCount(shopId) {
    const next = (this.turnCounts.get(shopId) || 0) + 1;
    this.turnCounts.set(shopId, next);
    this._saveState();
    return next;
  }

  getCatalog() {
    return this.catalog;
  }

  getCatalogSku(sku) {
    const normalized = String(sku || '').trim().toUpperCase();
    return this.catalog.find((item) => item.sku.toUpperCase() === normalized) || null;
  }

  /**
   * Tool implementation: Check inventory and suggest substitutes.
   */
  checkInventoryAndSubstitutes(skuOrQuery, requestedQty = 0) {
    const matches = [];
    const upper = String(skuOrQuery || '').toUpperCase();
    const explicitSkus = upper.match(/\b[A-Z]{2,5}-\d{3,4}(?:-[A-Z0-9]+)?\b/g) || [];

    if (explicitSkus.length > 0) {
      for (const sku of explicitSkus) {
        const item = this.getCatalogSku(sku);
        if (item) matches.push(item);
      }
    }

    if (matches.length === 0) {
      const direct = findCatalogItem(skuOrQuery);
      if (direct) {
        matches.push(this.getCatalogSku(direct.sku) || direct);
      } else {
        matches.push(...searchCatalog(skuOrQuery).slice(0, 4));
      }
    }

    return matches.map((item) => {
      const qty = Number(requestedQty) || item.moq;
      const inStockEnough = item.stockQty >= qty;
      const substitutes = (item.substitutes || [])
        .map((subSku) => this.getCatalogSku(subSku))
        .filter(Boolean)
        .map((sub) => ({
          sku: sub.sku,
          name: sub.name,
          fabric: sub.fabric,
          gsm: sub.gsm,
          color: sub.color,
          wholesalePrice: sub.wholesalePrice,
          stockQty: sub.stockQty,
          leadTimeDays: sub.leadTimeDays,
          canFulfill: sub.stockQty >= qty
        }));

      return {
        sku: item.sku,
        name: item.name,
        fabric: item.fabric,
        gsm: item.gsm,
        color: item.color,
        widthOrSize: item.widthOrSize,
        unit: item.unit,
        wholesalePrice: item.wholesalePrice,
        moq: item.moq,
        stockQty: item.stockQty,
        requestedQty: qty,
        status: item.stockQty === 0 ? 'OUT_OF_STOCK' : inStockEnough ? 'IN_STOCK' : 'SHORT_STOCK',
        leadTimeDays: item.leadTimeDays,
        substitutes
      };
    });
  }

  /**
   * Tool implementation: Check shop credit status against a proposed order total.
   */
  checkShopCreditStatus(shopId, proposedOrderTotal = 0) {
    const shop = this.shops.get(shopId);
    if (!shop) return { error: `Unknown shop ${shopId}` };

    const proposed = Number(proposedOrderTotal) || 0;
    const headroom = Math.max(0, shop.creditLimit - shop.outstandingBalance);
    const projectedBalance = shop.outstandingBalance + proposed;
    const utilizationPct = Math.round((shop.outstandingBalance / shop.creditLimit) * 100);
    const projectedUtilizationPct = Math.round((projectedBalance / shop.creditLimit) * 100);
    const overLimitAmount = Math.max(0, projectedBalance - shop.creditLimit);

    return {
      shopId: shop.id,
      shopName: shop.name,
      paymentTerms: shop.paymentTerms,
      creditLimit: shop.creditLimit,
      outstandingBalance: shop.outstandingBalance,
      creditHeadroom: headroom,
      utilizationPct,
      proposedOrderTotal: proposed,
      projectedBalance,
      projectedUtilizationPct,
      exceedsCreditLimit: overLimitAmount > 0,
      overLimitAmount,
      recommendedSplitAdvance: overLimitAmount > 0 ? Math.ceil(overLimitAmount / 500) * 500 : 0
    };
  }

  /**
   * Tool implementation: Create or stage a wholesale order.
   */
  createOrUpdateOrder(shopId, lines = [], exceptionAction = 'standard', notes = '') {
    const shop = this.shops.get(shopId);
    if (!shop) return { error: `Unknown shop ${shopId}` };
    if (!Array.isArray(lines) || lines.length === 0) {
      return { error: 'No order lines provided' };
    }

    const validatedLines = [];
    let total = 0;
    const warnings = [];

    for (const line of lines) {
      const item = this.getCatalogSku(line.sku);
      if (!item) {
        warnings.push(`SKU ${line.sku} not found in catalog.`);
        continue;
      }
      const qty = Math.max(1, Number(line.qty) || item.moq);
      if (item.stockQty < qty) {
        warnings.push(`${item.sku} has only ${item.stockQty} ${item.unit} in stock (requested ${qty}).`);
      }
      const lineTotal = qty * item.wholesalePrice;
      total += lineTotal;
      validatedLines.push({
        sku: item.sku,
        name: item.name,
        qty,
        unit: item.unit,
        unitPrice: item.wholesalePrice,
        lineTotal
      });
    }

    if (validatedLines.length === 0) {
      return { error: 'No valid catalog SKUs found in order lines', warnings };
    }

    const credit = this.checkShopCreditStatus(shopId, total);
    const orderId = `CL-2026-${crypto.randomInt(1200, 9999)}`;
    let status = 'Confirmed for Dispatch';

    if (warnings.length > 0 && exceptionAction !== 'split_release') {
      status = 'Staged - Stock Exception Review';
    } else if (credit.exceedsCreditLimit && exceptionAction === 'split_release') {
      status = `Split-Release Approved (Advance ₹${credit.recommendedSplitAdvance.toLocaleString('en-IN')})`;
    } else if (credit.exceedsCreditLimit) {
      status = 'Credit Hold - Over Limit';
    }

    // Deduct stock only if confirmed or split-released without stock shortage
    if (status === 'Confirmed for Dispatch' || status.startsWith('Split-Release')) {
      for (const vl of validatedLines) {
        const catItem = this.getCatalogSku(vl.sku);
        if (catItem && catItem.stockQty >= vl.qty) {
          catItem.stockQty -= vl.qty;
        }
      }
      if (status === 'Confirmed for Dispatch') {
        shop.outstandingBalance += total;
      } else {
        // Split release adds non-advance portion to Net-30 balance
        shop.outstandingBalance += Math.max(0, total - credit.recommendedSplitAdvance);
      }
    }

    const orderRecord = {
      orderId,
      date: new Date().toISOString().slice(0, 10),
      items: validatedLines,
      total,
      status,
      exceptionAction,
      notes
    };

    shop.recentOrders.unshift(orderRecord);
    if (shop.recentOrders.length > this.maxRecentOrders) {
      shop.recentOrders.length = this.maxRecentOrders;
    }
    this._saveState();

    return {
      order: orderRecord,
      creditAfter: this.checkShopCreditStatus(shopId, 0),
      warnings
    };
  }

  /**
   * Tool implementation: Record an exception resolution on the shop ledger.
   */
  recordExceptionResolution(shopId, exceptionType, sku, resolution, preferenceRule = '') {
    const shop = this.shops.get(shopId);
    if (!shop) return { error: `Unknown shop ${shopId}` };

    const matchingIdx = shop.openExceptions.findIndex(
      (ex) => ex.sku?.toUpperCase() === String(sku || '').toUpperCase() || ex.type === exceptionType
    );

    let resolvedId = `EXC-${crypto.randomInt(100, 999)}`;
    if (matchingIdx >= 0) {
      resolvedId = shop.openExceptions[matchingIdx].id;
      shop.openExceptions.splice(matchingIdx, 1);
    }

    this._saveState();
    return {
      resolvedExceptionId: resolvedId,
      shopId,
      exceptionType,
      sku,
      resolution,
      preferenceRule
    };
  }
}
