const state = {
  shops: [],
  activeShopId: null,
  workspace: null,
  lastNewMemoryId: null,
  busy: false
};

const el = {
  hindsightStatusPill: document.getElementById('hindsightStatusPill'),
  llmStatusPill: document.getElementById('llmStatusPill'),
  shopList: document.getElementById('shopList'),
  shopSnapshot: document.getElementById('shopSnapshot'),
  activeShopTitle: document.getElementById('activeShopTitle'),
  activeShopMeta: document.getElementById('activeShopMeta'),
  turnBadge: document.getElementById('turnBadge'),
  resetTurn1Btn: document.getElementById('resetTurn1Btn'),
  seedTurn10Btn: document.getElementById('seedTurn10Btn'),
  quickPrompts: document.getElementById('quickPrompts'),
  chatStream: document.getElementById('chatStream'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  retainToggle: document.getElementById('retainToggle'),
  sendBtn: document.getElementById('sendBtn'),
  bankIdLabel: document.getElementById('bankIdLabel'),
  hindsightCallsLabel: document.getElementById('hindsightCallsLabel'),
  memoryCountBadge: document.getElementById('memoryCountBadge'),
  reflectContent: document.getElementById('reflectContent'),
  reflectLatency: document.getElementById('reflectLatency'),
  refreshReflectBtn: document.getElementById('refreshReflectBtn'),
  recallLatency: document.getElementById('recallLatency'),
  memoryList: document.getElementById('memoryList'),
  manualRetainForm: document.getElementById('manualRetainForm'),
  manualMemoryType: document.getElementById('manualMemoryType'),
  manualMemoryText: document.getElementById('manualMemoryText'),
  compareDemoBtn: document.getElementById('compareDemoBtn'),
  compareDialog: document.getElementById('compareDialog'),
  compareDialogSub: document.getElementById('compareDialogSub'),
  compareBody: document.getElementById('compareBody'),
  closeCompareBtn: document.getElementById('closeCompareBtn'),
  openCatalogBtn: document.getElementById('openCatalogBtn'),
  resetLiveDemoBtn: document.getElementById('resetLiveDemoBtn'),
  rightShopContext: document.getElementById('rightShopContext'),
  catalogDialog: document.getElementById('catalogDialog'),
  catalogTableBody: document.getElementById('catalogTableBody'),
  closeCatalogBtn: document.getElementById('closeCatalogBtn')
};

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`;
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

/**
 * Safely renders lightweight markdown-like formatting (headers, bold, bullets) using DOM nodes.
 */
function renderFormattedText(container, text) {
  container.textContent = '';
  const lines = String(text || '').split('\n');
  let activeList = null;

  const appendInline = (parent, lineText) => {
    const parts = lineText.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        parent.appendChild(strong);
      } else if (part.startsWith('`') && part.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = part.slice(1, -1);
        parent.appendChild(code);
      } else {
        parent.appendChild(document.createTextNode(part));
      }
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      activeList = null;
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('• ')) {
      if (!activeList) {
        activeList = document.createElement('ul');
        container.appendChild(activeList);
      }
      const li = document.createElement('li');
      appendInline(li, line.slice(2));
      activeList.appendChild(li);
      continue;
    }
    activeList = null;
    const p = document.createElement('p');
    if (line.startsWith('### ')) {
      const strong = document.createElement('strong');
      strong.textContent = line.slice(4);
      p.appendChild(strong);
    } else {
      appendInline(p, line);
    }
    container.appendChild(p);
  }
}

