/**
 * Clearly labeled SYNTHETIC 25-deal B2B cloth wholesale dataset for Stage 3
 * load verification, memory checkpoint auditing, and $50/month B2B ROI modeling.
 */
export const SYNTHETIC_DATASET_META = {
  datasetType: 'SYNTHETIC_BENCHMARK_DATASET',
  label: 'ClothLedger 25-Deal Synthetic Wholesale Benchmark',
  distributor: 'VastraBridge Wholesale Textiles (Synthetic Demo)',
  currency: 'INR'
};

export const SYNTHETIC_SHOPS = [
  {
    id: 'kaveri-silk-house',
    name: 'Kaveri Silk & Ethnic Emporium',
    city: 'Bengaluru (Jayanagar)',
    owner: 'Ananya Deshmukh',
    gstin: '29AABCK4821M1Z7',
    tier: 'Gold Repeat Retailer',
    paymentTerms: 'Net-30',
    creditLimit: 450000,
    outstandingBalance: 185000,
    seedMemory:
      'Kaveri Silk rejects polyester CHD-402-IVR and approved MDL-408-IVR (125 GSM); prefers dye-locked BRC-515-EMR over BRC-512-EMR. Delivery only Tuesdays and Thursdays 8:30-11:00 AM.'
  },
  {
    id: 'metro-menswear-co',
    name: 'Metro Menswear & Tailors',
    city: 'Pune (FC Road)',
    owner: 'Rohan Kulkarni',
    gstin: '27AADCM7731K1Z2',
    tier: 'Volume Tailoring Account',
    paymentTerms: 'Net-30',
    creditLimit: 300000,
    outstandingBalance: 278000,
    seedMemory:
      'Metro Menswear approves split-release 50% UPI advance when utilization exceeds 90%, approved LNC-209-WHT (172 GSM) for LIN-201-WHT stockout, and never accepts regular fit GZA-112-OXB.'
  },
  {
    id: 'noor-apparel-hub',
    name: 'Noor Boutique & Casuals',
    city: 'Hyderabad (Banjara Hills)',
    owner: 'Farah Siddiqui',
    gstin: '36AABCN9104D1Z9',
    tier: 'Fast-Turn Resort Boutique',
    paymentTerms: 'Net-15',
    creditLimit: 220000,
    outstandingBalance: 64000,
    seedMemory:
      'Noor Boutique banned RYN-601-TER after shrinkage; auto-switch to CMB-608-TER with strict no-backorder Friday drop policy.'
  },
  {
    id: 'jaipur-vastra-bhandar',
    name: 'Jaipur Vastra Bhandar',
    city: 'Jaipur (Johari Bazaar)',
    owner: 'Mahendra Singhania',
    gstin: '08AABCJ3319P1Z1',
    tier: 'Festive Yardage Stockist',
    paymentTerms: 'Net-30',
    creditLimit: 350000,
    outstandingBalance: 110000,
    seedMemory:
      'Jaipur Vastra prefers MDL-408-IVR for ethnic ivory yardage and BRC-515-EMR for bridal brocade; standard Net-30 billing.'
  },
  {
    id: 'deccan-handloom-mart',
    name: 'Deccan Handloom Mart',
    city: 'Vijayawada (Governorpet)',
    owner: 'Venkatesh Rao',
    gstin: '37AABCD4190Q1Z4',
    tier: 'Regional Menswear Wholesaler',
    paymentTerms: 'Net-15',
    creditLimit: 60000,
    outstandingBalance: 52000,
    seedMemory:
      'Deccan Handloom strictly enforces Net-15 credit hold when over ₹60,000 limit; do not split-release without owner clearance.'
  },
  {
    id: 'surat-drape-emporium',
    name: 'Surat Drape & Kurti Studio',
    city: 'Surat (Ring Road)',
    owner: 'Priya Patel',
    gstin: '24AABCS8821N1Z6',
    tier: 'Boutique Chain',
    paymentTerms: 'Net-30',
    creditLimit: 280000,
    outstandingBalance: 95000,
    seedMemory:
      'Surat Drape banned RYN-601-TER due to shrinkage; prefers pre-shrunk CMB-608-TER and TNC-614-TER XS-XL packs.'
  },
  {
    id: 'malabar-linen-craft',
    name: 'Malabar Linen & Tailoring',
    city: 'Kochi (MG Road)',
    owner: 'Thomas Verghese',
    gstin: '32AABCM5510L1Z3',
    tier: 'Coastal Menswear Retailer',
    paymentTerms: 'Net-45',
    creditLimit: 320000,
    outstandingBalance: 292000,
    seedMemory:
      'Malabar Linen approves split-release 50% UPI/NEFT advance over 90% utilization and prefers LNC-209-WHT (172 GSM) over lightweight linen blends.'
  },
  {
    id: 'kongu-apparel-mart',
    name: 'Kongu Apparel & Uniforms',
    city: 'Coimbatore (RS Puram)',
    owner: 'Karthik Subramanian',
    gstin: '33AABCK7102F1Z8',
    tier: 'Corporate & Retail Outfitter',
    paymentTerms: 'Net-30',
    creditLimit: 260000,
    outstandingBalance: 75000,
    seedMemory:
      'Kongu Apparel stocks 1:2:2:1 Slim Fit GZA-110-OXB and TRS-318-CHR stretch chinos for corporate orders.'
  }
];

