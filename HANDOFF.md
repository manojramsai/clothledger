# Morning Submission & Content Handoff — ClothLedger Memory Agent

Hey! Here is everything needed to verify, record, submit, and publish **ClothLedger Memory Agent** on branch `develop` (and coordinate in Band AI room `b482037e-01ea-4da9-b26d-5cc3322787c9` / `clothledger-mvp`).

---

## 1. Pre-Flight Verification Checklist (5 Minutes)

1. Confirm clean Git state & secret hygiene inside `/Users/manoj/soloperform`:
   ```bash
   git branch
   git status --short
   git ls-files .env data/   # Must print nothing
   ```
2. Run all unit/concurrency tests (`10/10`) and synthetic multi-dealer benchmarks (`25/25` and `60/60`):
   ```bash
   npm test
   npm run benchmark
   npm run benchmark:scale
   npm run demo:check
   ```
3. Ensure `.env` exists locally (gitignored) with `HINDSIGHT_API_URL`, `HINDSIGHT_API_KEY`, and `LLM_API_KEY` (never commit or screenshot `.env`).
4. Start the server:
   ```bash
   npm start
   ```
5. Open `http://localhost:3000` and verify the top-right status pills:
   - `Hindsight: Live API (200 OK)` (when `HINDSIGHT_API_URL` is configured and reachable) or `Hindsight: Local Memory Bank` (offline fallback)
   - `LLM: gemini-3.5-flash-lite (openai-compatible)` or `LLM: openai/gpt-oss-120b` (or `Deterministic Fallback` when offline)
6. Optional live check against the running `http://localhost:3000` instance before recording:
   ```bash
   node scripts/verify-demo-curve.mjs --url http://localhost:3000
   ```
7. Post build status, recording link, and submission URL into Band AI room **`b482037e-01ea-4da9-b26d-5cc3322787c9`** (`clothledger-mvp`).

---

## 2. Live Learning-Curve Demo Script (`http://localhost:3000`)

Follow this exact sequence to showcase **Turn 1 (Cold Start) → Mid-Run Retain → Turn 10 (Autonomous Resolution) → 25-Deal Benchmark**:

1. **0:00–0:20 — Workspace & Shop Isolation Setup:**
   - Show the 3-column desk on `http://localhost:3000`.
   - Point out the 3 local retail shop accounts on the left (credit bars + open stock/credit/quality exceptions) and the **Hindsight Memory** panel on the right showing an isolated `bank_id` per shop (`clothledger-kaveri-silk-house`, `clothledger-metro-menswear-co`, `clothledger-noor-apparel-hub`).
2. **0:20–0:45 — Turn 1 (Cold Start):**
   - Select **Kaveri Silk & Ethnic Emporium** -> click **Turn 1 (Cold Start)** -> click **Run Canonical Repeat Order** -> **Send Order Turn**.
   - Highlight: `Recalled: 0 memories`. Because `CHD-401-IVR` is out of stock, the agent flags the stockout, shows candidate substitutes (including synthetic `CHD-402-IVR`), and stops to ask for buyer confirmation.
3. **0:45–1:05 — Mid-Run (Retain Explicit Shop Rule):**
   - In the right-hand **Retain Explicit Shop Rule** box, submit a shop preference (e.g., `"Kaveri Silk rejects polyester CHD-402-IVR and approves MDL-408-IVR (125 GSM) as permanent Ivory Chanderi substitute."`).
   - Show the new memory card appear immediately and update **Reflect Synthesis**.
4. **1:05–1:35 — Turn 10 (Compounded Memory Resolution & Evidence Drawer):**
   - Click **Seed Turn 10** (retains Turns 2–9 into `clothledger-kaveri-silk-house` in one batched Hindsight call).
   - Click **Run Canonical Repeat Order** -> **Send Order Turn**.
   - Highlight: Before answering, ClothLedger runs `recall` + `reflect`, automatically upgrades `CHD-401-IVR -> MDL-408-IVR` (bypassing rejected polyester) and `BRC-512-EMR -> BRC-515-EMR` (avoiding dye-lot rub-off), locks the Tue/Thu 8:30–11:00 AM dock slot, confirms the order in 1 turn, shows the **Prior order recalled** pill, and expands **Hindsight evidence** to inspect the exact source `bank_id`, `reflect` text, recalled facts, and retained outcome.