function renderStatusPills(health) {
  const hs = health.hindsight;
  if (hs.authError) {
    el.hindsightStatusPill.className = 'pill pill-danger';
    el.hindsightStatusPill.textContent = `Hindsight: HTTP ${hs.lastHttpStatus} Auth/Key Error`;
  } else if (hs.creditsExhausted) {
    el.hindsightStatusPill.className = 'pill pill-danger';
    el.hindsightStatusPill.textContent = 'Hindsight: HTTP 402 Credits Exhausted (Fallback)';
  } else if (hs.configured && hs.mode === 'live-hindsight') {
    el.hindsightStatusPill.className = 'pill pill-live';
    el.hindsightStatusPill.textContent = 'Hindsight: Live API (200 OK)';
  } else if (hs.configured) {
    el.hindsightStatusPill.className = 'pill pill-warn';
    el.hindsightStatusPill.textContent = `Hindsight: Local Fallback (${hs.lastError ? 'API error' : 'Pending'})`;
  } else {
    el.hindsightStatusPill.className = 'pill pill-warn';
    el.hindsightStatusPill.textContent = 'Hindsight: Local Memory Bank';
  }

  const llm = health.llm;
  if (llm.enabled) {
    el.llmStatusPill.className = 'pill pill-live';
    el.llmStatusPill.textContent = `LLM: ${llm.model}${llm.provider ? ` (${llm.provider})` : ''}`;
  } else {
    el.llmStatusPill.className = 'pill pill-muted';
    el.llmStatusPill.textContent = 'LLM: Deterministic Fallback';
  }
}

function renderShopList() {
  el.shopList.textContent = '';
  for (const shop of state.shops) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `shop-item ${shop.id === state.activeShopId ? 'active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(shop.id === state.activeShopId));

    const top = document.createElement('div');
    top.className = 'shop-item-top';

    const nameBlock = document.createElement('div');
    const nameEl = document.createElement('div');
    nameEl.className = 'shop-name';
    nameEl.textContent = shop.name;
    const cityEl = document.createElement('div');
    cityEl.className = 'shop-city';
    cityEl.textContent = `${shop.city} • ${shop.paymentTerms}`;
    nameBlock.append(nameEl, cityEl);

    const turnPill = document.createElement('span');
    turnPill.className = 'badge';
    turnPill.textContent = `T${shop.turnCount}`;
    top.append(nameBlock, turnPill);

    const track = document.createElement('div');
    track.className = 'credit-bar-track';
    const fill = document.createElement('div');
    fill.className = `credit-bar-fill ${shop.creditUtilizationPct >= 85 ? 'high' : ''}`;
    fill.style.width = `${Math.min(100, shop.creditUtilizationPct)}%`;
    track.appendChild(fill);

    const meta = document.createElement('div');
    meta.className = 'credit-meta';
    const left = document.createElement('span');
    left.textContent = `${formatINR(shop.outstandingBalance)} / ${formatINR(shop.creditLimit)}`;
    const right = document.createElement('span');
    right.textContent = `${shop.creditUtilizationPct}% used`;
    meta.append(left, right);

    btn.append(top, track, meta);
    btn.addEventListener('click', () => selectShop(shop.id));
    el.shopList.appendChild(btn);
  }
}

function renderShopSnapshot(shop) {
  el.shopSnapshot.textContent = '';
  if (!shop) return;

  const rows = [
    ['Buyer', shop.owner],
    ['GSTIN', shop.gstin],
    ['Credit Headroom', formatINR(shop.creditHeadroom)],
    ['Recent Orders', String(shop.recentOrders?.length || 0)]
  ];

  for (const [label, val] of rows) {
    const row = document.createElement('div');
    row.className = 'snapshot-row';
    const l = document.createElement('span');
    l.className = 'snapshot-label';
    l.textContent = label;
    const v = document.createElement('strong');
    v.textContent = val;
    row.append(l, v);
    el.shopSnapshot.appendChild(row);
  }

  for (const exc of shop.openExceptions || []) {
    const box = document.createElement('div');
    box.className = 'exception-box';
    const title = document.createElement('strong');
    title.textContent = `Open Exception (${exc.id}): `;
    box.appendChild(title);
    box.appendChild(document.createTextNode(exc.summary));
    el.shopSnapshot.appendChild(box);
  }
}

function renderQuickPrompts(shop) {
  el.quickPrompts.textContent = '';
  if (!shop) return;

  const prompts = [
    {
      label: 'Run Canonical Repeat Order',
      text: shop.demoPrompts?.turn10 || shop.demoPrompts?.turn1
    },
    {
      label: 'Check Open Stock/Credit Exception',
      text:
        shop.openExceptions?.[0]
          ? `Check status and resolution options for open exception ${shop.openExceptions[0].id} on SKU ${shop.openExceptions[0].sku}.`
          : 'Check our credit headroom and suggest safe reorder SKUs.'
    },
    {
      label: 'Ask for Delivery & Billing Terms',
      text: `Summarize our active fabric preferences, credit rules, and delivery constraints before we place this week's order.`
    }
  ];

  for (const p of prompts) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quick-chip';
    btn.textContent = p.label;
    btn.addEventListener('click', () => {
      el.chatInput.value = p.text;
      el.chatInput.focus();
    });
    el.quickPrompts.appendChild(btn);
  }
}

