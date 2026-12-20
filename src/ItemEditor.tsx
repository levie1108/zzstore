import { useState, type FormEvent } from 'react'
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore'
import { categories, type PriceItem } from './catalog'
import { db } from './firebase'

interface EditorProps {
  item: PriceItem | null
  onClose: () => void
  onSaved: (message: string) => void
}

export default function ItemEditor({ item, onClose, onSaved }: EditorProps) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const options = new Set<string>(categories)
  if (item?.category) options.add(item.category)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const category = String(form.get('category') ?? '').trim()
    const unit = String(form.get('unit') ?? '').trim()
    const rawPrice = String(form.get('price') ?? '').trim()
    const price = Number(rawPrice)

    if (!name || !category || !unit) {
      setError('Enter an item name and unit, then choose a category.')
      return
    }
    if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(rawPrice) || !Number.isSafeInteger(Math.round(price * 100))) {
      setError('Enter a price of ₱0 or more with up to two decimal places.')
      return
    }
    if (!navigator.onLine) {
      setError('You’re offline. Reconnect and save again.')
      return
    }

    setSaving(true)
    setError('')
    const data = { name, category, price, unit }
    try {
      if (item) {
        await updateDoc(doc(db, 'prices', item.id), data)
      } else {
        await addDoc(collection(db, 'prices'), data)
      }
    } catch (err) {
      setSaving(false)
      const code = err instanceof Error && 'code' in err ? err.code : ''
      if (code === 'not-found') setError('This item was removed. Close the form and check the list.')
      else if (code === 'permission-denied') setError('You don’t have permission to save changes.')
      else setError('Couldn’t save this item. Check your connection and try again.')
      return
    }
    onSaved(item ? `${name} updated.` : `${name} added.`)
  }

  return (
    <form className="editor" onSubmit={save} aria-busy={saving}>
      <h2 id="dialog-title">{item ? 'Edit item' : 'Add item'}</h2>
      <div className="fields">
        <label>
          Item name
          <input name="name" defaultValue={item?.name} placeholder="Corned beef" required disabled={saving} />
        </label>
        <label>
          Category
          <select name="category" defaultValue={item?.category ?? ''} required disabled={saving}>
            <option value="" disabled>Choose a category</option>
            {Array.from(options, category => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label>
          Price (₱)
          <input name="price" type="number" min="0" step="0.01" inputMode="decimal"
            defaultValue={item?.price} placeholder="0.00" required disabled={saving} />
        </label>
        <label>
          Unit
          <input name="unit" defaultValue={item?.unit} placeholder="Can, pack, kg" required disabled={saving} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Saving…' : item ? 'Save changes' : 'Add item'}
        </button>
      </div>
    </form>
  )
}