export const SYNTHETIC_25_DEALS = [
  { dealId: 'SYN-01', shopId: 'kaveri-silk-house', category: 'stockout_sub', message: 'Need 25m CHD-401-IVR and 20m BRC-512-EMR for bridal capsule.', checkpoint: 'C1' },
  { dealId: 'SYN-02', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Send 30m LIN-201-WHT and 24 pcs GZA-110-OXB before Saturday.', checkpoint: 'C1' },
  { dealId: 'SYN-03', shopId: 'noor-apparel-hub', category: 'quality_ban_sub', message: 'Friday drop: 40m RYN-601-TER and 24 pcs TNC-614-TER.', checkpoint: 'C1' },
  { dealId: 'SYN-04', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Quote and confirm 30m MDL-408-IVR and 20m BRC-515-EMR.', checkpoint: 'C1' },
  { dealId: 'SYN-05', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Dispatch 30m CMB-608-TER and 20 pcs TRS-318-CHR on Net-15.', checkpoint: 'C1' },
  { dealId: 'SYN-06', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Restock 40m RYN-601-TER for Ring Road showroom.', checkpoint: 'C1' },
  { dealId: 'SYN-07', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Need 30m LIN-201-WHT coastal white linen shirting.', checkpoint: 'C1' },
  { dealId: 'SYN-08', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Send 24 pcs GZA-110-OXB and 20 pcs TRS-318-CHR.', checkpoint: 'C1' },

  // Checkpoint C2: Mid-batch repeat orders & concurrent cross-shop bursts
  { dealId: 'SYN-09', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Repeat 25m CHD-401-IVR ivory yardage for Jayanagar studio.', checkpoint: 'C2' },
  { dealId: 'SYN-10', shopId: 'metro-menswear-co', category: 'credit_split_and_sub', message: 'Urgent 30m LIN-201-WHT for tailoring queue.', checkpoint: 'C2' },
  { dealId: 'SYN-11', shopId: 'noor-apparel-hub', category: 'repeat_after_memory', message: 'Another 40m RYN-601-TER for Banjara Hills weekend rack.', checkpoint: 'C2' },
  { dealId: 'SYN-12', shopId: 'jaipur-vastra-bhandar', category: 'stockout_sub', message: 'Need 25m CHD-401-IVR for festive lehenga lining.', checkpoint: 'C2' },
  { dealId: 'SYN-13', shopId: 'surat-drape-emporium', category: 'standard_repeat', message: 'Send 24 pcs TNC-614-TER resort kurti pack.', checkpoint: 'C2' },
  { dealId: 'SYN-14', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Add 24 pcs GZA-110-OXB Oxford Blue Slim Fit shirts.', checkpoint: 'C2' },
  { dealId: 'SYN-15', shopId: 'kongu-apparel-mart', category: 'standard_repeat', message: 'Repeat 24 pcs GZA-110-OXB corporate batch.', checkpoint: 'C2' },
  { dealId: 'SYN-16', shopId: 'deccan-handloom-mart', category: 'credit_hold', message: 'Order 25m MDL-408-IVR on existing Net-15 account.', checkpoint: 'C2' },

  // Checkpoint C3: Late-batch memory compounding & sustained concurrency
  { dealId: 'SYN-17', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Add 20m BRC-512-EMR emerald festive bolt.', checkpoint: 'C3' },
  { dealId: 'SYN-18', shopId: 'metro-menswear-co', category: 'credit_split', message: 'Restock 24 pcs GZA-110-OXB and 20 pcs TRS-318-CHR.', checkpoint: 'C3' },
  { dealId: 'SYN-19', shopId: 'noor-apparel-hub', category: 'standard_repeat', message: 'Top up 24 pcs TNC-614-TER XS-XL resort kurtis.', checkpoint: 'C3' },
  { dealId: 'SYN-20', shopId: 'jaipur-vastra-bhandar', category: 'repeat_after_memory', message: 'Send 20m BRC-512-EMR for bridal trousseau.', checkpoint: 'C3' },
  { dealId: 'SYN-21', shopId: 'surat-drape-emporium', category: 'quality_ban_sub', message: 'Quick 40m RYN-601-TER for Surat boutique run.', checkpoint: 'C3' },
  { dealId: 'SYN-22', shopId: 'malabar-linen-craft', category: 'credit_split_and_sub', message: 'Need 30m LIN-201-WHT and 20 pcs TRS-318-CHR.', checkpoint: 'C3' },
  { dealId: 'SYN-23', shopId: 'kongu-apparel-mart', category: 'stockout_sub', message: 'Quote 30m LIN-201-WHT for summer executive shirting.', checkpoint: 'C3' },
  { dealId: 'SYN-24', shopId: 'kaveri-silk-house', category: 'repeat_after_memory', message: 'Final top-up: 25m CHD-401-IVR.', checkpoint: 'C3' },
  { dealId: 'SYN-25', shopId: 'jaipur-vastra-bhandar', category: 'standard_repeat', message: 'Confirm 20m BRC-515-EMR + 25m MDL-408-IVR dispatch.', checkpoint: 'C3' }
];