function renderConversation(conversation) {
  el.chatStream.textContent = '';
  if (!conversation || conversation.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    const title = document.createElement('strong');
    title.textContent = 'Ready for Wholesale Order Turn';
    const desc = document.createElement('p');
    desc.textContent =
      'Click "Turn 1 (Cold Start)" or "Seed Turn 10" above, pick a quick scenario chip, or type an order request below to watch Hindsight recall/reflect before responding and retain new outcomes.';
    empty.append(title, desc);
    el.chatStream.appendChild(empty);
    return;
  }

  for (const msg of conversation) {
    const card = document.createElement('article');
    card.className = `msg ${msg.role === 'user' ? 'msg-user' : 'msg-assistant'}`;

    const header = document.createElement('div');
    header.className = 'msg-header';
    const roleEl = document.createElement('strong');
    roleEl.textContent = msg.role === 'user' ? `Shop Buyer (Turn ${msg.turn})` : `ClothLedger Agent (Turn ${msg.turn})`;
    const timeEl = document.createElement('span');
    timeEl.textContent = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    header.append(roleEl, timeEl);

    const body = document.createElement('div');
    body.className = 'msg-body';
    if (msg.role === 'assistant') {
      renderFormattedText(body, msg.content);
    } else {
      body.textContent = msg.content;
    }

    card.append(header, body);

    if (msg.meta?.orderCreated) {
      const order = msg.meta.orderCreated;
      const orderCard = document.createElement('div');
      orderCard.className = 'order-card';

      const oHeader = document.createElement('div');
      oHeader.className = 'order-card-header';

      const oTitle = document.createElement('div');
      oTitle.className = 'order-card-title';
      const oId = document.createElement('strong');
      oId.textContent = order.orderId;

      const statusPill = document.createElement('span');
      const statusLower = String(order.status || '').toLowerCase();
      let statusClass = 'status-confirmed';
      let shortStatus = 'Confirmed';
      if (statusLower.includes('split-release')) {
        statusClass = 'status-split';
        shortStatus = order.status;
      } else if (statusLower.includes('stock exception')) {
        statusClass = 'status-hold';
        shortStatus = 'Stockout Hold';
      } else if (statusLower.includes('credit hold')) {
        statusClass = 'status-hold';
        shortStatus = 'Credit Hold';
      }
      statusPill.className = `order-status-pill ${statusClass}`;
      statusPill.textContent = shortStatus;
      oTitle.append(oId, statusPill);

      const oTotal = document.createElement('span');
      oTotal.className = 'order-total';
      oTotal.textContent = formatINR(order.total);
      oHeader.append(oTitle, oTotal);
      orderCard.appendChild(oHeader);

      if (Array.isArray(order.items) && order.items.length > 0) {
        const table = document.createElement('table');
        table.className = 'order-lines-table';
        const thead = document.createElement('thead');
        const headRow = document.createElement('tr');
        for (const col of ['SKU', 'Item', 'Qty', 'Rate', 'Subtotal']) {
          const th = document.createElement('th');
          th.textContent = col;
          headRow.appendChild(th);
        }
        thead.appendChild(headRow);
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        for (const line of order.items) {
          const tr = document.createElement('tr');
          const rowVals = [
            line.sku,
            line.name || line.sku,
            `${line.qty} ${line.unit || ''}`.trim(),
            formatINR(line.unitPrice),
            formatINR(line.lineTotal)
          ];
          for (const val of rowVals) {
            const td = document.createElement('td');
            td.textContent = val;
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        orderCard.appendChild(table);
      }

      const policyBadges = [];
      if (order.exceptionAction === 'substituted' || statusLower.includes('substituted')) {
        policyBadges.push({ label: 'Approved substitution', cls: 'policy-badge' });
      }
      if (msg.meta.priorOrderRecalled) {
        policyBadges.push({ label: 'Prior order recalled', cls: 'policy-badge' });
      }
      if (order.exceptionAction === 'split_release' || statusLower.includes('split-release')) {
        policyBadges.push({ label: 'Credit sign-off', cls: 'policy-badge policy-badge-credit' });
      }
      if (policyBadges.length > 0) {
        const badgesRow = document.createElement('div');
        badgesRow.className = 'order-badges-row';
        for (const pb of policyBadges) {
          const b = document.createElement('span');
          b.className = pb.cls;
          b.textContent = pb.label;
          badgesRow.appendChild(b);
        }
        orderCard.appendChild(badgesRow);
      }

      card.appendChild(orderCard);
    }

    if (msg.meta) {
      const metaRow = document.createElement('div');
      metaRow.className = 'msg-meta-row';

      const recallTag = document.createElement('span');
      recallTag.className = 'meta-tag meta-tag-indigo';
      recallTag.textContent = `Recalled: ${msg.meta.recalledCount} memories (${msg.meta.hindsightMode})`;
      metaRow.appendChild(recallTag);

      const llmTag = document.createElement('span');
      llmTag.className = 'meta-tag';
      llmTag.textContent = `Engine: ${msg.meta.llmMode}${msg.meta.modelUsed ? ` (${msg.meta.modelUsed})` : ''}`;
      metaRow.appendChild(llmTag);

      if (msg.meta.orderCreated) {
        const orderTag = document.createElement('span');
        orderTag.className = 'meta-tag meta-tag-good';
        orderTag.textContent = `${msg.meta.orderCreated.orderId} • ${msg.meta.orderCreated.status}`;
        metaRow.appendChild(orderTag);
      }

      if (msg.meta.priorOrderRecalled) {
        const repeatTag = document.createElement('span');
        repeatTag.className = 'meta-tag meta-tag-good';
        repeatTag.textContent = 'Prior order recalled';
        metaRow.appendChild(repeatTag);
      }

      if (msg.meta.retainedMemoryId) {
        const retainTag = document.createElement('span');
        retainTag.className = 'meta-tag meta-tag-good';
        retainTag.textContent = `Retained: ${msg.meta.retainedMemoryId}`;
        metaRow.appendChild(retainTag);
      }

      card.appendChild(metaRow);

      if (msg.meta.reflectionText || msg.meta.recalledMemories?.length || msg.meta.retainedMemoryText) {
        const evidence = document.createElement('details');
        evidence.className = 'turn-memory-evidence';
        const summary = document.createElement('summary');
        summary.textContent = `Hindsight Memory Evidence • ${msg.meta.recalledCount || 0} recalled${msg.meta.retainedMemoryText ? ' • outcome retained' : ''}`;
        evidence.appendChild(summary);

        const bank = document.createElement('p');
        bank.className = 'tiny-meta';
        bank.textContent = `Source bank: ${msg.meta.memoryBankId || 'unknown'}`;
        evidence.appendChild(bank);

        const reflectLabel = document.createElement('strong');
        reflectLabel.textContent = 'Reflect';
        evidence.appendChild(reflectLabel);
        const reflectText = document.createElement('p');
        reflectText.textContent = msg.meta.reflectionText || 'No reflection returned.';
        evidence.appendChild(reflectText);

        const recalled = msg.meta.recalledMemories || [];
        if (recalled.length) {
          const recalledLabel = document.createElement('strong');
          recalledLabel.textContent = 'Recalled memories';
          evidence.appendChild(recalledLabel);
          const recalledList = document.createElement('ul');
          for (const memory of recalled) {
            const item = document.createElement('li');
            item.textContent = `${memory.type || 'memory'}${memory.score !== undefined ? ` • ${memory.score}` : ''}: ${memory.text}`;
            recalledList.appendChild(item);
          }
          evidence.appendChild(recalledList);
        }

        if (msg.meta.retainedMemoryText) {
          const retainedLabel = document.createElement('strong');
          retainedLabel.textContent = 'Retained outcome';
          evidence.appendChild(retainedLabel);
          const retainedText = document.createElement('p');
          retainedText.textContent = msg.meta.retainedMemoryText;
          evidence.appendChild(retainedText);
        }
        card.appendChild(evidence);
      }
    }

    el.chatStream.appendChild(card);
  }
  el.chatStream.scrollTop = el.chatStream.scrollHeight;
}

function renderRightShopContext(workspace) {
  if (!el.rightShopContext || !workspace?.shop) return;
  const shop = workspace.shop;
  el.rightShopContext.textContent = '';

  const titleRow = document.createElement('div');
  titleRow.className = 'card-title-row';
  const h3 = document.createElement('h3');
  h3.textContent = 'Active Shop Context';
  const bankTag = document.createElement('span');
  bankTag.className = 'tiny-meta';
  bankTag.textContent = workspace.bankId;
  titleRow.append(h3, bankTag);

  const grid = document.createElement('div');
  grid.className = 'context-grid';
  const cells = [
    ['Credit Line', `${formatINR(shop.outstandingBalance)} / ${formatINR(shop.creditLimit)} (${shop.creditUtilizationPct}%)`],
    ['Payment Terms', `${shop.paymentTerms} • Headroom ${formatINR(shop.creditHeadroom)}`],
    ['Origin & Buyer', `${shop.city} • ${shop.owner}`],
    ['Open Exceptions', shop.openExceptions?.length ? shop.openExceptions.map((e) => e.id).join(', ') : 'None open']
  ];
  for (const [label, value] of cells) {
    const cell = document.createElement('div');
    const lbl = document.createElement('span');
    lbl.className = 'context-cell-label';
    lbl.textContent = label;
    const val = document.createElement('strong');
    val.textContent = value;
    cell.append(lbl, val);
    grid.appendChild(cell);
  }

  el.rightShopContext.append(titleRow, grid);
}

function renderHindsightPanel(workspace, trace = null) {
  renderRightShopContext(workspace);
  el.bankIdLabel.textContent = `bank_id: ${workspace.bankId}`;
  const hsStatus = trace?.hindsightStatus || workspace.hindsightStatus;
  if (hsStatus?.apiCalls && el.hindsightCallsLabel) {
    const c = hsStatus.apiCalls;
    el.hindsightCallsLabel.textContent = `Calls: ${c.retain} retain • ${c.recall} recall • ${c.reflect} reflect`;
  }
  const memories = trace?.allMemories || workspace.memories || [];
  el.memoryCountBadge.textContent = `${memories.length} facts`;

  const reflectObj = trace?.reflect || workspace.reflection;
  el.reflectContent.textContent = reflectObj?.text || 'No reflection available yet.';
  el.reflectLatency.textContent = reflectObj?.latencyMs !== undefined ? `${reflectObj.latencyMs}ms (${reflectObj.mode})` : '';

  const recallObj = trace?.recall;
  el.recallLatency.textContent = recallObj?.latencyMs !== undefined ? `recall ${recallObj.latencyMs}ms` : '';

  const recalledIds = new Set((recallObj?.results || workspace.recalled || []).map((r) => r.id));
  const scoreMap = new Map((recallObj?.results || workspace.recalled || []).map((r) => [r.id, r.score]));

  el.memoryList.textContent = '';
  if (memories.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'meta-line';
    empty.textContent = 'Empty bank (Turn 1 cold start). Send a turn or click "Seed Turn 10" to populate shop memory.';
    el.memoryList.appendChild(empty);
    return;
  }

  for (const mem of memories) {
    const item = document.createElement('div');
    const isNew = state.lastNewMemoryId && mem.id === state.lastNewMemoryId;
    item.className = `memory-item ${isNew ? 'new-retained' : ''}`;

    const top = document.createElement('div');
    top.className = 'memory-item-top';

    const typeBadge = document.createElement('span');
    typeBadge.className = 'type-badge';
    typeBadge.textContent = mem.type || 'fact';

    const right = document.createElement('span');
    right.className = 'tiny-meta';
    const score = scoreMap.get(mem.id);
    if (isNew) {
      right.textContent = 'RETAINED THIS TURN';
    } else if (recalledIds.has(mem.id) && typeof score === 'number') {
      right.textContent = `recalled • ${score}`;
    } else {
      right.textContent = mem.id;
    }

    top.append(typeBadge, right);

    const body = document.createElement('div');
    body.textContent = mem.text;

    item.append(top, body);
    el.memoryList.appendChild(item);
  }
}

function renderWorkspace(workspace, trace = null) {
  state.workspace = workspace;
  const { shop } = workspace;

  el.activeShopTitle.textContent = shop.name;
  el.activeShopMeta.textContent = `${shop.city} • ${shop.tier} • Headroom: ${formatINR(shop.creditHeadroom)}`;
  el.turnBadge.textContent =
    shop.turnCount === 0
      ? 'Turn 0 (Cold Start)'
      : `Turn ${shop.turnCount}${workspace.memories.length > 0 ? ' (Memory Active)' : ''}`;

  renderShopSnapshot(shop);
  renderQuickPrompts(shop);
  renderConversation(workspace.conversation);
  renderHindsightPanel(workspace, trace);
}

async function refreshShopsAndHealth() {
  const [health, shopsData] = await Promise.all([apiJson('/api/health'), apiJson('/api/shops')]);
  renderStatusPills(health);
  state.shops = shopsData.shops;
  if (!state.activeShopId && state.shops.length > 0) {
    state.activeShopId = state.shops[0].id;
  }
  renderShopList();
}

async function selectShop(shopId) {
  state.activeShopId = shopId;
  state.lastNewMemoryId = null;
  renderShopList();
  const workspace = await apiJson(`/api/shops/${encodeURIComponent(shopId)}`);
  renderWorkspace(workspace);
}

async function setBusy(flag) {
  state.busy = flag;
  el.sendBtn.disabled = flag;
  el.seedTurn10Btn.disabled = flag;
  el.resetTurn1Btn.disabled = flag;
  el.compareDemoBtn.disabled = flag;
  if (el.resetLiveDemoBtn) el.resetLiveDemoBtn.disabled = flag;
}

el.chatForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (state.busy || !state.activeShopId) return;
  const message = el.chatInput.value.trim();
  if (!message) return;

  await setBusy(true);
  try {
    const res = await apiJson('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        shopId: state.activeShopId,
        message,
        retainOutcome: el.retainToggle.checked
      })
    });
    el.chatInput.value = '';
    state.lastNewMemoryId = res.hindsightTrace?.retain?.memory?.id || null;
    if (state.workspace) {
      state.workspace.shop = res.shop;
      state.workspace.conversation = [...(state.workspace.conversation || []), res.userMessage, res.assistantMessage];
      state.workspace.memories = res.hindsightTrace?.allMemories || state.workspace.memories;
      state.workspace.reflection = res.hindsightTrace?.reflect || state.workspace.reflection;
      state.workspace.hindsightStatus = res.hindsightTrace?.hindsightStatus || state.workspace.hindsightStatus;
      renderWorkspace(state.workspace, res.hindsightTrace);
    }
    await refreshShopsAndHealth();
  } catch (err) {
    alert(`Error: ${err.message}`);
  } finally {
    await setBusy(false);
  }
});

