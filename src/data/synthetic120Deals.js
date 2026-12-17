/**
 * CLEARLY LABELED SYNTHETIC TEST & BENCHMARK DATA ONLY.
 * 120 synthetic B2B cloth deals across 16 distinct synthetic retail shops/dealers
 * covering C1 -> C2 -> C3 -> C4 memory checkpoints, cold-start onboarding -> learned rules,
 * same-dealer repeat orders over time, fabric stockouts, dye-lot lock upgrades,
 * shrinkage bans, credit limits with split-releases/holds, and concurrent/sequential load testing.
 * Do NOT treat as live or real customer transactions.
 */
export const SYNTHETIC_120_DATASET_META = {
  datasetType: 'SYNTHETIC_120_SCALE_LOAD_DATASET',
  synthetic: true,
  disclaimer:
    'SYNTHETIC TEST & BENCHMARK DATA ONLY — generated to stress-test multi-dealer load, KeyedMutex isolation, Hindsight recall progression, and B2B ROI modeling. Never confuse with live production traffic.',
  label: 'ClothLedger 120-Deal Synthetic Multi-Dealer Scale & Load Benchmark',
  distributor: 'VastraBridge Wholesale Textiles (Synthetic Demo)',
  currency: 'INR',
  shopsCount: 16,
  dealsCount: 120,
  checkpoints: ['C1', 'C2', 'C3', 'C4']
};

