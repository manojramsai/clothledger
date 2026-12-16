/**
 * CLEARLY LABELED SYNTHETIC TEST & BENCHMARK DATA ONLY.
 * 60 synthetic B2B cloth deals across 12 distinct synthetic retail shops/dealers
 * covering C1 -> C2 -> C3 -> C4 memory checkpoints, cold-start onboarding -> learned rules,
 * repeat orders from the same dealer over time, stockout substitutions, and credit limits/split-releases.
 * Do NOT treat as live or real customer transactions.
 */
export const SYNTHETIC_60_DATASET_META = {
  datasetType: 'SYNTHETIC_SCALE_BENCHMARK_DATASET',
  synthetic: true,
  disclaimer: 'SYNTHETIC TEST DATA ONLY — generated for scale, memory-curve, and B2B ROI verification.',
  label: 'ClothLedger 60-Deal Synthetic Multi-Dealer Scale Benchmark',
  distributor: 'VastraBridge Wholesale Textiles (Synthetic Demo)',
  currency: 'INR',
  shopsCount: 12,
  dealsCount: 60,
  checkpoints: ['C1', 'C2', 'C3', 'C4']
};

export const SYNTHETIC_60_SHOPS = [
  {
    id: 'kaveri-silk-house',
    name: 'Kaveri Silk & Ethnic Emporium (Synthetic)',
    city: 'Bengaluru (Jayanagar)',
    owner: 'Ananya Deshmukh',
    gstin: '29AABCK4821M1Z7',
    tier: 'Gold Repeat Retailer',
    paymentTerms: 'Net-30',
    creditLimit: 750000,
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
      'Metro Menswear approves split-release 50% UPI advance when utilization exceeds 90%, approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, and never accepts regular fit GZA-112-OXB.'
  },
  {
    id: 'noor-apparel-hub',
    name: 'Noor Boutique & Casuals (Synthetic)',
    city: 'Hyderabad (Banjara Hills)',
    owner: 'Farah Siddiqui',
    gstin: '36AABCN9104D1Z9',
    tier: 'Fast-Turn Resort Boutique',
    paymentTerms: 'Net-15',
    creditLimit: 520000,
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
    creditLimit: 650000,
    outstandingBalance: 110000,
    initialMemory:
      'Jaipur Vastra prefers MDL-408-IVR for ethnic ivory yardage and prefers dye-locked BRC-515-EMR over BRC-512-EMR for bridal brocade; standard Net-30 billing.'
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
    creditLimit: 580000,
    outstandingBalance: 95000,
    initialMemory:
      'Surat Drape banned RYN-601-TER due to shrinkage; prefers pre-shrunk CMB-608-TER and TNC-614-TER XS-XL packs.'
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
      'Malabar Linen approves split-release 50% UPI/NEFT advance over 90% utilization and prefers LNC-209-WHT (172 GSM) over lightweight linen blends.'
  },
  {
    id: 'kongu-apparel-mart',
    name: 'Kongu Apparel & Uniforms (Synthetic)',
    city: 'Coimbatore (RS Puram)',
    owner: 'Karthik Subramanian',
    gstin: '33AABCK7102F1Z8',
    tier: 'Corporate & Retail Outfitter',
    paymentTerms: 'Net-30',
    creditLimit: 560000,
    outstandingBalance: 75000,
    initialMemory:
      'Kongu Apparel approves LNC-209-WHT (172 GSM) for LIN-201-WHT stockouts and stocks Slim Fit GZA-110-OXB and TRS-318-CHR stretch chinos.'
  },
  // Cold-start onboarding shops: start with ZERO memories at C1 and learn rules mid-run after C1!
  {
    id: 'ahmedabad-cotton-house',
    name: 'Ahmedabad Cotton House (Synthetic)',
    city: 'Ahmedabad (CG Road)',
    owner: 'Devansh Mehta',
    gstin: '24AABCA9412K1Z5',
    tier: 'New Onboarding Boutique',
    paymentTerms: 'Net-30',
    creditLimit: 480000,
    outstandingBalance: 60000,
    initialMemory: null,
    postC1LearnedRule:
      'Ahmedabad Cotton House rejects polyester CHD-402-IVR, approved MDL-408-IVR (125 GSM) for Ivory Chanderi stockouts, and banned RYN-601-TER in favor of pre-shrunk CMB-608-TER.'
  },
  {
    id: 'varanasi-loom-guild',
    name: 'Varanasi Loom Guild Retail (Synthetic)',
    city: 'Varanasi (Godowlia)',
    owner: 'Shalini Mishra',
    gstin: '09AABCV6120L1Z2',
    tier: 'Heritage Ethnic Stockist',
    paymentTerms: 'Net-30',
    creditLimit: 550000,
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
  }
];

