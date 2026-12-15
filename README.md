# ClothLedger Memory Agent

**ClothLedger Memory Agent** is a B2B cloth & apparel wholesale order and exception assistant powered by **Hindsight** persistent agent memory (`retain` / `recall` / `reflect` per retail shop `bank_id`) and an OpenAI-compatible LLM tool-calling engine (tested for Groq `openai/gpt-oss-120b` and `qwen/qwen3-32b`).

## What Problem It Solves

Wholesale textile distributors handle hundreds of repeat orders from local retail shops every week—and almost every order hits subtle, shop-specific exceptions:
- **Stockouts & fabric substitutions** (e.g., *Kaveri Silk* rejects polyester Chanderi blends but pre-approves `MDL-408-IVR` 125 GSM Modal Silk).
- **Dye-lot & shrinkage bans** (e.g., *Noor Boutique* banned unwashed 40s Rayon Slub after a 6% shrinkage return and auto-routes to Pre-Shrunk 60s Cambric).
- **Credit ceilings & split releases** (e.g., *Metro Menswear* sits at 92.7% credit utilization and pre-approves split-release invoicing with an upfront advance rather than holding dispatch).
- **Receiving dock & pack rules** (e.g., Tuesday/Thursday 8:30–11:00 AM dock windows, 38/40/42/44 size pack ratios).

Without persistent memory, every repeat order becomes a slow multi-turn clarification loop. With **Hindsight**, each shop has an isolated memory `bank_id` (`clothledger-<shop-id>`) that improves from **Turn 1 (Cold Start)** to **Turn 10 (1-Turn Resolution)**.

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

### 4. Run Synthetic 25-Deal B2B Benchmark

Run the clearly synthetic 25-deal multi-shop benchmark (8 local retail shops, stockout substitutions, dye/shrinkage bans, credit split-releases vs holds, and memory checkpoints):

```bash
npm run benchmark
```

---

## Walkthrough: Turn 1 vs Turn 10 Demo

1. Select **Kaveri Silk & Ethnic Emporium** (Bengaluru) or **Metro Menswear & Tailors** (Pune).
2. Click **Turn 1 (Cold Start)** and run the canonical repeat order prompt (`Run Canonical Repeat Order`).
   - *Result:* With 0 memories, the agent flags the `CHD-401-IVR` stockout, lists candidate substitutes (including synthetic `CHD-402-IVR` which Kaveri actually hates), and pauses for buyer confirmation.
3. Click **Seed Turn 10** (retains realistic Turns 2–9 order outcomes, dye-lot credit notes, GSM preferences, and delivery windows into Hindsight).
4. Run the exact same repeat order prompt again.
   - *Result:* Before replying, ClothLedger runs Hindsight `recall` + `reflect`, automatically upgrades `CHD-401-IVR -> MDL-408-IVR` (125 GSM Modal Silk) and `BRC-512-EMR -> BRC-515-EMR` (dye-locked Emerald Jacquard), schedules the Tuesday/Thursday AM dock slot, and confirms the order in one turn.
5. Click **Compare Turn 1 vs Turn 10** in the top bar for an instant side-by-side view for judges.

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