el.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    el.chatForm.requestSubmit();
  }
});

el.resetTurn1Btn.addEventListener('click', async () => {
  if (!state.activeShopId || state.busy) return;
  await setBusy(true);
  try {
    state.lastNewMemoryId = null;
    const workspace = await apiJson('/api/demo/mode', {
      method: 'POST',
      body: JSON.stringify({ shopId: state.activeShopId, mode: 'turn1' })
    });
    await refreshShopsAndHealth();
    renderWorkspace(workspace);
  } finally {
    await setBusy(false);
  }
});

el.seedTurn10Btn.addEventListener('click', async () => {
  if (!state.activeShopId || state.busy) return;
  await setBusy(true);
  try {
    state.lastNewMemoryId = null;
    const workspace = await apiJson('/api/demo/mode', {
      method: 'POST',
      body: JSON.stringify({ shopId: state.activeShopId, mode: 'turn10' })
    });
    await refreshShopsAndHealth();
    renderWorkspace(workspace);
  } finally {
    await setBusy(false);
  }
});

el.manualRetainForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!state.activeShopId || state.busy) return;
  const content = el.manualMemoryText.value.trim();
  if (!content) return;

  await setBusy(true);
  try {
    const res = await apiJson('/api/retain', {
      method: 'POST',
      body: JSON.stringify({
        shopId: state.activeShopId,
        type: el.manualMemoryType.value,
        content
      })
    });
    el.manualMemoryText.value = '';
    state.lastNewMemoryId = res.retain?.memory?.id || null;
    if (state.workspace) {
      state.workspace.memories = res.memories;
      state.workspace.reflection = res.reflection;
      state.workspace.hindsightStatus = res.hindsightStatus;
      renderWorkspace(state.workspace, {
        reflect: res.reflection,
        allMemories: res.memories,
        hindsightStatus: res.hindsightStatus
      });
    }
    await refreshShopsAndHealth();
  } finally {
    await setBusy(false);
  }
});