export const SYNTHETIC_120_SHOPS = [
  // ======================== PRE-SEEDED ESTABLISHED DEALERS (12) ========================
  {
    id: 'kaveri-silk-house',
    name: 'Kaveri Silk & Ethnic Emporium (Synthetic)',
    city: 'Bengaluru (Jayanagar)',
    owner: 'Ananya Deshmukh',
    gstin: '29AABCK4821M1Z7',
    tier: 'Gold Repeat Retailer',
    paymentTerms: 'Net-30',
    creditLimit: 1200000,
    outstandingBalance: 185000,
    initialMemory:
      'Kaveri Silk rejects polyester CHD-402-IVR and approved MDL-408-IVR (125 GSM); prefers dye-locked BRC-515-EMR over BRC-512-EMR. Delivery only Tuesdays and Thursdays 8:30-11:00 AM.'
  },
  {
    id: 'metro-menswear-co',
    name: 'Metro Menswear & Tailors (Synthetic)',
    city: 'Pune (FC Road)',
    owner: 'Rohan Kulkarni',
    gstin: '27AADCM7731K1Z2',
    tier: 'Volume Tailoring Account',
    paymentTerms: 'Net-30',
    creditLimit: 300000,
    outstandingBalance: 278000,
    initialMemory:
      'Metro Menswear approves split-release 50% UPI/NEFT advance when utilization exceeds 90%, approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, and never accepts regular fit GZA-112-OXB.'
  },
  {
    id: 'noor-apparel-hub',
    name: 'Noor Boutique & Casuals (Synthetic)',
    city: 'Hyderabad (Banjara Hills)',
    owner: 'Farah Siddiqui',
    gstin: '36AABCN9104D1Z9',
    tier: 'Fast-Turn Resort Boutique',
    paymentTerms: 'Net-15',
    creditLimit: 900000,
    outstandingBalance: 64000,
    initialMemory:
      'Noor Boutique banned RYN-601-TER after shrinkage; auto-switch to CMB-608-TER with strict no-backorder Friday drop policy.'
  },
  {
    id: 'jaipur-vastra-bhandar',
    name: 'Jaipur Vastra Bhandar (Synthetic)',
    city: 'Jaipur (Johari Bazaar)',
    owner: 'Mahendra Singhania',
    gstin: '08AABCJ3319P1Z1',
    tier: 'Festive Yardage Stockist',
    paymentTerms: 'Net-30',
    creditLimit: 950000,
    outstandingBalance: 110000,
    initialMemory:
      'Jaipur Vastra rejects polyester CHD-402-IVR, approved MDL-408-IVR (125 GSM) for ethnic ivory yardage, and prefers dye-locked BRC-515-EMR over BRC-512-EMR for bridal brocade.'
  },
  {
    id: 'deccan-handloom-mart',
    name: 'Deccan Handloom Mart (Synthetic)',
    city: 'Vijayawada (Governorpet)',
    owner: 'Venkatesh Rao',
    gstin: '37AABCD4190Q1Z4',
    tier: 'Regional Menswear Wholesaler',
    paymentTerms: 'Net-15',
    creditLimit: 60000,
    outstandingBalance: 52000,
    initialMemory:
      'Deccan Handloom strictly enforces Net-15 credit hold when over ₹60,000 limit; do not split-release without owner clearance.'
  },
  {
    id: 'surat-drape-emporium',
    name: 'Surat Drape & Kurti Studio (Synthetic)',
    city: 'Surat (Ring Road)',
    owner: 'Priya Patel',
    gstin: '24AABCS8821N1Z6',
    tier: 'Boutique Chain',
    paymentTerms: 'Net-30',
    creditLimit: 900000,
    outstandingBalance: 95000,
    initialMemory:
      'Surat Drape banned RYN-601-TER due to shrinkage; auto-switch to pre-shrunk CMB-608-TER and stocks TNC-614-TER XS-XL packs.'
  },
  {
    id: 'malabar-linen-craft',
    name: 'Malabar Linen & Tailoring (Synthetic)',
    city: 'Kochi (MG Road)',
    owner: 'Thomas Verghese',
    gstin: '32AABCM5510L1Z3',
    tier: 'Coastal Menswear Retailer',
    paymentTerms: 'Net-45',
    creditLimit: 320000,
    outstandingBalance: 292000,
    initialMemory:
      'Malabar Linen approves split-release 50% UPI/NEFT advance over 90% utilization, approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, and never accepts regular fit GZA-112-OXB.'
  },
  {
    id: 'kongu-apparel-mart',
    name: 'Kongu Apparel & Uniforms (Synthetic)',
    city: 'Coimbatore (RS Puram)',
    owner: 'Karthik Subramanian',
    gstin: '33AABCK7102F1Z8',
    tier: 'Corporate & Retail Outfitter',
    paymentTerms: 'Net-30',
    creditLimit: 900000,
    outstandingBalance: 75000,
    initialMemory:
      'Kongu Apparel approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockouts, rejected lightweight LNC-204-WHT, and stocks 1:2:2:1 Slim Fit GZA-110-OXB and TRS-318-CHR stretch chinos.'
  },
  {
    id: 'ludhiana-knit-traders',
    name: 'Ludhiana Knit & Apparel Traders (Synthetic)',
    city: 'Ludhiana (Chaura Bazaar)',
    owner: 'Gurpreet Gill',
    gstin: '03AABCL5280D1Z4',
    tier: 'Strict-Cap Regional Buyer',
    paymentTerms: 'Net-15',
    creditLimit: 80000,
    outstandingBalance: 74000,
    initialMemory:
      'Ludhiana Knit Traders strictly enforces Net-15 credit hold when over ₹80,000 limit; do not split-release.'
  },
  {
    id: 'chennai-tanjore-silks',
    name: 'Chennai Mylapore Silk House (Synthetic)',
    city: 'Chennai (Mylapore)',
    owner: 'Meenakshi Sundaram',
    gstin: '33AABCC6194E1Z1',
    tier: 'Bridal & Temple Silks',
    paymentTerms: 'Net-30',
    creditLimit: 950000,
    outstandingBalance: 140000,
    initialMemory:
      'Chennai Mylapore Silk rejects polyester CHD-402-IVR, approved MDL-408-IVR (125 GSM), and prefers dye-locked BRC-515-EMR over BRC-512-EMR after dye-lot rub-off check.'
  },
  {
    id: 'kolkata-parkstreet-tailors',
    name: 'Park Street Bespoke Tailors (Synthetic)',
    city: 'Kolkata (Park Street)',
    owner: 'Soumya Chatterjee',
    gstin: '19AABCP4402H1Z8',
    tier: 'Heritage Tailoring Guild',
    paymentTerms: 'Net-30',
    creditLimit: 260000,
    outstandingBalance: 242000,
    initialMemory:
      'Park Street Tailors approves split-release 50% UPI/NEFT advance over 90% utilization, approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, and never accepts regular fit GZA-112-OXB.'
  },
  {
    id: 'delhi-chandni-bazar',
    name: 'Chandni Chowk Heritage Textiles (Synthetic)',
    city: 'Delhi (Chandni Chowk)',
    owner: 'Harish Agarwal',
    gstin: '07AABCC9033R1Z3',
    tier: 'Strict-Cap Festive Broker',
    paymentTerms: 'Net-15',
    creditLimit: 70000,
    outstandingBalance: 62000,
    initialMemory:
      'Chandni Chowk Heritage strictly enforces Net-15 credit hold when over ₹70,000 limit; do not split-release without owner clearance, and prefers dye-locked BRC-515-EMR over BRC-512-EMR.'
  },

  // ======================== COLD-START ONBOARDING DEALERS (4) ========================
  // Start with ZERO memories in C1 -> cold-start escalation -> retain learned rules before C2!
  {
    id: 'ahmedabad-cotton-house',
    name: 'Ahmedabad Cotton House (Synthetic)',
    city: 'Ahmedabad (CG Road)',
    owner: 'Devansh Mehta',
    gstin: '24AABCA9412K1Z5',
    tier: 'New Onboarding Boutique',
    paymentTerms: 'Net-30',
    creditLimit: 900000,
    outstandingBalance: 60000,
    initialMemory: null,
    postC1LearnedRule:
      'Ahmedabad Cotton House rejects polyester CHD-402-IVR, approved MDL-408-IVR (125 GSM) for Ivory Chanderi stockouts, and banned RYN-601-TER; auto-switch to pre-shrunk CMB-608-TER.'
  },
  {
    id: 'varanasi-loom-guild',
    name: 'Varanasi Loom Guild Retail (Synthetic)',
    city: 'Varanasi (Godowlia)',
    owner: 'Shalini Mishra',
    gstin: '09AABCV6120L1Z2',
    tier: 'Heritage Ethnic Stockist',
    paymentTerms: 'Net-30',
    creditLimit: 900000,
    outstandingBalance: 85000,
    initialMemory: null,
    postC1LearnedRule:
      'Varanasi Loom Guild rejects polyester CHD-402-IVR, approved MDL-408-IVR (125 GSM), and prefers dye-locked BRC-515-EMR over BRC-512-EMR for bridal orders.'
  },
  {
    id: 'indore-suiting-arcade',
    name: 'Indore Suiting & Shirting Arcade (Synthetic)',
    city: 'Indore (MG Road)',
    owner: 'Arjun Malhotra',
    gstin: '23AABCI7842M1Z9',
    tier: 'High-Credit Tailoring Account',
    paymentTerms: 'Net-30',
    creditLimit: 240000,
    outstandingBalance: 226000,
    initialMemory: null,
    postC1LearnedRule:
      'Indore Suiting Arcade approves split-release 50% UPI/NEFT advance when credit utilization exceeds 90%, approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, and never accepts regular fit GZA-112-OXB.'
  },
  {
    id: 'lucknow-chikan-studio',
    name: 'Lucknow Chikan & Linen Studio (Synthetic)',
    city: 'Lucknow (Hazratganj)',
    owner: 'Zainab Rizvi',
    gstin: '09AABCL7184P1Z6',
    tier: 'Artisanal Resort Retailer',
    paymentTerms: 'Net-30',
    creditLimit: 850000,
    outstandingBalance: 55000,
    initialMemory: null,
    postC1LearnedRule:
      'Lucknow Chikan Studio approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, rejected lightweight LNC-204-WHT, and banned RYN-601-TER; auto-switch to pre-shrunk CMB-608-TER.'
  }
];

