# ClothLedger Memory Agent

**ClothLedger Memory Agent** is a B2B cloth & apparel wholesale order and exception assistant powered by **Hindsight** persistent agent memory (`recall` → `reflect` → `retain` per retail shop `bank_id`) and a single active OpenAI-compatible or Vertex Express LLM per turn (`LlmAgentEngine`, with non-tool and deterministic fallbacks).

> **Synthetic vs. Live Disclosure:** The live walkthrough ships with synthetic retail shop, exception, and catalog fixtures; live turns run against the active shop's Hindsight memory bank (or local fallback when offline). All `25`-, `60`-, and `120`-deal benchmarks, the side-by-side `Compare Turn 1 vs Turn 10` modal replay, and `$50/mo` B2B ROI calculations are **synthetic test/benchmark data**—never live production customer traffic.

---

## What Problem It Solves

Wholesale textile distributors manage repeat orders across dozens of local retail shops where routine reorders repeatedly collide with shop-specific exceptions:
- **Stockouts & approved fabric substitutions:** e.g., *Kaveri Silk* rejects polyester Chanderi (`CHD-402-IVR`) when `CHD-401-IVR` stocks out and pre-approves `MDL-408-IVR` (125 GSM Modal Silk).
- **Shrinkage & dye-lot rules:** e.g., *Noor Boutique* banned 40s Rayon Slub (`RYN-601-TER`) after shrinkage returns and routes to Pre-Shrunk 60s Cambric (`CMB-608-TER`); *Kaveri Silk* upgrades `BRC-512-EMR` to dye-locked `BRC-515-EMR`.
- **Credit ceilings & split-release invoicing:** e.g., *Metro Menswear* approves a 50% UPI/NEFT split-release advance above 90% utilization, whereas *Deccan Handloom* enforces strict Net-15 credit holds with no split-releases.
- **Receiving dock & pack constraints:** e.g., Tuesday/Thursday 8:30–11:00 AM dock windows or 38/40/42/44 Slim Fit pack ratios.

Without persistent memory, every repeat order turns into another multi-turn clarification delay. With per-shop **Hindsight** memory, the agent moves from **Turn 1 (Cold Start)** clarifications to **Same-Dealer Repeat Order Recognition** in a single turn.

---

## Core Architecture & Memory Rules

