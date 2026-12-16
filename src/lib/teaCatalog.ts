// The demo shop the preview chat talks to: a small tea catalog with a search that takes only the
// filters the visitor named. Made up data, prices in rupees.

export const TEA_TYPES = ['black', 'green', 'oolong', 'white', 'herbal', 'chai'] as const;
export type TeaType = (typeof TEA_TYPES)[number];

export const CAFFEINE = ['none', 'low', 'medium', 'high'] as const;
export type Caffeine = (typeof CAFFEINE)[number];

export interface Tea {
  slug: string;
  name: string;
  type: TeaType;
  caffeine: Caffeine;
  priceInr: number;
  grams: number;
  origin: string;
  notes: string[];
  brew: string;
  inStock: boolean;
}

export const TEAS: Tea[] = [
  { slug: 'assam-morning-gold', name: 'Assam Morning Gold', type: 'black', caffeine: 'high', priceInr: 420, grams: 100, origin: 'Assam', notes: ['malty', 'bold', 'honey'], brew: '95°C, 4 minutes, good with milk', inStock: true },
  { slug: 'darjeeling-first-flush', name: 'Darjeeling First Flush', type: 'black', caffeine: 'medium', priceInr: 780, grams: 50, origin: 'Darjeeling', notes: ['floral', 'muscatel', 'light'], brew: '90°C, 3 minutes, no milk', inStock: true },
  { slug: 'nilgiri-frost', name: 'Nilgiri Frost', type: 'black', caffeine: 'medium', priceInr: 360, grams: 100, origin: 'Nilgiris', notes: ['citrus', 'crisp', 'smooth'], brew: '95°C, 3 minutes, great iced', inStock: true },
  { slug: 'masala-chai-classic', name: 'Masala Chai Classic', type: 'chai', caffeine: 'high', priceInr: 340, grams: 150, origin: 'Assam and Kerala spices', notes: ['ginger', 'cardamom', 'clove'], brew: 'Simmer 5 minutes with milk and sugar', inStock: true },
  { slug: 'kashmiri-kahwa', name: 'Kashmiri Kahwa', type: 'green', caffeine: 'low', priceInr: 560, grams: 75, origin: 'Kashmir', notes: ['saffron', 'almond', 'cinnamon'], brew: '85°C, 3 minutes, add almonds', inStock: true },
  { slug: 'sencha-spring', name: 'Sencha Spring', type: 'green', caffeine: 'medium', priceInr: 690, grams: 50, origin: 'Shizuoka, Japan', notes: ['grassy', 'umami', 'fresh'], brew: '75°C, 1 minute', inStock: false },
  { slug: 'jasmine-pearls', name: 'Jasmine Pearls', type: 'green', caffeine: 'low', priceInr: 850, grams: 50, origin: 'Fujian, China', notes: ['jasmine', 'sweet', 'soft'], brew: '80°C, 2 minutes, steeps 3 times', inStock: true },
  { slug: 'milk-oolong', name: 'Milk Oolong', type: 'oolong', caffeine: 'medium', priceInr: 720, grams: 50, origin: 'Taiwan', notes: ['creamy', 'buttery', 'orchid'], brew: '90°C, 2 minutes, steeps 4 times', inStock: true },
  { slug: 'silver-needle', name: 'Silver Needle', type: 'white', caffeine: 'low', priceInr: 990, grams: 30, origin: 'Darjeeling', notes: ['delicate', 'melon', 'hay'], brew: '80°C, 4 minutes', inStock: true },
  { slug: 'chamomile-calm', name: 'Chamomile Calm', type: 'herbal', caffeine: 'none', priceInr: 290, grams: 50, origin: 'Egypt', notes: ['apple', 'honey', 'calm'], brew: '100°C, 5 minutes, before bed', inStock: true },
  { slug: 'tulsi-ginger', name: 'Tulsi Ginger', type: 'herbal', caffeine: 'none', priceInr: 260, grams: 75, origin: 'Uttarakhand', notes: ['spicy', 'warming', 'herbal'], brew: '100°C, 5 minutes, good for a cold day', inStock: true },
  { slug: 'mint-lemongrass', name: 'Mint Lemongrass', type: 'herbal', caffeine: 'none', priceInr: 240, grams: 50, origin: 'Kerala', notes: ['cooling', 'citrus', 'fresh'], brew: '100°C, 4 minutes, nice iced', inStock: true },
];

export interface TeaSearch {
  query?: string;
  type?: TeaType;
  caffeine?: Caffeine;
  maxPriceInr?: number;
  inStockOnly?: boolean;
  limit?: number;
}

export function productUrl(slug: string): string {
  return `/shop/${slug}`;
}

// What a search result shows the model: enough to recommend, plus the slug for get_tea.
export function summary(tea: Tea) {
  return {
    slug: tea.slug, name: tea.name, type: tea.type, caffeine: tea.caffeine,
    priceInr: tea.priceInr, grams: tea.grams, notes: tea.notes, inStock: tea.inStock, url: productUrl(tea.slug),
  };
}

export function searchTeas(search: TeaSearch) {
  const words = (search.query ?? '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const limit = Math.min(Math.max(search.limit ?? 6, 1), 12);
  return TEAS
    .filter((t) => !search.type || t.type === search.type)
    .filter((t) => !search.caffeine || t.caffeine === search.caffeine)
    .filter((t) => search.maxPriceInr === undefined || t.priceInr <= search.maxPriceInr)
    .filter((t) => !search.inStockOnly || t.inStock)
    .map((t) => {
      const hay = [t.name, t.type, t.origin, ...t.notes, t.brew].join(' ').toLowerCase();
      return { t, score: words.length ? words.filter((w) => hay.includes(w)).length : 1 };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.t.priceInr - b.t.priceInr)
    .slice(0, limit)
    .map(({ t }) => summary(t));
}

export function getTea(slug: string): Tea | undefined {
  return TEAS.find((t) => t.slug === slug);
}
