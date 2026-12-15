/**
 * Realistic local retail shop accounts, open exceptions, order ledger,
 * and Turn 2-9 memory evolution histories for the Turn 1 vs Turn 10 demo.
 */
export const SHOPS = [
  {
    id: 'kaveri-silk-house',
    name: 'Kaveri Silk & Ethnic Emporium',
    city: 'Bengaluru (Jayanagar 4th Block)',
    owner: 'Ananya Deshmukh',
    phone: '+91 98450 22194',
    gstin: '29AABCK4821M1Z7',
    tier: 'Gold Repeat Retailer (4 yrs)',
    paymentTerms: 'Net-30',
    creditLimit: 450000,
    outstandingBalance: 185000,
    recentOrders: [
      {
        orderId: 'CL-2026-1142',
        date: '2026-11-28',
        items: [
          { sku: 'MDL-408-IVR', qty: 60, unitPrice: 510 },
          { sku: 'BRC-515-EMR', qty: 30, unitPrice: 790 }
        ],
        total: 54300,
        status: 'Delivered (Tue 09:40 AM)'
      }
    ],
    openExceptions: [
      {
        id: 'EXC-KAV-09',
        type: 'stockout',
        sku: 'CHD-401-IVR',
        summary: 'Pure Chanderi Silk-Cotton (CHD-401-IVR) loom batch delayed 9 days; shop requested 80m for bridal capsule.'
      }
    ],
    // Demo progression memories (Turns 2-9) retained during Turn 10 simulation
    evolutionHistory: [
      {
        turn: 2,
        type: 'preference',
        content: 'Kaveri Silk & Ethnic Emporium strictly rejects polyester or synthetic-blend Chanderi (CHD-402-IVR) even when out of stock; returned 40m sample citing synthetic sheen and static.',
        timestamp: '2026-09-14T10:15:00Z'
      },
      {
        turn: 4,
        type: 'exception_resolution',
        content: 'When Pure Chanderi (CHD-401-IVR) stocked out in Oct 2026, Ananya approved Modal Silk Premium Drape (MDL-408-IVR, GSM 125, natural dye ready) as the permanent auto-substitute for Ivory Cream ethnic yardage.',
        timestamp: '2026-10-08T11:20:00Z'
      },
      {
        turn: 5,
        type: 'exception_resolution',
        content: 'Issued credit note CN-884 (₹11,100) for Banarasi Zari Brocade (BRC-512-EMR) dye-lot rub-off; shop now prefers dye-locked Pure Mulberry Jacquard (BRC-515-EMR) for emerald festive runs.',
        timestamp: '2026-10-22T14:05:00Z'
      },
      {
        turn: 7,
        type: 'delivery_constraint',
        content: 'Jayanagar receiving dock accepts wholesale rolls ONLY on Tuesdays and Thursdays between 8:30 AM and 11:00 AM; Friday afternoon deliveries are turned away by building security.',
        timestamp: '2026-11-05T09:10:00Z'
      },
      {
        turn: 8,
        type: 'credit_policy',
        content: 'Kaveri Silk settles Net-30 invoices on day 24 via NEFT and requires GST HSN 5007/5407 split line items for silk vs modal yardage.',
        timestamp: '2026-11-19T16:40:00Z'
      },
      {
        turn: 9,
        type: 'order_outcome',
        content: 'Last repeat order CL-2026-1142 (60m MDL-408-IVR + 30m BRC-515-EMR, ₹54,300) delivered Tuesday 9:40 AM with zero defects and 100% sell-through in 10 days.',
        timestamp: '2026-11-28T10:00:00Z'
      }
    ],
    demoPrompts: {
      turn1: 'We need 80 meters of Pure Chanderi Ivory (CHD-401-IVR) and 30 meters of Emerald Brocade (BRC-512-EMR) delivered this week for a bridal capsule.',
      turn10: 'Same festive bridal reorder as last month: 80m Ivory Chanderi (CHD-401-IVR) and 30m Emerald Brocade (BRC-512-EMR) for our Jayanagar boutique.'
    }
  },
  {
    id: 'metro-menswear-co',
    name: 'Metro Menswear & Tailors',
    city: 'Pune (FC Road)',
    owner: 'Rohan Kulkarni',
    phone: '+91 98220 67411',
    gstin: '27AADCM7731K1Z2',
    tier: 'Volume Tailoring Account',
    paymentTerms: 'Net-30',
    creditLimit: 300000,
    outstandingBalance: 278000, // Only ₹22,000 headroom left!
    recentOrders: [
      {
        orderId: 'CL-2026-1158',
        date: '2026-12-02',
        items: [
          { sku: 'GZA-110-OXB', qty: 36, unitPrice: 690 },
          { sku: 'TRS-318-CHR', qty: 24, unitPrice: 820 }
        ],
        total: 44520,
        status: 'Invoiced (Net-30)'
      }
    ],
    openExceptions: [
      {
        id: 'EXC-MET-14',
        type: 'credit_ceiling',
        sku: 'LIN-201-WHT',
        summary: 'Credit utilization at 92.7% (₹278,000 / ₹300,000). New 60m Linen + 24pc Giza shirt order exceeds headroom by ₹31,000+ AND LIN-201-WHT only has 18m left.'
      }
    ],
    evolutionHistory: [
      {
        turn: 2,
        type: 'preference',
        content: 'Metro Menswear NEVER accepts Regular Fit shirts (GZA-112-OXB) when Slim Fit (GZA-110-OXB) is tight; FC Road clientele returns regular cuts within 48 hours.',
        timestamp: '2026-09-20T12:00:00Z'
      },
      {
        turn: 4,
        type: 'exception_resolution',
        content: 'When 100% Belgian Flax Linen (LIN-201-WHT) had a mill shortage, Rohan approved 60/40 Linen-Cotton Heavyweight (LNC-209-WHT, GSM 172) ONLY because GSM >= 165; he rejected lightweight 138 GSM LNC-204-WHT.',
        timestamp: '2026-10-12T15:30:00Z'
      },
      {
        turn: 6,
        type: 'credit_policy',
        content: 'When Metro Menswear utilization exceeds 90% of its ₹300,000 credit limit, Rohan prefers a split-release: immediate 50% UPI/NEFT advance on the over-limit portion OR dispatching the high-margin shirt pack first while holding yardage until Friday settlement.',
        timestamp: '2026-11-02T17:15:00Z'
      },
      {
        turn: 8,
        type: 'delivery_constraint',
        content: 'Tailoring workshop requires 38/40/42/44 size pack ratio 1:2:2:1 intact and bolt labels marked with shrinkage % prior to cutting.',
        timestamp: '2026-11-24T11:45:00Z'
      }
    ],
    demoPrompts: {
      turn1: 'Send 60m Belgian Flax Linen White (LIN-201-WHT) and 24 pcs Giza Oxford Blue Slim Fit shirts (GZA-110-OXB) on our Net-30 account.',
      turn10: 'Need 60m Crisp White Linen shirting (LIN-201-WHT) and 24 pcs Giza Oxford Slim Fit (GZA-110-OXB) before Saturday tailoring batch.'
    }
  },
  {
    id: 'noor-apparel-hub',
    name: 'Noor Boutique & Casuals',
    city: 'Hyderabad (Banjara Hills)',
    owner: 'Farah Siddiqui',
    phone: '+91 90001 55832',
    gstin: '36AABCN9104D1Z9',
    tier: 'Fast-Turn Resort Boutique',
    paymentTerms: 'Net-15',
    creditLimit: 220000,
    outstandingBalance: 64000,
    recentOrders: [
      {
        orderId: 'CL-2026-1161',
        date: '2026-12-05',
        items: [{ sku: 'TNC-614-TER', qty: 32, unitPrice: 540 }],
        total: 17280,
        status: 'Delivered'
      }
    ],
    openExceptions: [
      {
        id: 'EXC-NOO-03',
        type: 'quality_policy',
        sku: 'RYN-601-TER',
        summary: 'Previous 40s Rayon Slub batch shrank 6% post-wash; boutique banned unwashed rayon slub for weekend resort drops.'
      }
    ],
    evolutionHistory: [
      {
        turn: 3,
        type: 'exception_resolution',
        content: 'Noor Boutique returned 80m of 40s Rayon Slub (RYN-601-TER) after 6% post-wash shrinkage; Farah banned unwashed rayon slub permanently.',
        timestamp: '2026-10-03T13:10:00Z'
      },
      {
        turn: 5,
        type: 'preference',
        content: 'For Terracotta resort collections, Noor Boutique exclusively accepts Pre-Shrunk 60s Cambric Cotton (CMB-608-TER) or Tencel-Modal Resort Kurti packs (TNC-614-TER) in XS-XL.',
        timestamp: '2026-10-25T16:20:00Z'
      },
      {
        turn: 7,
        type: 'delivery_constraint',
        content: 'Strict NO-BACKORDER policy for Friday weekend drops: if any SKU is short, substitute pre-shrunk equivalent immediately or drop the line.',
        timestamp: '2026-11-18T10:30:00Z'
      }
    ],
    demoPrompts: {
      turn1: 'We are prepping Friday drop — quote 80m Terracotta 40s Rayon Slub (RYN-601-TER) and 24 pcs Tencel-Modal Kurtis (TNC-614-TER).',
      turn10: 'Prepping Friday resort drop — need 80m Terracotta yardage (RYN-601-TER) and 24 pcs Tencel-Modal Kurtis (TNC-614-TER).'
    }
  }
];

export function cloneInitialShops() {
  return JSON.parse(JSON.stringify(SHOPS));
}