ClothLedger has **no external Supabase or SQL database**. Application state relies on **Hindsight memory** (`PUT /v1/default/banks/{bank_id}`, `recall`, `reflect`, `retain`) paired with the **Node.js 20+ backend**:
- **`WholesaleLedger` ([ledger.js](file:///Users/manoj/soloperform/src/domain/ledger.js)):** Holds shop balances, credit headroom, catalog SKUs, and recent orders in memory with **atomic JSON persistence** (`tmp` + `rename` via `_drainSaves()` / `flush()` to gitignored `data/runtime-state.json`).
- **`HindsightClient` ([client.js](file:///Users/manoj/soloperform/src/hindsight/client.js)):** Mirrors per-shop banks atomically (`flush()` to gitignored `data/runtime-memory.json`), caps concurrent outbound calls with `ConcurrencyLimiter`, retries transient `429/502/503/504` errors (`retryTransient`), and falls back cleanly to local lexical memory recall when offline.
- **`ClothLedgerOrchestrator` ([orchestrator.js](file:///Users/manoj/soloperform/src/orchestrator.js)):** Uses **`KeyedMutex`** ([asyncControl.js](file:///Users/manoj/soloperform/src/utils/asyncControl.js)) per `shopId` so mutations and memory loops for the same dealer serialize safely while distinct dealers execute concurrently.

### Single-LLM Runtime vs. Team Collaboration
- **Inside ClothLedger runtime:** Each chat turn runs **one active LLM** (`gemini-3.5-flash-lite` or Groq `openai/gpt-oss-120b`, with fallback model `gemini-flash-latest` / `qwen/qwen3-32b`, plain no-tools fallback, and deterministic memory-grounded fallback in [llm/client.js](file:///Users/manoj/soloperform/src/llm/client.js)). ClothLedger does not claim multi-agent routing inside the runtime.
- **Across development & submission workflow:** Multi-agent/multi-model collaboration happens across our development tools and **Band AI** room **`clothledger-mvp`** (`b482037e-01ea-4da9-b26d-5cc3322787c9`).

### Per-Shop `bank_id` Isolation & `recall` → `reflect` → `retain` Loop
Every retail shop is assigned an isolated memory bank (`bank_id = <HINDSIGHT_BANK_PREFIX>-<shopId>`, initialized via `PUT /v1/default/banks/{bank_id}` with shop-specific missions) so one retailer's fabric bans never leak into another retailer's credit rules:
1. **`recall` (`POST /v1/default/banks/{bank_id}/memories/recall`):** Queries the shop's bank for relevant past substitution preferences, dye/shrinkage bans, credit rules, dock constraints, and prior `order_outcome` records before generating a response.
2. **`reflect` (`POST /v1/default/banks/{bank_id}/reflect`):** Synthesizes recalled facts against the incoming shop message to surface active guardrails before tool execution.
3. **LLM + Grounded Ledger Tools (`handleChatTurn`):** Executes inventory/substitute checks, credit status checks, order creation, and exception resolution (`LlmAgentEngine`).
4. **`retain` (`POST /v1/default/banks/{bank_id}/memories`):** Persists the turn outcome or operator-entered policy back into the shop's bank so subsequent repeat orders recall it immediately.

### Learning Curve & UI Transparency
- **Turn 1 (Cold Start — `0` recalled memories):** The agent detects stockouts or credit proximity, lists raw substitutes, and asks clarifying questions instead of guessing (`orderCreated: null`).
- **Rule Retention & Reflection (`POST /api/retain` or turn outcomes):** Retaining buyer rules updates the right-hand **Hindsight Memory** inspector (`Active Shop Context`, `Reflect Synthesis (Pre-Reply)`, and `Recalled & Retained Bank`).
- **Same-Dealer Repeat Recognition:** When the same shop places another order, ClothLedger automatically applies learned swaps/credit policies, renders structured order line tables and policy badges (`Approved substitution`, `Prior order recalled`, `Credit sign-off`), tags the message with **`Prior order recalled`**, and exposes an expandable **`Hindsight Memory Evidence`** drawer (`Source bank`, `Reflect`, scored `Recalled memories`, and `Retained outcome`).

```
Web UI (public/)
  ├── Retail Shop Accounts & Credit Utilization (Left Rail)
  ├── Order Workflow, Structured Order Cards & Hindsight Memory Evidence (Center)
  └── Active Shop Context, Reflect Synthesis, Recalled/Retained Bank & Manual Retain (Right Rail)
        │
        ▼
Node.js 20+ Server (server.js) — No External Supabase/SQL DB
  └── ClothLedgerOrchestrator (src/orchestrator.js — KeyedMutex per shopId)
        ├── HindsightClient (src/hindsight/client.js — per-shop bank_id + ConcurrencyLimiter + atomic flush())
        ├── LlmAgentEngine (src/llm/client.js — single active LLM per turn + deterministic fallback)
        └── WholesaleLedger (src/domain/ledger.js — catalog, stock, credit, atomic flush())
```

---

## Synthetic Multi-Dealer Benchmarks & `$50/mo` B2B Value Modeling

> **Explicit Synthetic Notice:** All datasets, throughput/latency figures, exception counts, and `$50/month` (`~₹4,250/month`) ROI multiples below come from **synthetic test/benchmark scripts** running in simulated in-process HTTP mode (`synthetic-http-simulation`), not live customer production traffic.

| Benchmark Command | Dataset Scope | Cold-Start Escalations | Memory Checkpoints (`avgRecalledMemories`) | Automated Exceptions | Synthetic ROI vs `$50/mo` (`~₹4,250/mo`) |
| --- | --- | --- | --- | --- | --- |
| `npm run benchmark` | **25 synthetic deals** / **8 dealers** ([synthetic25Deals.js](file:///Users/manoj/soloperform/src/data/synthetic25Deals.js)) | Pre-seeded (`0`) | `C1: 1.00` → `C2: 2.00` → `C3: 3.22` | `18` (`11` subs, `5` split-release, `2` credit holds) | `₹3,02,190` rescued / `₹4,89,180` GMV (`71.1x`, `3.6` ops hrs saved) |
| `npm run benchmark:scale` | **60 synthetic deals** / **12 dealers** incl. `3` cold-start onboarding shops ([synthetic60Deals.js](file:///Users/manoj/soloperform/src/data/synthetic60Deals.js)) | `3` at `C1` → `0` (`C2–C4`) | `C1: 1.00` → `C2: 2.40` → `C3: 3.67` → `C4: 4.93` | `48` (`27` subs, `13` split-release, `8` credit holds) | `₹8,27,000` rescued / `₹11,39,210` GMV (`194.6x`, `9.6` ops hrs saved) |
| `npm run benchmark:120` | **120 synthetic deals** / **16 dealers** incl. `4` cold-start onboarding shops ([synthetic120Deals.js](file:///Users/manoj/soloperform/src/data/synthetic120Deals.js)) | `4` at `C1` → `0` (`C2–C4`) | `C1: 1.29` → `C2: 3.20` → `C3: 5.13` → `C4: 7.06` (`avgBankMemoriesStored`: `2.29` → `8.06`) | `90` (`40` substituted orders [`41` stockouts, `15` shrinkage bans, `19` dye-lot upgrades across lines], `30` split-release, `20` credit holds) | `₹1,549,670` rescued / `₹2,358,110` GMV (`364.6x`, `18` ops hrs saved) |

Observed synthetic load performance on `npm run benchmark:120` ([benchmark-120-deals.mjs](file:///Users/manoj/soloperform/scripts/benchmark-120-deals.mjs)):
- **Concurrent waves (`waveSize = 16`, stressing same-shop `KeyedMutex` + 4-way `ConcurrencyLimiter`):** `120/120` HTTP `200`, `385 ms`, **`311.7 deals/sec`**, p50 `37 ms`, p95 `49 ms`, `concurrencyLimiterPeak: 4`, `keyedMutexVerified: true`.
- **Sequential baseline (`waveSize = 1`):** `120/120` HTTP `200`, `1044 ms`, **`114.9 deals/sec`**, p50 `8 ms`, p95 `9 ms`, **`120/120` outcome parity** (`2.71x` concurrent speedup).
- **Onboarding proof:** All 4 cold-start dealers started at `0` recalled memories (`COLD_START_ESCALATION` at `C1`), gained `+7` recalled facts by `C4`, and auto-resolved `6/6` (`100%`) repeat orders across `C2–C4`.

---

## Setup & Run Instructions

### Prerequisites
- **Node.js 20+** (zero external npm dependencies)

### 1. Configure Environment
Copy `.env.example` to `.env` (keep `.env` and `data/` untracked/ignored):

```bash
cp .env.example .env
```

Supported variables in [config.js](file:///Users/manoj/soloperform/src/config.js):
- `PORT`: HTTP server port (default `3000`)
- `HINDSIGHT_API_URL`: Hindsight base URL (e.g. `https://api.hindsight.ai` or `https://api.hindsight.vectorize.io`)
- `HINDSIGHT_API_KEY`: Hindsight Bearer token
- `HINDSIGHT_BANK_PREFIX`: Per-shop `bank_id` prefix (default `clothledger`)
- `LLM_PROVIDER`: Optional (`openai-compatible` default, or `vertex-express`)
- `LLM_BASE_URL` / `OPENAI_BASE_URL`: Optional custom endpoint URL
- `LLM_API_KEY` (or `GROQ_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY`): Single active LLM provider key (`AQ.`/`AIza` keys auto-route to Gemini; other keys default to Groq)
- `LLM_MODEL` / `LLM_FALLBACK_MODEL`: Primary and fallback model IDs

> **Offline / Local Fallback:** When `HINDSIGHT_API_URL` or `LLM_API_KEY` are omitted or unreachable, ClothLedger runs cleanly using local lexical memory banks and deterministic grounded tool logic while surfacing status pills in the header.

### 2. Start & Verify
```bash
npm start            # Start server on http://localhost:3000
npm run dev          # Development mode with --watch
npm test             # Run 10/10 automated tests (tests/*.test.js)
npm run demo:check   # Verify Turn 1 -> Mid-Run -> Turn 10 -> Compare curve
npm run demo:reset   # Reset synthetic live-demo fixtures & banks on :3000
npm run benchmark        # Run 25-deal synthetic benchmark
npm run benchmark:scale  # Run 60-deal synthetic scale benchmark
npm run benchmark:120    # Run 120-deal concurrent vs sequential synthetic load benchmark
```

---

## Walkthrough: Turn 1 vs. Turn 10 Live Desk (`http://localhost:3000`)

1. **Pre-Flight Reset:** Start `npm start`, run `npm run demo:reset` (or click **Reset Demo** in the top bar), and confirm the **Synthetic fixture workspace** badge and header status pills (`Hindsight` + `LLM`).
2. **Turn 1 (Cold Start):** Select **Kaveri Silk & Ethnic Emporium**, click **Turn 1 (Cold Start)**, and send: *"We need 80m Pure Chanderi Ivory (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR) for a bridal capsule this week."*
   - `0` memories recalled; the agent flags the `CHD-401-IVR` stockout, lists candidate substitutes, and pauses for confirmation without guessing.
3. **Mid-Run Rule Retain:** In **Retain Explicit Shop Rule**, retain a preference (e.g., reject polyester `CHD-402-IVR`, approve `MDL-408-IVR` 125 GSM, upgrade `BRC-512-EMR` to dye-locked `BRC-515-EMR`). Verify **Reflect Synthesis (Pre-Reply)** updates.
4. **Immediate Same-Dealer Repeat Recognition:** Re-send the repeat bridal order prompt. Expect `Recall` + `Reflect` before replying, a structured **Confirmed** order card with `MDL-408-IVR` and `BRC-515-EMR`, `Approved substitution` / `Prior order recalled` badges, and an expandable **`Hindsight Memory Evidence`** drawer showing `Source bank`, `Reflect`, scored `Recalled memories`, and `Retained outcome`.
5. **Seeded Turn 10 & Credit Split-Release:** Click **Seed Turn 10** on Kaveri (or switch to **Metro Menswear & Tailors**, click **Seed Turn 10**, and send *"Need 60m Belgian Flax Linen White (LIN-201-WHT) and 24 pcs Giza Oxford Blue Slim Fit shirts (GZA-110-OXB) before Saturday."*) to see `LNC-209-WHT` substitution + `Split-Release` (`Credit sign-off` badge).
6. **Side-by-Side Comparison Replay:** Click **Compare Turn 1 vs Turn 10** to open the synthetic fixture-history replay dialog with side-by-side `Order Outcome` comparisons.

---

## Key HTTP API Endpoints ([server.js](file:///Users/manoj/soloperform/server.js))

- `GET /api/health` — Hindsight readiness, active LLM provider/model, shop count, and `KeyedMutex`/`ConcurrencyLimiter` runtime metrics (no secrets exposed)
- `GET /api/shops` & `GET /api/shops/:id` — Shop credit balances, conversation history, recalled memories, and pre-reply reflection
- `GET /api/catalog` — Synthetic wholesale textile SKU catalog
- `POST /api/chat` — Executes `KeyedMutex`-locked `recall` + `reflect` → LLM/fallback turn → `retain`
- `POST /api/retain` & `POST /api/reflect` — Manual shop rule retention and reflection refresh
- `POST /api/demo/mode` — Switch a shop between `turn1` (cold start) and `turn10` (seeded Turns 2–9 batch)
- `POST /api/demo/live-reset` — Reset synthetic live-demo fixtures (`clothledger-b2b-live-v1`)
- `POST /api/demo/compare` — Generate synthetic fixture-history Turn 1 vs Turn 10 comparison
