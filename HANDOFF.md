# Morning Submission & Content Handoff — ClothLedger Memory Agent

Hey! Here is everything you need to test, record, submit, and post about **ClothLedger Memory Agent** this morning.

---

## 1. Quick Pre-Flight Checklist (5 Minutes)

1. Pull/open `/Users/manoj/soloperform`.
2. Verify tests pass:
   ```bash
   npm test
   ```
3. Add your `.env` keys before recording if using live cloud endpoints:
   ```bash
   cp .env.example .env
   # Fill in HINDSIGHT_API_URL, HINDSIGHT_API_KEY, and LLM_API_KEY (Groq)
   ```
4. Start the server:
   ```bash
   npm start
   ```
   For auto-restarting local development, use `npm run dev`.
5. Open `http://localhost:3000` and confirm the top-right pills show:
   - `Hindsight: Live API` (if `HINDSIGHT_API_URL` is set) or `Hindsight: Local Memory Bank` (safe offline fallback)
   - `LLM: openai/gpt-oss-120b` (if `LLM_API_KEY` is set)

   `GET /api/health` reports server status, provider/model, and whether Hindsight is configured and currently live. It does not include API keys or provider base URLs. `POST /api/reflect` refreshes one shop's reflection; chat/retain/reflect validate required fields and return `{ "error": "...", "code": "..." }` for invalid requests. Remote Hindsight and Gemini/LLM calls have bounded timeouts and use local/deterministic fallbacks where available.

---

## 2. 60-Second Pitch & Problem Framing

- **One-liner:** *ClothLedger Memory Agent gives B2B textile distributors a Hindsight-powered memory per retail shop—turning messy repeat orders, stockouts, and credit ceiling exceptions from 10-message back-and-forth into 1-turn autonomous resolutions.*
- **Why Hindsight matters here:** Generic RAG retrieves raw chat logs. ClothLedger uses Hindsight's per-shop `bank_id` (`clothledger-kaveri-silk-house`, `clothledger-metro-menswear-co`, `clothledger-noor-apparel-hub`) to:
  1. **`recall`** past fabric rejections, GSM minimums, and dye-lot credit notes.
  2. **`reflect`** on active shop constraints *before* the agent answers.
  3. **`retain`** every new order outcome and exception resolution automatically.

---

## 3. 2-Minute Demo Video Script (Exact Clicks)

1. **0:00–0:20 (Setup):** Show the 3-column UI. Point out the 3 realistic Indian retail shops on the left (credit bars + open exceptions) and the live **Hindsight Memory** panel on the right.
2. **0:20–0:50 (Turn 1 — Cold Start):**
   - Select **Kaveri Silk & Ethnic Emporium**.
   - Click **Turn 1 (Cold Start)** -> click **Run Canonical Repeat Order** -> **Send Order Turn**.
   - Point out: *0 memories recalled*. The agent detects `CHD-401-IVR` is out of stock, presents both Modal Silk and synthetic poly-Chanderi (`CHD-402-IVR`), and has to pause and ask clarifying questions.
3. **0:50–1:30 (Turn 10 — Memory Active):**
   - Click **Seed Turn 10** (shows 6 realistic Turns 2–9 facts loaded into Hindsight `bank_id: clothledger-kaveri-silk-house` + live **Reflect Synthesis** box).
   - Click **Run Canonical Repeat Order** -> **Send Order Turn**.
   - Point out: Agent immediately substitutes `CHD-401-IVR -> MDL-408-IVR` (bypassing rejected synthetic Chanderi), upgrades `BRC-512-EMR -> BRC-515-EMR` (avoiding prior dye-lot rub-off), locks the Tue/Thu 8:30–11:00 AM dock slot, confirms the order, and retains the outcome!
4. **1:30–2:00 (Bonus Credit Exception + Side-by-Side):**
   - Switch to **Metro Menswear & Tailors** (93% credit utilization) and click **Compare Turn 1 vs Turn 10** to show both cold-start vs split-release resolution side by side.

