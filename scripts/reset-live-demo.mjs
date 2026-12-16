import { LIVE_DEMO_SCENARIO } from '../src/data/liveDemoScenario.js';

const baseUrl = (process.argv[2] || 'http://localhost:3000').replace(/\/+$/, '');
const response = await fetch(`${baseUrl}/api/demo/live-reset`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ scenarioId: LIVE_DEMO_SCENARIO.id })
});
const result = await response.json();

if (!response.ok) {
  throw new Error(`Live demo reset failed (${response.status}): ${result.error || 'unknown error'}`);
}

console.log(JSON.stringify({
  scenario: result.scenario.label,
  synthetic: result.scenario.synthetic,
  resetShops: result.resetShops,
  catalogRestored: result.catalogRestored,
  hindsightBanksCleared: result.hindsightBanksCleared
}, null, 2));