5. **1:35–2:00 — Credit Exception Side-by-Side + Synthetic Benchmarks ($50/mo ROI):**
   - Switch to **Metro Menswear & Tailors** (93% credit utilization) and click **Compare Turn 1 vs Turn 10** to show Cold Start vs Split-Release (`Split-Release Approved`) side by side (clearly labeled as a synthetic fixture-history replay).
   - Cut to terminal running `npm run benchmark` (25 synthetic deals / 8 shops) or `npm run benchmark:scale` (60 synthetic deals / 12 shops, `C1 → C4` checkpoints) — explicitly noting these are **synthetic** test datasets: point out `C1 → C4` recall growth (`1.00 → 2.40 → 3.67 → 4.93`), `100%` `C2–C4` same-dealer repeat resolution, and rescued synthetic GMV vs a `$50/month` subscription.

> **Truthfulness Note for Video & Band AI:** ClothLedger runs a single active LLM model per turn (`gemini-3.5-flash-lite` or Groq `openai/gpt-oss-120b` / `qwen/qwen3-32b` fallback) paired with Hindsight (`retain`/`recall`/`reflect`). Multi-agent/multi-model team handoffs (Codex, Antigravity, content/submission roles) happen in Band AI room `b482037e-01ea-4da9-b26d-5cc3322787c9` (`clothledger-mvp`), not as unverified multi-agent runtime routing inside the app.

---

## 3. Hindsight Memory Narrative (For Judges & Submission Form)

- **Core thesis:** Generic chat logs or flat vector RAG treat every order thread equally and force buyers to repeat fabric, GSM, dye, and credit rules every week.
- **Per-shop `bank_id` isolation:** Each retail buyer gets a dedicated Hindsight memory bank configured via `PUT /v1/default/banks/{bank_id}` with wholesale `retain_mission` and `reflect_mission` instructions.
- **`recall` + `reflect` before responding:** On every incoming order, ClothLedger queries `POST /memories/recall` for relevant past facts and runs `POST /reflect` to synthesize active substitution, credit ceiling, and delivery rules *before* calling the LLM and ledger tools.
- **`retain` after every outcome:** Resolved orders, credit holds, and operator-entered rules are retained via `POST /memories` (with string-typed metadata, concurrency throttling, and transient retry) so Turn 10 runs autonomously where Turn 1 had to ask questions.

---

## 4. Team Content Guide Deliverables (Starter Outlines)

### Deliverable A: Demo Video Outline (2 Minutes)
- **0:00–0:15 (Hook):** *"Why do wholesale textile distributors spend hours on WhatsApp every week re-explaining the same stock substitutions and credit limits?"* Show messy repeat order problem -> introduce **ClothLedger Memory Agent**.
- **0:15–0:60 (Before/After Learning Curve):** Live screen capture of `http://localhost:3000`: Turn 1 cold start (asks questions, 0 recalled) -> Mid-run rule retained -> Turn 10 autonomous resolution (`MDL-408-IVR` + `BRC-515-EMR` + Tue/Thu dock slot in 1 turn).
- **1:00–1:30 (Credit Exception & Architecture):** Show **Compare Turn 1 vs Turn 10** on Metro Menswear (93% credit limit -> `Split-Release Approved`) + quick diagram of `recall` + `reflect` → LLM tools → `retain` per `bank_id`.
- **1:30–2:00 ($50/mo B2B ROI & Synthetic Benchmark Proof):** Show `npm run benchmark` terminal output (labeled synthetic 25-deal dataset across 8 shops: `25/25` resolved, `18` exceptions automated, `71.1x` rescued synthetic GMV vs `$50/mo`, `3.6` ops hours saved per 25-deal batch).
- **Recording checklist:** 1080p browser capture at ~110% zoom, hide `.env`/API keys completely, upload final cut + link to Band AI room `b482037e-01ea-4da9-b26d-5cc3322787c9` (`clothledger-mvp`).