---

## 4. Submission Copy (Devpost / Hackathon Form)

### Short Tagline
B2B textile wholesale order & exception assistant powered by per-shop Hindsight memory (`retain` / `recall` / `reflect`).

### What It Does
ClothLedger Memory Agent helps wholesale textile distributors manage repeat orders, fabric substitutions, dye/shrinkage bans, and credit ceiling exceptions across local retail shops. Every shop gets an isolated Hindsight memory bank (`bank_id`). Before generating a reply, the agent recalls and reflects on past shop outcomes, executes grounded inventory/credit checks via an OpenAI-compatible tool-calling engine (Groq `openai/gpt-oss-120b` / `qwen/qwen3-32b` or Google Gemini `gemini-3.5-flash-lite`, with automatic non-tool & deterministic fallbacks), and retains the new resolution back into Hindsight.

### $50/Month B2B Value Story (Synthetic 25-Deal Benchmark)
Run `npm run benchmark` before judging or recording to print live metrics from [benchmark-25-deals.mjs](file:///Users/manoj/soloperform/scripts/benchmark-25-deals.mjs) across 8 synthetic retail shops and 25 B2B cloth deals:
- **Zero-touch exception handling:** Automatically resolves out-of-stock substitutions (`CHD-401-IVR -> MDL-408-IVR`), dye/shrinkage bans (`RYN-601-TER -> CMB-608-TER`, `BRC-512-EMR -> BRC-515-EMR`), and split-release advances vs Net-15 credit holds.
- **Clear ROI vs $50/month (~₹4,250/mo):** Rescues high-value wholesale GMV that would otherwise stall or bounce on credit/stock exceptions while saving hours of WhatsApp/phone back-and-forth per week.

### How We Built It
- **Memory Layer:** Hindsight REST API (`POST /memories`, `POST /memories/recall`, `POST /reflect`) with isolated per-shop `bank_id`s and a transparent local fallback store for zero-downtime demos.
- **LLM & Tooling:** OpenAI-compatible `/chat/completions` supporting `openai/gpt-oss-120b` and `qwen/qwen3-32b`, with guarded tool execution (`check_inventory_and_substitutes`, `check_shop_credit_status`, `create_or_update_order`, `record_exception_resolution`) and safe fallback if tool calling fails.
- **Backend & UI:** Zero-dependency Node.js 25 HTTP server + responsive 3-column HTML/CSS/JS operations desk with a live Hindsight inspector and Turn 1 vs Turn 10 comparison modal.

---

## 5. Social Post Drafts

### X / Twitter Thread Draft
> Built **ClothLedger Memory Agent** for the Hindsight Hackathon 🧵📦
>
> B2B cloth wholesale isn't just "place order" — every retail shop has unwritten rules:
> - Never sub polyester Chanderi
> - Only >165 GSM linen blends
> - Auto split-invoice when credit hits 90%
> - Tue/Thu AM dock slots only
>
> Watch Turn 1 (cold start) vs Turn 10 (Hindsight `recall` + `reflect` per-shop `bank_id`) resolve stockouts & credit holds in a single turn.
>
> Powered by @VectorizeIO Hindsight + Groq (`openai/gpt-oss-120b`).

### LinkedIn Post Draft
> Excited to share **ClothLedger Memory Agent**, our hackathon project exploring how persistent agent memory transforms messy B2B wholesale operations.
>
> In textile & apparel distribution, repeat orders constantly trigger edge-case exceptions: mill stockouts, GSM tolerances, dye-lot complaints, and Net-30 credit ceilings. Most chatbots forget these rules the moment a thread ends.
>
> Using **Hindsight** (`retain`, `recall`, `reflect` with an isolated `bank_id` per retail shop), ClothLedger remembers every shop's approved substitutes, credit split-release preferences, and delivery constraints—improving measurably from Turn 1 to Turn 10 without manual prompt engineering.