export const SYNTHETIC_60_DEALS = [
  // ======================== CHECKPOINT C1 (Deals 1-15) ========================
  { dealId: 'SYN60-01', shopId: 'kaveri-silk-house', category: 'stockout_and_dye_sub', message: 'Need 25m CHD-401-IVR and 20m BRC-512-EMR for bridal studio.', checkpoint: 'C1' },
  { dealId: 'SYN60-02', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Send 30m LIN-201-WHT and 24 pcs GZA-110-OXB before Saturday.', checkpoint: 'C1' },
  { dealId: 'SYN60-03', shopId: 'noor-apparel-hub', category: 'quality_ban_sub', message: 'Friday drop: 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C1' },
  { dealId: 'SYN60-04', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Quote and dispatch 30m MDL-408-IVR and 20m BRC-515-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN60-05', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Dispatch 40m CMB-608-TER and 20 pcs TRS-318-CHR on Net-15.', checkpoint: 'C1' },
  { dealId: 'SYN60-06', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Restock 40m RYN-601-TER for Ring Road boutique.', checkpoint: 'C1' },
  { dealId: 'SYN60-07', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Need 30m LIN-201-WHT coastal white linen shirting.', checkpoint: 'C1' },
  { dealId: 'SYN60-08', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Send 24 pcs GZA-110-OXB and 20 pcs TRS-318-CHR.', checkpoint: 'C1' },
  { dealId: 'SYN60-09', shopId: 'ahmedabad-cotton-house', category: 'cold_start_stockout', message: 'First trial order: 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C1' },
  { dealId: 'SYN60-10', shopId: 'varanasi-loom-guild', category: 'cold_start_stockout', message: 'Opening festive order: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN60-11', shopId: 'indore-suiting-arcade', category: 'cold_start_credit_and_sub', message: 'Initial batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB on Net-30.', checkpoint: 'C1' },
  { dealId: 'SYN60-12', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Send 24 pcs GZA-110-OXB formal packs on Net-15.', checkpoint: 'C1' },
  { dealId: 'SYN60-13', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Add 25m CHD-401-IVR for Tuesday dock slot.', checkpoint: 'C1' },
  { dealId: 'SYN60-14', shopId: 'noor-apparel-hub', category: 'standard_repeat', message: 'Top up 24 pcs TNC-614-TER XS-XL resort kurtis.', checkpoint: 'C1' },
  { dealId: 'SYN60-15', shopId: 'jaipur-vastra-bhandar', category: 'dye_preference_sub', message: 'Need 20m BRC-512-EMR emerald brocade for wedding display.', checkpoint: 'C1' },

  // ======================== CHECKPOINT C2 (Deals 16-30) ========================
  // Cold-start shops (Ahmedabad, Varanasi, Indore) now have learned rules retained post-C1!
  { dealId: 'SYN60-16', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Repeat festive order: 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C2' },
  { dealId: 'SYN60-17', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Same bridal spec as earlier: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C2' },
  { dealId: 'SYN60-18', shopId: 'indore-suiting-arcade', category: 'repeat_after_learned_rule', message: 'Repeat tailoring batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C2' },
  { dealId: 'SYN60-19', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Urgent 30m LIN-201-WHT for FC Road workshop.', checkpoint: 'C2' },
  { dealId: 'SYN60-20', shopId: 'malabar-linen-craft', category: 'credit_split', message: 'Add 24 pcs GZA-110-OXB Slim Fit Oxford shirts.', checkpoint: 'C2' },
  { dealId: 'SYN60-21', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Send 24 pcs TNC-614-TER resort pack.', checkpoint: 'C2' },
  { dealId: 'SYN60-22', shopId: 'kongu-apparel-mart', category: 'stockout_sub', message: 'Quote and confirm 30m LIN-201-WHT executive shirting.', checkpoint: 'C2' },
  { dealId: 'SYN60-23', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Request 25m MDL-408-IVR on existing Net-15 account.', checkpoint: 'C2' },
  { dealId: 'SYN60-24', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Repeat 20m BRC-512-EMR festive emerald yardage.', checkpoint: 'C2' },
  { dealId: 'SYN60-25', shopId: 'noor-apparel-hub', category: 'repeat_after_memory', message: 'Weekend rack restock: 40m RYN-601-TER.', checkpoint: 'C2' },
  { dealId: 'SYN60-26', shopId: 'jaipur-vastra-bhandar', category: 'stockout_sub', message: 'Need 25m CHD-401-IVR for Johari Bazaar showroom.', checkpoint: 'C2' },
  { dealId: 'SYN60-27', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Order 20 pcs TRS-318-CHR stretch chinos on Net-15.', checkpoint: 'C2' },
  { dealId: 'SYN60-28', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Mid-week top-up: 40m RYN-601-TER terracotta.', checkpoint: 'C2' },
  { dealId: 'SYN60-29', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Send 25m CHD-401-IVR ivory chanderi.', checkpoint: 'C2' },
  { dealId: 'SYN60-30', shopId: 'indore-suiting-arcade', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR charcoal tapered trousers.', checkpoint: 'C2' },

  // ======================== CHECKPOINT C3 (Deals 31-45) ========================
  { dealId: 'SYN60-31', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Bridal repeat: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C3' },
  { dealId: 'SYN60-32', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Restock 24 pcs GZA-110-OXB and 20 pcs TRS-318-CHR.', checkpoint: 'C3' },
  { dealId: 'SYN60-33', shopId: 'noor-apparel-hub', category: 'quality_ban_sub', message: 'Send 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C3' },
  { dealId: 'SYN60-34', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR + 20m BRC-515-EMR.', checkpoint: 'C3' },
  { dealId: 'SYN60-35', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Quick 40m RYN-601-TER for Surat boutique.', checkpoint: 'C3' },
  { dealId: 'SYN60-36', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Need 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C3' },
  { dealId: 'SYN60-37', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Repeat 24 pcs GZA-110-OXB corporate uniform run.', checkpoint: 'C3' },
  { dealId: 'SYN60-38', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Repeat 25m CHD-401-IVR and 24 pcs TNC-614-TER.', checkpoint: 'C3' },
  { dealId: 'SYN60-39', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Repeat 20m BRC-512-EMR for ceremonial capsule.', checkpoint: 'C3' },
  { dealId: 'SYN60-40', shopId: 'indore-suiting-arcade', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT white linen shirting.', checkpoint: 'C3' },
  { dealId: 'SYN60-41', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Send 30m LNC-209-WHT on existing Net-15 line.', checkpoint: 'C3' },
  { dealId: 'SYN60-42', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Request 40m CMB-608-TER on Net-15 terms.', checkpoint: 'C3' },
  { dealId: 'SYN60-43', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Extra 25m CHD-401-IVR for Thursday morning delivery.', checkpoint: 'C3' },
  { dealId: 'SYN60-44', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Need 30m LIN-201-WHT urgent tailoring refill.', checkpoint: 'C3' },
  { dealId: 'SYN60-45', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Add 40m CMB-608-TER print-ready cambric.', checkpoint: 'C3' },

  // ======================== CHECKPOINT C4 (Deals 46-60) ========================
  { dealId: 'SYN60-46', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Final weekly reorder: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN60-47', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Week-end dispatch: 24 pcs GZA-110-OXB Slim Fit.', checkpoint: 'C4' },
  { dealId: 'SYN60-48', shopId: 'noor-apparel-hub', category: 'repeat_after_memory', message: 'Repeat 40m RYN-601-TER for next Friday drop.', checkpoint: 'C4' },
  { dealId: 'SYN60-49', shopId: 'jaipur-vastra-bhandar', category: 'repeat_after_memory', message: 'Repeat 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN60-50', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Repeat 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C4' },
  { dealId: 'SYN60-51', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Repeat 30m LIN-201-WHT coastal white shirting.', checkpoint: 'C4' },
  { dealId: 'SYN60-52', shopId: 'kongu-apparel-mart', category: 'stockout_sub', message: 'Repeat 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C4' },
  { dealId: 'SYN60-53', shopId: 'ahmedabad-cotton-house', category: 'repeat_after_learned_rule', message: 'Same repeat order: 25m CHD-401-IVR and 40m RYN-601-TER.', checkpoint: 'C4' },
  { dealId: 'SYN60-54', shopId: 'varanasi-loom-guild', category: 'repeat_after_learned_rule', message: 'Same bridal repeat: 25m CHD-401-IVR and 20m BRC-512-EMR.', checkpoint: 'C4' },
  { dealId: 'SYN60-55', shopId: 'indore-suiting-arcade', category: 'credit_split_and_sub', message: 'Same repeat batch: 30m LIN-201-WHT and 24 pcs GZA-110-OXB.', checkpoint: 'C4' },
  { dealId: 'SYN60-56', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Try 24 pcs GZA-110-OXB on Net-15 account.', checkpoint: 'C4' },
  { dealId: 'SYN60-57', shopId: 'ludhiana-knit-traders', category: 'credit_hold', message: 'Try 30m LNC-209-WHT on existing Net-15 line.', checkpoint: 'C4' },
  { dealId: 'SYN60-58', shopId: 'noor-apparel-hub', category: 'standard_repeat', message: 'Quick 40m CMB-608-TER cambric restock.', checkpoint: 'C4' },
  { dealId: 'SYN60-59', shopId: 'malabar-linen-craft', category: 'credit_split', message: 'Add 20 pcs TRS-318-CHR tapered chinos.', checkpoint: 'C4' },
  { dealId: 'SYN60-60', shopId: 'ahmedabad-cotton-house', category: 'standard_repeat', message: 'Confirm 25m MDL-408-IVR + 40m CMB-608-TER.', checkpoint: 'C4' }
];