### Deliverable B: Technical Article Outline (Blog / Dev.to / Substack)
1. **Title:** *From 10-Turn WhatsApp Chaos to 1-Turn Wholesale Orders: Building Per-Shop Agent Memory with Hindsight*
2. **The Real B2B Bottleneck:** Why textile wholesalers lose deals and margin to repeated stockout, GSM, dye-lot, shrinkage, and Net-30 credit exceptions.
3. **Why Stateless Prompts & Naive RAG Fail:** Negated constraints (*"do not split-release"*, *"rejects polyester `CHD-402-IVR`"*), per-shop policy isolation, and credit race conditions under concurrent load.
4. **Architecture Deep Dive:** Per-shop Hindsight `bank_id` (`retain`, `recall`, `reflect`), `KeyedMutex` + `ConcurrencyLimiter` + atomic JSON state persistence, and safe LLM tool-calling fallbacks.
5. **Measured Learning Curve & Synthetic 25-Deal ROI:** Before/after Turn 1 vs Turn 10 diff + clearly labeled synthetic 25-deal benchmark (`18/25` exceptions automated, `₹3,02,190` synthetic GMV rescued vs `$50/mo` pricing).

### Deliverable C: Social Media Posts (X/Twitter & LinkedIn)

#### X / Twitter Thread Draft
> Built **ClothLedger Memory Agent** for the Hindsight Hackathon 🧵📦
>
> B2B cloth wholesale isn't just "place order" — every retail shop has unwritten rules:
> - Reject polyester `CHD-402-IVR`, auto-sub 125 GSM Modal Silk
> - Avoid dye-lot rub-off (`BRC-512-EMR` → `BRC-515-EMR`)
> - Split-release at 90% credit limit (unless shop forbids it)
> - Tue/Thu AM dock slots only
>
> Using @VectorizeIO **Hindsight** (`retain` / `recall` / `reflect` per shop `bank_id`), ClothLedger learns from Turn 1 cold start → Turn 10 1-turn autonomous fulfillment.
>
> In our synthetic 25-deal multi-shop benchmark: 25/25 resolved, 18 exceptions automated, rescuing ₹3.02L synthetic GMV (~71x a $50/mo SaaS seat).

#### LinkedIn Post Draft
> Excited to share **ClothLedger Memory Agent**, our hackathon build showing how persistent agent memory unlocks practical ROI for B2B wholesale distributors.
>
> Local textile & apparel wholesalers juggle hundreds of repeat orders where stockouts, shrinkage bans, GSM tolerances, and Net-30 credit ceilings turn simple reorders into slow back-and-forth threads.
>
> By pairing **Hindsight** (`retain`, `recall`, `reflect` with an isolated `bank_id` per retail shop) with tool-calling LLMs (Google Gemini / Groq) and per-shop concurrency locks, ClothLedger resolves repeat exceptions in a single turn—improving visibly from Turn 1 to Turn 10.
>
> On our synthetic 25-deal benchmark across 8 retail accounts, ClothLedger resolved 18 stock/credit exceptions automatically—demonstrating how a `$50/month` memory-powered desk can pay for itself many times over in rescued orders and saved ops hours.

---

## 5. Devpost / Hackathon Submission Copy

- **Short Tagline:** B2B textile wholesale order & exception assistant powered by per-shop Hindsight memory (`retain` / `recall` / `reflect`).
- **What It Does:** Gives cloth wholesalers an isolated Hindsight memory bank (`bank_id`) per retail shop so repeat orders automatically recall past fabric/GSM rejections, dye-lot bans, credit split-release policies, and dock constraints before confirming orders via grounded inventory/credit tools.
- **Tech Stack:** Node.js 20+ (zero external runtime dependencies), Hindsight Cloud REST API (`PUT /banks/{id}`, `POST /memories`, `POST /memories/recall`, `POST /reflect`), OpenAI-compatible LLM engine (Google Gemini `gemini-3.5-flash-lite` / Groq `openai/gpt-oss-120b` & `qwen/qwen3-32b` + deterministic fallback), vanilla HTML/CSS/JS 3-column desk.
