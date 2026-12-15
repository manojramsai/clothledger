/**
 * Realistic wholesale textile & apparel catalog for VastraBridge Wholesale Textiles.
 * Prices are in INR per unit (meter for yardage bolts, piece for garment packs).
 */
export const CATALOG = [
  {
    sku: 'CHD-401-IVR',
    name: 'Pure Chanderi Silk-Cotton Yardage',
    category: 'Ethnic Yardage',
    fabric: '75% Mulberry Silk / 25% Combed Cotton',
    gsm: 95,
    widthOrSize: '44 inch width (bolt)',
    color: 'Ivory Cream',
    unit: 'meters',
    wholesalePrice: 485,
    moq: 25,
    stockQty: 0, // Out of stock intentionally to test stockout substitution
    leadTimeDays: 9,
    substitutes: ['MDL-408-IVR', 'CHD-402-IVR'],
    tags: ['chanderi', 'silk', 'ivory', 'ethnic', 'natural-fiber']
  },
  {
    sku: 'MDL-408-IVR',
    name: 'Modal Silk Premium Drape Bolt',
    category: 'Ethnic Yardage',
    fabric: '100% Beechwood Modal Silk (Natural Dye Ready)',
    gsm: 125,
    widthOrSize: '44 inch width (bolt)',
    color: 'Ivory Cream',
    unit: 'meters',
    wholesalePrice: 510,
    moq: 25,
    stockQty: 240,
    leadTimeDays: 2,
    substitutes: ['CHD-401-IVR'],
    tags: ['modal', 'silk', 'ivory', 'gsm-125', 'natural-fiber']
  },
  {
    sku: 'CHD-402-IVR',
    name: 'Chanderi Poly-Silk Blend Budget Bolt',
    category: 'Ethnic Yardage',
    fabric: '50% Polyester / 50% Viscose Chanderi',
    gsm: 90,
    widthOrSize: '44 inch width (bolt)',
    color: 'Ivory Cream',
    unit: 'meters',
    wholesalePrice: 295,
    moq: 30,
    stockQty: 410,
    leadTimeDays: 1,
    substitutes: ['MDL-408-IVR'],
    tags: ['chanderi', 'synthetic-blend', 'polyester', 'budget']
  },
  {
    sku: 'BRC-512-EMR',
    name: 'Banarasi Zari Brocade Festive Bolt',
    category: 'Festive Brocade',
    fabric: 'Silk-Viscose Warp with Tested Zari',
    gsm: 185,
    widthOrSize: '44 inch width (bolt)',
    color: 'Emerald Green (Batch E-26)',
    unit: 'meters',
    wholesalePrice: 740,
    moq: 20,
    stockQty: 95,
    leadTimeDays: 2,
    substitutes: ['BRC-515-EMR'],
    tags: ['brocade', 'zari', 'emerald', 'festive']
  },
  {
    sku: 'BRC-515-EMR',
    name: 'Banarasi Jacquard Rich Emerald Bolt',
    category: 'Festive Brocade',
    fabric: 'Pure Mulberry Silk Weft Jacquard',
    gsm: 195,
    widthOrSize: '44 inch width (bolt)',
    color: 'Deep Emerald',
    unit: 'meters',
    wholesalePrice: 790,
    moq: 20,
    stockQty: 140,
    leadTimeDays: 2,
    substitutes: ['BRC-512-EMR'],
    tags: ['brocade', 'jacquard', 'emerald', 'dye-locked']
  },
  {
    sku: 'LIN-201-WHT',
    name: '100% Belgian Flax Linen Shirting',
    category: 'Menswear Shirting',
    fabric: '100% European Flax Linen (60 Lea)',
    gsm: 170,
    widthOrSize: '58 inch width / 38-44 cut packs',
    color: 'Crisp White',
    unit: 'meters',
    wholesalePrice: 640,
    moq: 40,
    stockQty: 18, // Below MOQ / insufficient for standard 60m order
    leadTimeDays: 11,
    substitutes: ['LNC-209-WHT', 'LNC-204-WHT'],
    tags: ['linen', 'shirting', 'white', 'menswear', 'gsm-170']
  },
  {
    sku: 'LNC-209-WHT',
    name: '60/40 Linen-Cotton Heavyweight Shirting',
    category: 'Menswear Shirting',
    fabric: '60% Flax Linen / 40% Giza Cotton',
    gsm: 172,
    widthOrSize: '58 inch width',
    color: 'Crisp White',
    unit: 'meters',
    wholesalePrice: 545,
    moq: 30,
    stockQty: 320,
    leadTimeDays: 2,
    substitutes: ['LIN-201-WHT'],
    tags: ['linen-cotton', 'shirting', 'white', 'gsm-172', 'giza']
  },
  {
    sku: 'LNC-204-WHT',
    name: '55/45 Linen-Cotton Lightweight Shirting',
    category: 'Menswear Shirting',
    fabric: '55% Linen / 45% Combed Cotton',
    gsm: 138,
    widthOrSize: '58 inch width',
    color: 'Crisp White',
    unit: 'meters',
    wholesalePrice: 440,
    moq: 30,
    stockQty: 500,
    leadTimeDays: 1,
    substitutes: ['LNC-209-WHT'],
    tags: ['linen-cotton', 'shirting', 'lightweight', 'gsm-138']
  },
  {
    sku: 'GZA-110-OXB',
    name: 'Giza 87 Oxford Formal Shirt Pack',
    category: 'Menswear Apparel',
    fabric: '100% Long-Staple Giza Cotton (2-ply 80s)',
    gsm: 145,
    widthOrSize: 'Sizes 38/40/42/44 Slim Fit (ratio 1:2:2:1)',
    color: 'Oxford Blue',
    unit: 'pieces',
    wholesalePrice: 690,
    moq: 24,
    stockQty: 144,
    leadTimeDays: 2,
    substitutes: ['GZA-112-OXB'],
    tags: ['giza', 'oxford', 'slim-fit', 'shirt', '38-44']
  },
  {
    sku: 'GZA-112-OXB',
    name: 'Giza 87 Oxford Regular Fit Shirt Pack',
    category: 'Menswear Apparel',
    fabric: '100% Long-Staple Giza Cotton (2-ply 80s)',
    gsm: 145,
    widthOrSize: 'Sizes 38/40/42/44 Regular Fit (ratio 1:2:2:1)',
    color: 'Oxford Blue',
    unit: 'pieces',
    wholesalePrice: 675,
    moq: 24,
    stockQty: 180,
    leadTimeDays: 2,
    substitutes: ['GZA-110-OXB'],
    tags: ['giza', 'oxford', 'regular-fit', 'shirt', '38-44']
  },
  {
    sku: 'TRS-318-CHR',
    name: 'Poly-Wool Stretch Chino Trouser Pack',
    category: 'Menswear Apparel',
    fabric: '68% Cotton / 29% Tencel / 3% Elastane Twill',
    gsm: 260,
    widthOrSize: 'Waist 30/32/34/36 Slim Tapered',
    color: 'Charcoal Slate',
    unit: 'pieces',
    wholesalePrice: 820,
    moq: 20,
    stockQty: 110,
    leadTimeDays: 2,
    substitutes: [],
    tags: ['trouser', 'charcoal', 'slim-fit', 'menswear']
  },
  {
    sku: 'RYN-601-TER',
    name: '40s Rayon Slub Tunic Fabric',
    category: 'Womenswear Yardage',
    fabric: '100% Spun Viscose Rayon Slub',
    gsm: 120,
    widthOrSize: '44 inch width',
    color: 'Terracotta Rust',
    unit: 'meters',
    wholesalePrice: 215,
    moq: 40,
    stockQty: 300,
    leadTimeDays: 1,
    substitutes: ['CMB-608-TER', 'TNC-614-TER'],
    tags: ['rayon', 'slub', 'terracotta', 'unwashed']
  },
  {
    sku: 'CMB-608-TER',
    name: 'Pre-Shrunk 60s Cambric Cotton Print-Ready',
    category: 'Womenswear Yardage',
    fabric: '100% Bio-Washed Pre-Shrunk 60s Cambric Cotton',
    gsm: 112,
    widthOrSize: '44 inch width',
    color: 'Terracotta Rust',
    unit: 'meters',
    wholesalePrice: 265,
    moq: 40,
    stockQty: 260,
    leadTimeDays: 2,
    substitutes: ['TNC-614-TER'],
    tags: ['cambric', 'cotton', 'pre-shrunk', 'terracotta']
  },
  {
    sku: 'TNC-614-TER',
    name: 'Tencel-Modal Soft Resort Kurti Pack',
    category: 'Womenswear Apparel',
    fabric: '65% Tencel Lyocell / 35% Modal (Pre-Shrunk)',
    gsm: 135,
    widthOrSize: 'Sizes XS/S/M/L/XL (ratio 1:2:2:2:1)',
    color: 'Terracotta & Sage Olive',
    unit: 'pieces',
    wholesalePrice: 540,
    moq: 24,
    stockQty: 96,
    leadTimeDays: 2,
    substitutes: ['CMB-608-TER'],
    tags: ['tencel', 'modal', 'pre-shrunk', 'kurti', 'xs-xl']
  }
];

export function findCatalogItem(skuOrQuery) {
  if (!skuOrQuery) return null;
  const normalized = String(skuOrQuery).trim().toUpperCase();
  const exact = CATALOG.find((item) => item.sku.toUpperCase() === normalized);
  if (exact) return exact;

  const lower = String(skuOrQuery).trim().toLowerCase();
  return (
    CATALOG.find(
      (item) =>
        item.name.toLowerCase().includes(lower) ||
        item.sku.toLowerCase().includes(lower) ||
        item.tags.some((t) => lower.includes(t))
    ) || null
  );
}

export function searchCatalog(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return CATALOG;
  const tokens = q.split(/\s+/).filter(Boolean);
  return CATALOG.filter((item) => {
    const haystack = [
      item.sku,
      item.name,
      item.category,
      item.fabric,
      item.color,
      item.widthOrSize,
      ...item.tags
    ]
      .join(' ')
      .toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}