el.compareDemoBtn.addEventListener('click', async () => {
  if (!state.activeShopId || state.busy) return;
  await setBusy(true);
  try {
    const data = await apiJson('/api/demo/compare', {
      method: 'POST',
      body: JSON.stringify({ shopId: state.activeShopId })
    });

    el.compareDialogSub.textContent = `${data.shopName} • bank_id: ${data.bankId} • Synthetic fixture-history replay`;
    el.compareBody.textContent = '';

    const buildCol = (title, isTurn10, block) => {
      const col = document.createElement('section');
      col.className = `compare-col ${isTurn10 ? 'compare-col-turn10' : ''}`;

      const h3 = document.createElement('h3');
      h3.textContent = title;

      const promptBox = document.createElement('div');
      promptBox.className = 'compare-box';
      const pStrong = document.createElement('strong');
      pStrong.textContent = 'Shop Request: ';
      promptBox.append(pStrong, document.createTextNode(block.prompt));

      const reflectBox = document.createElement('div');
      reflectBox.className = 'compare-box';
      const rStrong = document.createElement('strong');
      rStrong.textContent = `Hindsight Recall (${block.recalledCount} memories) & Reflect:\n`;
      reflectBox.append(rStrong, document.createTextNode(block.reflection));

      const replyBox = document.createElement('div');
      replyBox.className = 'compare-box';
      renderFormattedText(replyBox, block.reply);

      col.append(h3, promptBox, reflectBox, replyBox);
      if (block.orderCreated) {
        const orderMeta = document.createElement('div');
        orderMeta.className = 'compare-box';
        const oStrong = document.createElement('strong');
        oStrong.textContent = `Order Outcome: ${block.orderCreated.orderId} • ${block.orderCreated.status} (${formatINR(block.orderCreated.total)})`;
        orderMeta.appendChild(oStrong);
        col.appendChild(orderMeta);
      }
      return col;
    };

    el.compareBody.append(
      buildCol('Turn 1 — Cold Start (0 Memories)', false, data.turn1),
      buildCol(`Turn 10 — Memory-Guided (${data.turn10.recalledCount} Recalled Facts)`, true, data.turn10)
    );

    el.compareDialog.showModal();
  } finally {
    await setBusy(false);
  }
});

