export interface PriceItem {
  id: string
  name: string
  category: string
  price: number
  unit: string
}

export const categories = [
  'Canned Goods',
  'Coffee & Beverages',
  'Condiments & Cooking Oil',
  'Crackers & Snacks',
  'Dairy & Milk',
  'Grains & Rice',
  'Laundry & Cleaning',
  'Noodles & Instant Meals',
  'Personal Care',
  'Soda & Juice',
  'Tobacco & Alcohol',
  'Others',
]

const peso = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
export const formatPrice = (price: number) => peso.format(price)

function clean(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function parseItem(id: string, data: Record<string, unknown>): PriceItem | null {
  const name = clean(data.name)
  let price = data.price
  if (typeof price === 'string') {
    // Older entries may contain a formatted peso amount. Check grouping before removing commas.
    const amount = price.trim().replace(/^(?:₱|PHP)\s*/i, '')
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(amount)) return null
    price = Number(amount.replaceAll(',', ''))
  }
  if (!name || typeof price !== 'number' || !Number.isFinite(price) || price < 0) return null

  return {
    id,
    name,
    price,
    category: clean(data.category) || 'Others',
    unit: clean(data.unit) || 'unit',
  }
}

const byName = new Intl.Collator('en-PH', { sensitivity: 'base', numeric: true })

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function filterItems(items: PriceItem[], search: string, category: string, sort: string) {
  const terms = normalize(search).split(/\s+/).filter(Boolean)
  return items.filter(item => {
    if (category && item.category !== category) return false
    if (!terms.length) return true
    const text = normalize([item.name, item.category, item.unit].join(' '))
    return terms.every(term => text.includes(term))
  }).sort((a, b) => {
    if (sort === 'low' && a.price !== b.price) return a.price - b.price
    if (sort === 'high' && a.price !== b.price) return b.price - a.price
    return byName.compare(a.name, b.name)
  })
}
