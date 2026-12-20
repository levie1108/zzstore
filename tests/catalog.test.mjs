import assert from 'node:assert/strict'
import test from 'node:test'
import { filterItems, formatPrice, parseItem } from '../src/catalog.ts'

test('use the Firestore document ID and trim fields without dropping a zero price', () => {
  const data = { id: 'stale', name: ' Rice ', category: ' Grains & Rice ', unit: ' kg ', price: 0 }
  assert.deepEqual(parseItem('rice', data), {
    id: 'rice', name: 'Rice', category: 'Grains & Rice', unit: 'kg', price: 0,
  })
})

test('read older price strings and supply missing display fields', () => {
  for (const price of ['1234.5', ' PHP 1,234.50 ', '\u20B11,234.50']) {
    assert.deepEqual(parseItem('rice', { name: 'Rice', price }), {
      id: 'rice', name: 'Rice', category: 'Others', unit: 'unit', price: 1234.5,
    })
  }
})

test('skip missing names and malformed prices instead of displaying an incorrect amount', () => {
  for (const name of [null, '   ', 12]) {
    assert.equal(parseItem('milk', { name, price: 20 }), null)
  }
  for (const price of [undefined, null, false, '', ' ', '1,2', '10kg', -1, '-1', NaN, Infinity]) {
    assert.equal(parseItem('milk', { name: 'Milk', price }), null)
  }
})

const items = [
  { id: 'a', name: 'Caf\u00e9 10', category: 'Coffee & Beverages', unit: 'sachet', price: 10 },
  { id: 'b', name: 'Juice', category: 'Soda & Juice', unit: 'pack', price: 5 },
  { id: 'd', name: 'Rice', category: 'Grains & Rice', unit: 'kg', price: 50 },
  { id: 'c', name: 'Caf\u00e9 2', category: 'Coffee & Beverages', unit: 'pack', price: 10 },
]

test('match all search terms across fields and combine with an exact category', () => {
  assert.deepEqual(filterItems(items, '  PACK   cafe bev ', '', 'name'), [items[3]])
  assert.deepEqual(filterItems(items, 'pack', 'Soda & Juice', 'name'), [items[1]])
  assert.deepEqual(filterItems(items, 'pack cafe', 'Soda & Juice', 'name'), [])
})

test('sort naturally by name, including price ties, without reordering the source', () => {
  const ids = sort => filterItems(items, ' ', '', sort).map(item => item.id)
  assert.deepEqual(ids('name'), ['c', 'a', 'b', 'd'])
  assert.deepEqual(ids('low'), ['b', 'c', 'a', 'd'])
  assert.deepEqual(ids('high'), ['d', 'c', 'a', 'b'])
  assert.deepEqual(items.map(item => item.id), ['a', 'b', 'd', 'c'])
})

test('display pesos with grouping and two decimal places', () => {
  assert.equal(formatPrice(1234.5), '\u20B11,234.50')
  assert.equal(formatPrice(0), '\u20B10.00')
})
