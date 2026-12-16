# ClothLedger Memory Agent

**ClothLedger Memory Agent** is a B2B cloth & apparel wholesale order and exception assistant powered by **Hindsight** persistent agent memory (`retain` / `recall` / `reflect` per retail shop `bank_id`) and an OpenAI-compatible LLM tool-calling engine (supporting Google Gemini `gemini-3.5-flash-lite` as well as Groq `openai/gpt-oss-120b` and `qwen/qwen3-32b`, with safe non-tool and deterministic fallbacks).

## What Problem It Solves

Wholesale textile distributors handle hundreds of repeat orders from local retail shops every week—and almost every order hits subtle, shop-specific exceptions:
- **Stockouts & fabric substitutions** (e.g., *Kaveri Silk* rejects polyester Chanderi blends but pre-approves `MDL-408-IVR` 125 GSM Modal Silk).
- **Dye-lot & shrinkage bans** (e.g., *Noor Boutique* banned unwashed 40s Rayon Slub after a 6% shrinkage return and auto-routes to Pre-Shrunk 60s Cambric).
- **Credit ceilings & split releases** (e.g., *Metro Menswear* sits at 92.7% credit utilization and pre-approves split-release invoicing with an upfront advance rather than holding dispatch).
- **Receiving dock & pack rules** (e.g., Tuesday/Thursday 8:30–11:00 AM dock windows, 38/40/42/44 size pack ratios).

Without persistent memory, every repeat order becomes a slow multi-turn clarification loop. With **Hindsight**, each shop has an isolated memory `bank_id` (`clothledger-<shop-id>`) that improves measurably from **Turn 1 (Cold Start)** to **Turn 10 (1-Turn Resolution)**.

---

## How Hindsight Memory Drives ClothLedger

Every retail shop gets its own isolated Hindsight memory bank (`bank_id = <HINDSIGHT_BANK_PREFIX>-<shopId>`), initialized via `PUT /v1/default/banks/{bank_id}` with shop-specific `retain_mission`, `reflect_mission`, and disposition settings. This guarantees zero cross-shop leakage—*Kaveri Silk*'s fabric bans never bleed into *Metro Menswear*'s credit policies.

### 3-Step Per-Turn Memory Loop
1. **Recall (`POST /v1/default/banks/{bank_id}/memories/recall`):** Before replying, retrieves relevant past substitution approvals, shrinkage/dye-lot bans, credit ceiling rules, and dock constraints ranked by relevance.
2. **Reflect (`POST /v1/default/banks/{bank_id}/reflect`):** Synthesizes those recalled facts alongside the incoming order message into actionable guardrails fed directly to the LLM and inventory/credit tools.
3. **Retain (`POST /v1/default/banks/{bank_id}/memories`):** Captures the turn's order outcome, substitution choice, or operator rule back into the shop's bank (with string-typed metadata and bounded concurrency/retry) so subsequent orders immediately benefit.

### Before vs. After Learning Curve
- **Turn 1 (Cold Start — 0 memories):** When a shop requests an out-of-stock SKU (`CHD-401-IVR`) or nears its credit ceiling, the agent flags the exception, lists raw catalog alternatives (including specs the buyer will reject), and pauses to ask clarifying questions instead of guessing.
- **Mid-Run (Rule Retained):** After one exception resolution or operator entry (`POST /api/retain`), Hindsight stores durable rules such as *"rejects polyester `CHD-402-IVR`, approved `MDL-408-IVR` 125 GSM"* or *"approves 50% UPI split-release over 90% credit utilization"*.
- **Turn 10 / Repeat Deals (Memory-Guided):** On the same terse repeat order, `recall` + `reflect` supply the shop's exact preferences *before* tool execution—automatically substituting `CHD-401-IVR -> MDL-408-IVR`, upgrading `BRC-512-EMR -> BRC-515-EMR`, locking Tue/Thu AM delivery windows, or staging split-release dispatches in a single turn.

---

## $50/Month B2B Value Story & Synthetic 25-Deal Benchmark