el.refreshReflectBtn.addEventListener('click', async () => {
  if (!state.activeShopId || state.busy) return;
  await setBusy(true);
  try {
    const res = await apiJson('/api/reflect', {
      method: 'POST',
      body: JSON.stringify({ shopId: state.activeShopId })
    });
    if (state.workspace) {
      state.workspace.reflection = res.reflection;
      state.workspace.hindsightStatus = res.hindsightStatus;
      renderHindsightPanel(state.workspace, {
        reflect: res.reflection,
        hindsightStatus: res.hindsightStatus,
        allMemories: state.workspace.memories
      });
    }
    await refreshShopsAndHealth();
  } finally {
    await setBusy(false);
  }
});

el.closeCompareBtn.addEventListener('click', () => el.compareDialog.close());

if (el.resetLiveDemoBtn) {
  el.resetLiveDemoBtn.addEventListener('click', async () => {
    if (state.busy) return;
    await setBusy(true);
    try {
      state.lastNewMemoryId = null;
      try {
        await apiJson('/api/demo/live-reset', {
          method: 'POST',
          body: JSON.stringify({ scenarioId: 'clothledger-b2b-live-v1' })
        });
      } catch (err) {
        // Fallback to resetting the active shop locally if remote Hindsight clearing failed
        if (state.activeShopId) {
          await apiJson('/api/demo/mode', {
            method: 'POST',
            body: JSON.stringify({ shopId: state.activeShopId, mode: 'turn1' })
          });
        } else {
          throw err;
        }
      }
      await refreshShopsAndHealth();
      if (state.activeShopId) {
        await selectShop(state.activeShopId);
      }
    } catch (err) {
      alert(`Reset failed: ${err.message}`);
    } finally {
      await setBusy(false);
    }
  });
}

el.openCatalogBtn.addEventListener('click', async () => {
  const { catalog } = await apiJson('/api/catalog');
  el.catalogTableBody.textContent = '';
  for (const item of catalog) {
    const tr = document.createElement('tr');
    const cells = [
      item.sku,
      `${item.name}\n${item.fabric}`,
      `${item.color}\n${item.widthOrSize}`,
      `${item.gsm} GSM`,
      `${formatINR(item.wholesalePrice)} / ${item.unit} (MOQ ${item.moq})`,
      item.stockQty === 0 ? 'OUT OF STOCK (0)' : `${item.stockQty} ${item.unit}`,
      (item.substitutes || []).join(', ') || '—'
    ];
    for (const val of cells) {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    }
    el.catalogTableBody.appendChild(tr);
  }
  el.catalogDialog.showModal();
});

el.closeCatalogBtn.addEventListener('click', () => el.catalogDialog.close());

async function init() {
  await refreshShopsAndHealth();
  if (state.activeShopId) {
    await selectShop(state.activeShopId);
  }
}

init().catch((err) => {
  console.error(err);
});
