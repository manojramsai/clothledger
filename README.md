# ClothLedger Memory Agent

**ClothLedger Memory Agent** is a B2B cloth & apparel wholesale order and exception assistant powered by **Hindsight** persistent agent memory (`retain` / `recall` / `reflect` per retail shop `bank_id`) and an OpenAI-compatible LLM tool-calling engine (supporting Google Gemini `gemini-3.5-flash-lite` as well as Groq `openai/gpt-oss-120b` and `qwen/qwen3-32b`, with safe non-tool and deterministic fallbacks).

The live walkthrough uses synthetic merchant and catalog fixtures; chat turns run against the selected shop's own Hindsight bank. Benchmark results and the side-by-side fixture replay are synthetic demonstrations, not customer transaction data.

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

## $50/Month B2B Value Story & Synthetic Multi-Dealer Benchmarks

> **Synthetic Benchmark Disclosure:** Both [synthetic25Deals.js](file:///Users/manoj/soloperform/src/data/synthetic25Deals.js) (`SYNTHETIC_BENCHMARK_DATASET`, 25 deals / 8 dealers) and [synthetic60Deals.js](file:///Users/manoj/soloperform/src/data/synthetic60Deals.js) (`SYNTHETIC_SCALE_BENCHMARK_DATASET`, 60 deals / 12 dealers) are **explicitly synthetic** test data designed to benchmark multi-shop concurrency, memory checkpoints, and B2B unit economics—not live customer transactions.

Running `npm run benchmark` ([benchmark-25-deals.mjs](file:///Users/manoj/soloperform/scripts/benchmark-25-deals.mjs)) in simulated HTTP mode (5ms latency per call, 5-deal concurrent waves, 4-way API limiter) demonstrates:
- **Throughput & Reliability:** `25/25` synthetic deals resolved (`0` failures) in `138ms` (`181.2 deals/sec`, p50 `24ms`, p95 `34ms`).
- **Compounding Memory Checkpoints:** Average recalled memories per deal grow cleanly across the run (`C1: 1.00` → `C2: 2.00` → `C3: 3.22`).
- **Automated Exception Resolution:** `18` exceptions resolved without manual back-and-forth (`11` stockout/quality auto-substitutions, `5` credit split-releases, `2` strict credit holds, `7` standard orders).
- **ROI vs. $50/month (~₹4,250/mo):** Across `₹4,89,180` in total synthetic GMV, `₹3,02,190` in exception-rescued GMV (**`71.1x`** the `$50/mo` subscription) was unblocked automatically while saving ~`3.6` operator hours (at 12 mins/exception).

Running `npm run benchmark:scale` ([benchmark-60-deals.mjs](file:///Users/manoj/soloperform/scripts/benchmark-60-deals.mjs)) scales to **60 synthetic B2B deals across 12 distinct cloth dealers** (including 3 cold-start onboarding shops that escalate at `C1`, learn buyer preferences mid-run, and auto-resolve `100%` of repeat orders across `C2 → C3 → C4`):
- **Throughput & Checkpoints:** `60/60` HTTP `200` (`206.9 deals/sec`, p50 `21ms`, p95 `33ms`); average recalled memories climb `C1: 1.00` → `C2: 2.40` → `C3: 3.67` → `C4: 4.93` while cold-start escalations drop from `3` (`C1`) to `0` (`C2–C4`).
- **Scale Synthetic ROI vs. $50/month (~₹4,250/mo):** `48` exceptions resolved automatically (`27` substitutions, `13` split-releases, `8` credit holds) across `₹11,39,210` total synthetic GMV, rescuing `₹8,27,000` in synthetic GMV (**`194.6x`** vs `$50/mo`) and saving ~`9.6` ops hours.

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

### 4. Run Synthetic B2B Benchmarks & Demo Curve Check

Run the clearly synthetic 25-deal (`8` shops) or 60-deal multi-dealer (`12` shops, `C1 → C4` checkpoints + same-dealer repeat recognition) benchmarks:

```bash
npm run benchmark
npm run benchmark:scale
```

Run the automated Turn 1 → Mid-Run → Turn 10 learning-curve verification (in-process, or pass `--url http://localhost:3000` against a running server):

```bash
npm run demo:check
```

Reset the app to the labeled synthetic live-demo baseline (fixture shops, catalog stock, conversations, and Kaveri/Metro Hindsight banks):

```bash
npm run demo:reset
```

This calls `POST /api/demo/live-reset` on `http://localhost:3000`. Pass a different base URL after `--` to target another local instance. Run it before each fresh walkthrough. In live Hindsight mode, the command checks remote bank clearing and fails visibly if that step fails.

---

## Walkthrough: Turn 1 vs Turn 10 Demo (`http://localhost:3000`)

1. **Pre-Flight:** Start `npm start`, run `npm run demo:reset`, open `http://localhost:3000`, and check the header pills (`Hindsight: Live API (200 OK)` or `Local Memory Bank`, plus `LLM: ...`).
2. **Turn 1 (Cold Start):** Select **Kaveri Silk & Ethnic Emporium**, click **Turn 1 (Cold Start)**, then send: *“We need 80m Pure Chanderi Ivory (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR) for a bridal capsule this week.”*
   - *Result:* `0` memories recalled. The agent flags the `CHD-401-IVR` stockout, lists candidate substitutes (including synthetic `CHD-402-IVR`), and pauses for buyer confirmation.
3. **Mid-Run (Retain Explicit Rule):** In the **Hindsight Memory** panel, choose **Fabric / Substitution Preference** and retain: *“Kaveri Silk rejects polyester CHD-402-IVR and approves MDL-408-IVR (125 GSM) as the Ivory Chanderi substitute. For emerald festive orders, use dye-locked BRC-515-EMR after the prior BRC-512-EMR dye-lot rub-off.”* Expect **Retain** followed by a refreshed **Reflect Synthesis**.
4. **Prove the New Memory Is Used:** Send: *“Same bridal reorder as last month: 80m Ivory Chanderi (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR).”* Expect **Recall + Reflect** before the response, an order confirmed with `MDL-408-IVR` and `BRC-515-EMR`, then **Retain** of the outcome. This immediate repeat is the clearest proof that the rule you just entered changed the decision.
5. **Turn 10 (Seeded History):** Click **Seed Turn 10**, then send the same repeat-order prompt again. This button resets Kaveri's ledger and replaces its bank with the fixture's synthetic Turns 2–9 history; it does not keep the manually retained Mid-Run item. Expect multiple recalled memories, the same two substitute SKUs, and a confirmed order with a newly retained outcome.
6. **Credit Split-Release:** Select **Metro Menswear & Tailors**, click **Seed Turn 10**, then send: *“Need 60m Belgian Flax Linen White (LIN-201-WHT) and 24 pcs Giza Oxford Blue Slim Fit shirts (GZA-110-OXB) before Saturday.”* Expect recall/reflect to surface the 172 GSM `LNC-209-WHT` linen substitution and split-release policy; order status should include **Split-Release** (baseline example: ₹27,500 advance).
7. **Side-by-Side Comparison & Scale Proof:** With Metro selected, click **Compare Turn 1 vs Turn 10**. Run `npm run benchmark` separately as synthetic throughput/ROI evidence, not proof of customer demand.

Each live assistant turn now has an expandable **Hindsight evidence** section showing its source shop bank, `reflect` text, individually recalled memories, and any newly retained outcome; repeat orders that recall an `order_outcome` are tagged **Prior order recalled**. The side-by-side comparison is labeled as a deterministic replay of synthetic fixture history, while the conversation turns use the active shop's Hindsight bank.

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
- `POST /api/demo/live-reset` — Restore the named synthetic live-demo fixture baseline
- `POST /api/demo/compare` — Generate side-by-side Turn 1 vs Turn 10 comparison

Chat, retain, and reflect requests require a JSON object with a valid `shopId`. Chat requires a non-empty `message`; retain requires non-empty `content` and accepts `preference`, `credit_policy`, `exception_resolution`, `delivery_constraint`, or `order_outcome` as `type`. Invalid requests return JSON with `error` and `code` fields. Provider timeouts and failures fall back to local memory or deterministic chat responses.