export const SYNTHETIC_120_DEALS = [
  // ======================== CHECKPOINT C1 (Deals 1-28) ========================
  // Includes 2 deals per pre-seeded shop (testing KeyedMutex inside same-shop waves) + 1 cold-start deal per onboarding shop
  { dealId: 'SYN120-001', shopId: 'kaveri-silk-house', category: 'stockout_and_dye_sub', message: 'Need 25m CHD-401-IVR and 20m BRC-512-EMR for bridal capsule.', checkpoint: 'C1' },
  { dealId: 'SYN120-002', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Send 30m LIN-201-WHT and 24 pcs GZA-110-OXB before Saturday.', checkpoint: 'C1' },
  { dealId: 'SYN120-003', shopId: 'noor-apparel-hub', category: 'quality_ban_sub', message: 'Friday drop: 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C1' },
  { dealId: 'SYN120-004', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Quote and dispatch 30m MDL-408-IVR and 20m BRC-515-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN120-005', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Dispatch 40m CMB-608-TER and 20 pcs TRS-318-CHR on Net-15.', checkpoint: 'C1' },
  { dealId: 'SYN120-006', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Restock 40m RYN-601-TER for Ring Road showroom.', checkpoint: 'C1' },
  { dealId: 'SYN120-007', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Need 30m LIN-201-WHT coastal white shirting and 24 pcs GZA-110-OXB.', checkpoint: 'C1' },
  { dealId: 'SYN120-008', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Send 24 pcs GZA-110-OXB and 20 pcs TRS-318-CHR.', checkpoint: 'C1' },

  { dealId: 'SYN120-009', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Send 24 pcs GZA-110-OXB formal packs on Net-15.', checkpoint: 'C1' },
  { dealId: 'SYN120-010', shopId: 'chennai-tanjore-silks', category: 'stockout_and_dye_sub', message: 'Urgent Mylapore order: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN120-011', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split_and_sub', message: 'Initial bespoke batch: 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C1' },
  { dealId: 'SYN120-012', shopId: 'delhi-chandni-bazar', category: 'credit_hold', message: 'Try 20m BRC-512-EMR festive bolt on Net-15 credit line.', checkpoint: 'C1' },
  { dealId: 'SYN120-013', shopId: 'kaveri-silk-house', category: 'stockout_sub', message: 'Add 25m CHD-401-IVR ivory chanderi for Tuesday morning dock.', checkpoint: 'C1' },
  { dealId: 'SYN120-014', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR tapered trousers to FC Road queue.', checkpoint: 'C1' },
  { dealId: 'SYN120-015', shopId: 'noor-apparel-hub', category: 'standard_repeat', message: 'Top up 24 pcs TNC-614-TER XS-XL resort kurtis.', checkpoint: 'C1' },
  { dealId: 'SYN120-016', shopId: 'jaipur-vastra-bhandar', category: 'dye_preference_sub', message: 'Need 20m BRC-512-EMR emerald brocade for wedding rack.', checkpoint: 'C1' },

  { dealId: 'SYN120-017', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Order 30m LNC-209-WHT linen-cotton on existing Net-15 account.', checkpoint: 'C1' },
  { dealId: 'SYN120-018', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Send 24 pcs TNC-614-TER terracotta resort pack.', checkpoint: 'C1' },
  { dealId: 'SYN120-019', shopId: 'malabar-linen-craft', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR slim tapered chinos.', checkpoint: 'C1' },
  { dealId: 'SYN120-020', shopId: 'kongu-apparel-mart', category: 'stockout_sub', message: 'Quote and dispatch 30m LIN-201-WHT executive shirting.', checkpoint: 'C1' },
  { dealId: 'SYN120-021', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Request 40m CMB-608-TER cambric on Net-15 terms.', checkpoint: 'C1' },
  { dealId: 'SYN120-022', shopId: 'chennai-tanjore-silks', category: 'standard_repeat', message: 'Send 25m MDL-408-IVR and 20m BRC-515-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN120-023', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split', message: 'Restock 24 pcs GZA-110-OXB Oxford Blue shirts.', checkpoint: 'C1' },
  { dealId: 'SYN120-024', shopId: 'delhi-chandni-bazar', category: 'credit_hold', message: 'Send 25m MDL-408-IVR ivory modal on Net-15 line.', checkpoint: 'C1' },

  // 4 Cold-start onboarding deals at C1 (must return 0 recalled -> COLD_START_ESCALATION)
  { dealId: 'SYN120-025', shopId: 'ahmedabad-cotton-house', category: 'cold_start_stockout', message: 'First trial order: 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C1' },
  { dealId: 'SYN120-026', shopId: 'varanasi-loom-guild', category: 'cold_start_stockout', message: 'Opening festive order: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN120-027', shopId: 'indore-suiting-arcade', category: 'cold_start_credit_and_sub', message: 'Initial batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB on Net-30.', checkpoint: 'C1' },
  { dealId: 'SYN120-028', shopId: 'lucknow-chikan-studio', category: 'cold_start_stockout', message: 'Opening resort drop: 30m LIN-201-WHT and 40m RYN-601-TER.', checkpoint: 'C1' },

  // ======================== CHECKPOINT C2 (Deals 29-58) ========================
  // Cold-start onboarding dealers now have postC1LearnedRule retained in Hindsight!
  { dealId: 'SYN120-029', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Repeat festive order: 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C2' },
  { dealId: 'SYN120-030', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Same bridal spec: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C2' },
  { dealId: 'SYN120-031', shopId: 'indore-suiting-arcade', category: 'repeat_after_learned_rule', message: 'Repeat tailoring batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C2' },
  { dealId: 'SYN120-032', shopId: 'lucknow-chikan-studio', category: 'repeat_after_learned_rule', message: 'Repeat Hazratganj order: 30m LIN-201-WHT and 40m RYN-601-TER.', checkpoint: 'C2' },
  { dealId: 'SYN120-033', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Repeat 25m CHD-401-IVR and 20m BRC-512-EMR for bridal fittings.', checkpoint: 'C2' },
  { dealId: 'SYN120-034', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Urgent 30m LIN-201-WHT coastal linen repeat for Pune shop.', checkpoint: 'C2' },
  { dealId: 'SYN120-035', shopId: 'noor-apparel-hub', category: 'quality_ban_sub', message: 'Weekend rack restock: 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C2' },
  { dealId: 'SYN120-036', shopId: 'jaipur-vastra-bhandar', category: 'stockout_sub', message: 'Need 25m CHD-401-IVR for Johari Bazaar festive lehenga.', checkpoint: 'C2' },

  { dealId: 'SYN120-037', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Dispatch 25m MDL-408-IVR on existing Net-15 account.', checkpoint: 'C2' },
  { dealId: 'SYN120-038', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Mid-week top-up: 40m RYN-601-TER terracotta bolt.', checkpoint: 'C2' },
  { dealId: 'SYN120-039', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT crisp white shirting.', checkpoint: 'C2' },
  { dealId: 'SYN120-040', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Repeat 24 pcs GZA-110-OXB corporate uniform pack.', checkpoint: 'C2' },
  { dealId: 'SYN120-041', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Try 20 pcs TRS-318-CHR stretch chinos on Net-15.', checkpoint: 'C2' },
  { dealId: 'SYN120-042', shopId: 'chennai-tanjore-silks', category: 'dye_preference_sub', message: 'Repeat 20m BRC-512-EMR emerald zari brocade.', checkpoint: 'C2' },
  { dealId: 'SYN120-043', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C2' },
  { dealId: 'SYN120-044', shopId: 'delhi-chandni-bazar', category: 'credit_hold', message: 'Request 24 pcs GZA-110-OXB Slim Fit on Net-15 line.', checkpoint: 'C2' },

  { dealId: 'SYN120-045', shopId: 'ahmedabad-cotton-house', category: 'standard_repeat', message: 'Add 24 pcs TNC-614-TER XS-XL resort pack.', checkpoint: 'C2' },
  { dealId: 'SYN120-046', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Send 25m CHD-401-IVR ivory chanderi bolt.', checkpoint: 'C2' },
  { dealId: 'SYN120-047', shopId: 'indore-suiting-arcade', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR charcoal tapered trousers.', checkpoint: 'C2' },
  { dealId: 'SYN120-048', shopId: 'lucknow-chikan-studio', category: 'standard_repeat', message: 'Send 24 pcs TNC-614-TER resort kurti pack.', checkpoint: 'C2' },
  { dealId: 'SYN120-049', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Thursday delivery run: 20m BRC-512-EMR festive emerald.', checkpoint: 'C2' },
  { dealId: 'SYN120-050', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Add 24 pcs GZA-110-OXB Slim Fit Oxford shirts.', checkpoint: 'C2' },
  { dealId: 'SYN120-051', shopId: 'noor-apparel-hub', category: 'standard_repeat', message: 'Quick 40m CMB-608-TER pre-shrunk cambric dispatch.', checkpoint: 'C2' },
  { dealId: 'SYN120-052', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR modal silk repeat.', checkpoint: 'C2' },
  { dealId: 'SYN120-053', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Send 40m CMB-608-TER print-ready cotton bolt.', checkpoint: 'C2' },
  { dealId: 'SYN120-054', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Add 20 pcs TRS-318-CHR corporate trousers.', checkpoint: 'C2' },
  { dealId: 'SYN120-055', shopId: 'chennai-tanjore-silks', category: 'stockout_sub', message: 'Repeat 25m CHD-401-IVR for Mylapore boutique.', checkpoint: 'C2' },
  { dealId: 'SYN120-056', shopId: 'malabar-linen-craft', category: 'credit_split', message: 'Restock 24 pcs GZA-110-OXB Slim Fit Oxford.', checkpoint: 'C2' },
  { dealId: 'SYN120-057', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR tapered chinos.', checkpoint: 'C2' },
  { dealId: 'SYN120-058', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Try 24 pcs GZA-110-OXB Oxford shirts on Net-15.', checkpoint: 'C2' },

  // ======================== CHECKPOINT C3 (Deals 59-89) ========================
  { dealId: 'SYN120-059', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Bridal restock: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C3' },
  { dealId: 'SYN120-060', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Urgent 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C3' },
  { dealId: 'SYN120-061', shopId: 'noor-apparel-hub', category: 'quality_ban_sub', message: 'Friday drop: 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C3' },
  { dealId: 'SYN120-062', shopId: 'jaipur-vastra-bhandar', category: 'stockout_and_dye_sub', message: 'Festive batch: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C3' },
  { dealId: 'SYN120-063', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Send 30m LNC-209-WHT on existing Net-15 line.', checkpoint: 'C3' },
  { dealId: 'SYN120-064', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Repeat 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C3' },
  { dealId: 'SYN120-065', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Coastal repeat: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C3' },
  { dealId: 'SYN120-066', shopId: 'kongu-apparel-mart', category: 'stockout_sub', message: 'Corporate batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C3' },

  { dealId: 'SYN120-067', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Order 30m LNC-209-WHT shirting on Net-15.', checkpoint: 'C3' },
  { dealId: 'SYN120-068', shopId: 'chennai-tanjore-silks', category: 'stockout_and_dye_sub', message: 'Repeat 25m CHD-401-IVR and 20m BRC-512-EMR for wedding studio.', checkpoint: 'C3' },
  { dealId: 'SYN120-069', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT white linen shirting.', checkpoint: 'C3' },
  { dealId: 'SYN120-070', shopId: 'delhi-chandni-bazar', category: 'credit_hold', message: 'Order 20m BRC-512-EMR brocade bolt on Net-15.', checkpoint: 'C3' },
  { dealId: 'SYN120-071', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Repeat 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C3' },
  { dealId: 'SYN120-072', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Repeat 20m BRC-512-EMR emerald zari brocade.', checkpoint: 'C3' },
  { dealId: 'SYN120-073', shopId: 'indore-suiting-arcade', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT white linen shirting.', checkpoint: 'C3' },
  { dealId: 'SYN120-074', shopId: 'lucknow-chikan-studio', category: 'repeat_after_learned_rule', message: 'Repeat 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C3' },

  { dealId: 'SYN120-075', shopId: 'kaveri-silk-house', category: 'standard_repeat', message: 'Extra 25m MDL-408-IVR ivory modal silk.', checkpoint: 'C3' },
  { dealId: 'SYN120-076', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Tailoring refill: 24 pcs GZA-110-OXB Slim Fit.', checkpoint: 'C3' },
  { dealId: 'SYN120-077', shopId: 'noor-apparel-hub', category: 'repeat_after_memory', message: 'Top up 40m RYN-601-TER for Banjara Hills rack.', checkpoint: 'C3' },
  { dealId: 'SYN120-078', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Send 20m BRC-515-EMR dye-locked emerald brocade.', checkpoint: 'C3' },
  { dealId: 'SYN120-079', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Restock 24 pcs TNC-614-TER XS-XL kurtis.', checkpoint: 'C3' },
  { dealId: 'SYN120-080', shopId: 'malabar-linen-craft', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR stretch chinos.', checkpoint: 'C3' },
  { dealId: 'SYN120-081', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Repeat 20 pcs TRS-318-CHR charcoal trousers.', checkpoint: 'C3' },
  { dealId: 'SYN120-082', shopId: 'chennai-tanjore-silks', category: 'standard_repeat', message: 'Add 20m BRC-515-EMR emerald brocade.', checkpoint: 'C3' },

  { dealId: 'SYN120-083', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split', message: 'Add 24 pcs GZA-110-OXB Oxford formal shirts.', checkpoint: 'C3' },
  { dealId: 'SYN120-084', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Quick 25m CHD-401-IVR ivory chanderi.', checkpoint: 'C3' },
  { dealId: 'SYN120-085', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Quick 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C3' },
  { dealId: 'SYN120-086', shopId: 'indore-suiting-arcade', category: 'credit_split', message: 'Restock 24 pcs GZA-110-OXB Slim Fit.', checkpoint: 'C3' },
  { dealId: 'SYN120-087', shopId: 'lucknow-chikan-studio', category: 'repeat_after_learned_rule', message: 'Need 30m LIN-201-WHT crisp white shirting.', checkpoint: 'C3' },
  { dealId: 'SYN120-088', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Request 40m CMB-608-TER cambric on Net-15.', checkpoint: 'C3' },
  { dealId: 'SYN120-089', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Try 24 pcs GZA-110-OXB shirts on Net-15.', checkpoint: 'C3' },

  // ======================== CHECKPOINT C4 (Deals 90-120) ========================
  { dealId: 'SYN120-090', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Final weekly reorder: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN120-091', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Weekend dispatch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C4' },
  { dealId: 'SYN120-092', shopId: 'noor-apparel-hub', category: 'repeat_after_memory', message: 'Repeat 40m RYN-601-TER for next Friday drop.', checkpoint: 'C4' },
  { dealId: 'SYN120-093', shopId: 'jaipur-vastra-bhandar', category: 'repeat_after_memory', message: 'Repeat 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN120-094', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Repeat 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C4' },
  { dealId: 'SYN120-095', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT coastal white shirting.', checkpoint: 'C4' },
  { dealId: 'SYN120-096', shopId: 'kongu-apparel-mart', category: 'stockout_sub', message: 'Repeat 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C4' },
  { dealId: 'SYN120-097', shopId: 'chennai-tanjore-silks', category: 'repeat_after_memory', message: 'Repeat 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },

  { dealId: 'SYN120-098', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C4' },
  { dealId: 'SYN120-099', shopId: 'delhi-chandni-bazar', category: 'credit_hold', message: 'Try 20m BRC-512-EMR and 25m MDL-408-IVR on Net-15.', checkpoint: 'C4' },
  { dealId: 'SYN120-100', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Try 24 pcs GZA-110-OXB on Net-15 account.', checkpoint: 'C4' },
  { dealId: 'SYN120-101', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Try 30m LNC-209-WHT on existing Net-15 line.', checkpoint: 'C4' },
  { dealId: 'SYN120-102', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Same repeat order: 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C4' },
  { dealId: 'SYN120-103', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Same bridal repeat: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN120-104', shopId: 'indore-suiting-arcade', category: 'credit_split_and_sub', message: 'Same repeat batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C4' },
  { dealId: 'SYN120-105', shopId: 'lucknow-chikan-studio', category: 'repeat_after_learned_rule', message: 'Same resort repeat: 30m LIN-201-WHT and 40m RYN-601-TER.', checkpoint: 'C4' },

  { dealId: 'SYN120-106', shopId: 'kaveri-silk-house', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR + 20m BRC-515-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN120-107', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Final 24 pcs GZA-110-OXB + 20 pcs TRS-318-CHR.', checkpoint: 'C4' },
  { dealId: 'SYN120-108', shopId: 'noor-apparel-hub', category: 'standard_repeat', message: 'Quick 40m CMB-608-TER cambric restock.', checkpoint: 'C4' },
  { dealId: 'SYN120-109', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR bridal modal bolt.', checkpoint: 'C4' },
  { dealId: 'SYN120-110', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Final 40m CMB-608-TER + 24 pcs TNC-614-TER.', checkpoint: 'C4' },
  { dealId: 'SYN120-111', shopId: 'malabar-linen-craft', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR tapered chinos.', checkpoint: 'C4' },
  { dealId: 'SYN120-112', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Confirm 24 pcs GZA-110-OXB corporate pack.', checkpoint: 'C4' },
  { dealId: 'SYN120-113', shopId: 'chennai-tanjore-silks', category: 'standard_repeat', message: 'Final 25m MDL-408-IVR + 20m BRC-515-EMR.', checkpoint: 'C4' },

  { dealId: 'SYN120-114', shopId: 'kolkata-parkstreet-tailors', category: 'credit_split', message: 'Final 24 pcs GZA-110-OXB bespoke shirts.', checkpoint: 'C4' },
  { dealId: 'SYN120-115', shopId: 'delhi-chandni-bazar', category: 'credit_hold', message: 'Attempt 25m MDL-408-IVR on Net-15 cap.', checkpoint: 'C4' },
  { dealId: 'SYN120-116', shopId: 'ahmedabad-cotton-house', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR + 40m CMB-608-TER.', checkpoint: 'C4' },
  { dealId: 'SYN120-117', shopId: 'varanasi-loom-guild', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR + 20m BRC-515-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN120-118', shopId: 'indore-suiting-arcade', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR tapered trousers.', checkpoint: 'C4' },
  { dealId: 'SYN120-119', shopId: 'lucknow-chikan-studio', category: 'standard_repeat', message: 'Confirm 30m LNC-209-WHT + 40m CMB-608-TER.', checkpoint: 'C4' },
  { dealId: 'SYN120-120', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Final Net-15 check: 25m MDL-408-IVR.', checkpoint: 'C4' }
];
