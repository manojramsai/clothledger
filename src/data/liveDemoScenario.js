/**
 * SYNTHETIC, purpose-built scenario for the ClothLedger live walkthrough.
 * Uses the canonical shop and catalog fixtures; no real customer data.
 */
export const LIVE_DEMO_SCENARIO = {
  id: 'clothledger-b2b-live-v1',
  label: 'Synthetic B2B Cloth Merchant Live Demo',
  synthetic: true,
  shops: {
    stockout: 'kaveri-silk-house',
    credit: 'metro-menswear-co'
  },
  stockout: {
    resetMode: 'turn1',
    turn1Prompt:
      'We need 80m Pure Chanderi Ivory (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR) for a bridal capsule this week.',
    learnedRule:
      'Kaveri Silk rejects polyester CHD-402-IVR and approves MDL-408-IVR (125 GSM) as the Ivory Chanderi substitute. For emerald festive orders, use dye-locked BRC-515-EMR after the prior BRC-512-EMR dye-lot rub-off.',
    repeatPrompt:
      'Same bridal reorder as last month: 80m Ivory Chanderi (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR).'
  },
  credit: {
    resetMode: 'turn1',
    learnedRule:
      'When Metro Menswear exceeds 90% utilization of its ₹300,000 credit limit, Rohan approves split-release with a 50% UPI/NEFT advance on the over-limit portion, or dispatch of the high-margin shirt pack first while holding yardage until Friday settlement.',
    repeatPrompt:
      'Need 60m Belgian Flax Linen White (LIN-201-WHT) and 24 pcs Giza Oxford Blue Slim Fit shirts (GZA-110-OXB) before Saturday.'
  },
  expected: {
    coldStartRecallCount: 0,
    kaveriTurn10Skus: ['MDL-408-IVR', 'BRC-515-EMR'],
    metroTurn10StatusIncludes: 'Split-Release'
  }
};