> **Synthetic Benchmark Disclosure:** The 25-deal dataset in [synthetic25Deals.js](file:///Users/manoj/soloperform/src/data/synthetic25Deals.js) (`SYNTHETIC_BENCHMARK_DATASET`) is **explicitly synthetic** test data designed to benchmark multi-shop concurrency, memory checkpoints, and B2B unit economics across 8 local textile shops.

Running `npm run benchmark` ([benchmark-25-deals.mjs](file:///Users/manoj/soloperform/scripts/benchmark-25-deals.mjs)) in simulated HTTP mode (5ms latency per call, 5-deal concurrent waves, 4-way API limiter) demonstrates:
- **Throughput & Reliability:** `25/25` synthetic deals resolved (`0` failures) in `138ms` (`181.2 deals/sec`, p50 `24ms`, p95 `34ms`).
- **Compounding Memory Checkpoints:** Average recalled memories per deal grow cleanly across the run (`C1: 1.00` → `C2: 2.00` → `C3: 3.22`).
- **Automated Exception Resolution:** `18` exceptions resolved without manual back-and-forth (`11` stockout/quality auto-substitutions, `5` credit split-releases, `2` strict credit holds, `7` standard orders).
- **ROI vs. $50/month (~₹4,250/mo):** Across `₹4,89,180` in total synthetic GMV, `₹3,02,190` in exception-rescued GMV (**`71.1x`** the `$50/mo` subscription) was unblocked automatically while saving ~`3.6` operator hours (at 12 mins/exception).

---

## Architecture

```
Web UI (public/)
  ├── Retail Shop Ledger & Credit Bars
  ├── Order & Exception Conversation Workflow
  └── Live Hindsight Memory Inspector (Reflect + Recall + Retain)
        │
        ▼
Orchestrator (src/orchestrator.js)
  ├── 1. HindsightClient (src/hindsight/client.js)
  │     ├── POST /v1/default/banks/{bank_id}/memories/recall
  │     ├── POST /v1/default/banks/{bank_id}/reflect
  │     └── POST /v1/default/banks/{bank_id}/memories (retain)
  │     └── Automatic local memory-bank fallback if offline/unconfigured
  ├── 2. LlmAgentEngine (src/llm/client.js)
  │     ├── OpenAI-compatible /chat/completions with wholesale tools
  │     ├── Safe retry without tools if provider tool-calling fails
  │     └── Deterministic memory-grounded fallback if API key is absent
  └── 3. WholesaleLedger (src/domain/ledger.js)
        └── Realistic textile SKUs, GSM specs, stock levels, & credit checks
```

---

## Setup & Run Instructions

### Prerequisites
- **Node.js 20+** (tested on Node 25.9.0 — uses zero external npm dependencies)

### 1. Configure Environment
Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Environment variables:
- `PORT`: HTTP server port (default `3000`)
- `HINDSIGHT_API_URL`: Hindsight base URL (`https://api.hindsight.ai` for Hindsight Cloud, `https://api.hindsight.vectorize.io`, or self-hosted `http://localhost:8888`)
- `HINDSIGHT_API_KEY`: Hindsight Bearer token (`hsk_...`)
- `HINDSIGHT_BANK_PREFIX`: Prefix for per-shop `bank_id` (default `clothledger`)
- `LLM_BASE_URL`: Optional OpenAI-compatible base URL (defaults to `https://generativelanguage.googleapis.com/v1beta/openai` for Google `AQ.`/`AIza` keys, or `https://api.groq.com/openai/v1` otherwise)
- `LLM_API_KEY`: Your Groq, OpenAI, or Google Gemini API key
- `LLM_MODEL`: Primary model (defaults to `gemini-3.5-flash-lite` for Google keys or `openai/gpt-oss-120b` for Groq)
- `LLM_FALLBACK_MODEL`: Secondary model (defaults to `gemini-flash-latest` for Google keys or `qwen/qwen3-32b` for Groq)

> **Offline / Demo Resilience:** If `HINDSIGHT_API_URL` or `LLM_API_KEY` are left blank (or unreachable), ClothLedger automatically falls back to its local Hindsight-compatible memory store and deterministic memory-grounded wholesale engine while clearly showing the active mode in the UI header.

### 2. Start the App

```bash
npm start
```

For local development with automatic server restart:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 3. Run Automated Tests

```bash
npm test
```

### 4. Run Synthetic 25-Deal B2B Benchmark & Demo Curve Check

Run the clearly synthetic 25-deal multi-shop benchmark (8 synthetic retail shops, stockout substitutions, dye/shrinkage bans, credit split-releases vs holds, and memory checkpoints):

```bash
npm run benchmark
```

Run the automated Turn 1 → Mid-Run → Turn 10 learning-curve verification (in-process, or pass `--url http://localhost:3000` against a running server):

```bash
npm run demo:check
```

---

## Walkthrough: Turn 1 vs Turn 10 Demo (`http://localhost:3000`)

1. **Pre-Flight:** Start `npm start`, open `http://localhost:3000`, and check the header pills (`Hindsight: Live API (200 OK)` or `Local Memory Bank`, plus `LLM: ...`).
2. **Turn 1 (Cold Start):** Select **Kaveri Silk & Ethnic Emporium**, click **Turn 1 (Cold Start)**, click **Run Canonical Repeat Order**, and send.
   - *Result:* `0` memories recalled. The agent flags the `CHD-401-IVR` stockout, lists candidate substitutes (including synthetic `CHD-402-IVR`), and pauses for buyer confirmation.
3. **Mid-Run (Retain Explicit Rule):** In the right-hand **Hindsight Memory** panel, use **Retain Explicit Shop Rule** (e.g., *"Shop rejects polyester CHD-402-IVR and approves MDL-408-IVR 125 GSM for Ivory Chanderi stockouts"*), and observe **Reflect Synthesis** immediately incorporate the rule.
4. **Turn 10 (Memory-Guided Resolution):** Click **Seed Turn 10** (batches Turns 2–9 into `clothledger-kaveri-silk-house` and updates `Reflect Synthesis`), then run the same repeat order prompt.
   - *Result:* Before replying, ClothLedger runs Hindsight `recall` + `reflect`, automatically upgrades `CHD-401-IVR -> MDL-408-IVR` (125 GSM Modal Silk) and `BRC-512-EMR -> BRC-515-EMR` (dye-locked Emerald Jacquard), locks the Tuesday/Thursday AM dock slot, confirms the order in one turn, and highlights the newly retained turn outcome.
5. **Side-by-Side Comparison & Scale Proof:** Switch to **Metro Menswear & Tailors** (93% credit utilization), click **Compare Turn 1 vs Turn 10** to show cold-start vs split-release resolution side by side, and pair with `npm run benchmark` for the 25-deal synthetic ROI view.

---

## Key API Endpoints

- `GET /api/health` — Server status, active model/provider, and Hindsight readiness (without API keys or base URLs)
- `GET /api/shops` — Retail shop accounts with live credit utilization
- `GET /api/shops/:id` — Shop workspace, conversation, recalled memories, and `reflect` synthesis
- `GET /api/catalog` — Wholesale textile & apparel SKU catalog
- `POST /api/chat` — Executes `recall` + `reflect` -> LLM/tool turn -> `retain`
- `POST /api/retain` — Explicitly retain a new preference, credit rule, or exception resolution
- `POST /api/reflect` — Refresh and return a shop's Hindsight reflection
- `POST /api/demo/mode` — Switch a shop between `turn1` (cold start) and `turn10` (seeded Turns 2–9)
- `POST /api/demo/compare` — Generate side-by-side Turn 1 vs Turn 10 comparison

Chat, retain, and reflect requests require a JSON object with a valid `shopId`. Chat requires a non-empty `message`; retain requires non-empty `content` and accepts `preference`, `credit_policy`, `exception_resolution`, `delivery_constraint`, or `order_outcome` as `type`. Invalid requests return JSON with `error` and `code` fields. Provider timeouts and failures fall back to local memory or deterministic chat responses.
