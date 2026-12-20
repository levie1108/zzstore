import { useState, useMemo, useEffect, useRef, type ReactNode } from 'react'
import { collection, onSnapshot, deleteDoc, doc } from 'firebase/firestore'
import { db } from './firebase'
import { filterItems, formatPrice, parseItem, type PriceItem } from './catalog'
import ItemEditor from './ItemEditor'
import './App.css'

const pageSize = 10
type Panel = { kind: 'login' } | { kind: 'edit', item: PriceItem | null } | { kind: 'delete', item: PriceItem }

function readPreference(key: string) {
  try { return localStorage.getItem(key) }
  catch { return null }
}

function Modal({ children, close }: { children: ReactNode, close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault()
    if (!ref.current?.querySelector('[aria-busy="true"]')) close()
  }}>{children}</dialog>
}

function Star({ active }: { active: boolean }) {
  return <svg viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} aria-hidden="true">
    <path d="m12 2 3.1 6.5 7.1 1-5.1 5 1.2 7-6.3-3.4-6.3 3.4 1.2-7-5.1-5 7.1-1Z" />
  </svg>
}

export default function App() {
  const [items, setItems] = useState<PriceItem[]>([])
  const [sync, setSync] = useState<'loading' | 'cached' | 'ready' | 'error'>('loading')
  const [skipped, setSkipped] = useState(0)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState('name')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(readPreference('zzstore-stars') ?? '[]')
      return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
    } catch { return [] }
  })
  const [large, setLarge] = useState(() => readPreference('zzstore-large-font') === 'true')
  const [owner, setOwner] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [page, setPage] = useState(1)
  const results = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.documentElement.classList.toggle('large-font', large)
    try {
      localStorage.setItem('zzstore-large-font', String(large))
      localStorage.setItem('zzstore-stars', JSON.stringify(favorites))
    } catch { /* Preferences still work for this session. */ }
  }, [large, favorites])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => onSnapshot(collection(db, 'prices'), { includeMetadataChanges: true }, snapshot => {
    const list = snapshot.docs.map(d => parseItem(d.id, d.data())).filter(item => item !== null)
    setItems(list)
    setSkipped(snapshot.size - list.length)
    setSync(snapshot.metadata.fromCache ? 'cached' : 'ready')
  }, () => setSync('error')), [])

  const categories = useMemo(() => [...new Set(items.map(item => item.category))].sort(), [items])
  const filtered = useMemo(() => filterItems(
    favoritesOnly ? items.filter(item => favorites.includes(item.id)) : items, search, category, sort
  ), [items, search, category, sort, favoritesOnly, favorites])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  // Forget a removed page so later additions cannot jump back to it.
  if (page > pages) setPage(pages)
  const current = Math.min(page, pages)
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize)
  const filteredView = !!(search || category || favoritesOnly)

  function reset() {
    setSearch('')
    setCategory('')
    setFavoritesOnly(false)
    setPage(1)
  }

  function goTo(next: number) {
    setPage(next)
    results.current?.focus({ preventScroll: true })
    results.current?.scrollIntoView({ block: 'start' })
  }

  function close() {
    setPanel(null)
    setError('')
  }

  function saved(message: string) {
    close()
    setNotice(message)
  }

  async function remove(item: PriceItem) {
    if (busy) return
    if (!navigator.onLine) return setError('Reconnect to delete this item.')
    setBusy(true)
    try {
      await deleteDoc(doc(db, 'prices', item.id))
      saved(item.name + ' deleted.')
    } catch {
      setError('Could not delete this item. Check your connection and access.')
    } finally { setBusy(false) }
  }

  return <>
    <header><div className="wrap bar">
      <div className="brand"><img src="/store.svg" alt="" width="40" height="40" />Z&amp;Z Store</div>
      <button aria-pressed={large} aria-label="Large text" title="Large text" onClick={() => setLarge(!large)}>Aa</button>
      <button onClick={() => owner ? setOwner(false) : setPanel({ kind: 'login' })}>{owner ? 'Sign out' : 'Owner login'}</button>
    </div></header>
    <main className="wrap">
      <div className="title">
        <h1>Price list</h1>
        {owner && <button className="primary" onClick={() => setPanel({ kind: 'edit', item: null })}>+ Add item</button>}
      </div>
      <div className="search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input ref={input} aria-label="Search items" placeholder="Search by item, category or unit" value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }} />
        {search && <button aria-label="Clear search" onClick={() => { setSearch(''); setPage(1); input.current?.focus() }}>&times;</button>}
      </div>
      <div className="filters">
        <select aria-label="Category" value={category} onChange={e => { setCategory(e.target.value); setPage(1) }}>
          <option value="">All categories</option>
          {category && !categories.includes(category) && <option>{category}</option>}
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
        <select aria-label="Sort items" value={sort} onChange={e => { setSort(e.target.value); setPage(1) }}>
          <option value="name">Name A to Z</option>
          <option value="low">Lowest price</option>
          <option value="high">Highest price</option>
        </select>
        <button aria-pressed={favoritesOnly} onClick={() => { setFavoritesOnly(!favoritesOnly); setPage(1) }}>
          <Star active={favoritesOnly}/> Favorites
        </button>
      </div>
      {sync === 'error' && <p role="alert" className="error">Could not refresh prices. <button onClick={() => location.reload()}>Retry</button></p>}
      {sync === 'cached' && <p role="status">{items.length ? 'Showing saved prices. Waiting for updates.' : 'Waiting for a connection...'}</p>}
      {owner && skipped > 0 && <p role="alert">Hidden records with missing names or invalid prices: {skipped}</p>}
      <div className="summary">
        <h2 ref={results} tabIndex={-1} aria-live="polite">{sync === 'loading' ? 'Loading prices...' :
          filtered.length + (filtered.length === 1 ? ' item' : ' items')}</h2>
        {filteredView && <button onClick={reset}>Show all</button>}
      </div>
      {visible.length > 0 ? <ul>
        {visible.map(item => {
          const starred = favorites.includes(item.id)
          return <li key={item.id}>
            <button className="star" aria-pressed={starred} aria-label={'Favorite ' + item.name}
              onClick={() => setFavorites(starred ? favorites.filter(id => id !== item.id) : [...favorites, item.id])}>
              <Star active={starred} />
            </button>
            <div><h3>{item.name}</h3><small>{item.category}</small></div>
            <div className="amount"><strong>{formatPrice(item.price)}</strong><small>per {item.unit}</small></div>
            {owner && <div className="tools">
              <button onClick={() => setPanel({ kind: 'edit', item })}>Edit</button>
              <button className="danger" onClick={() => setPanel({ kind: 'delete', item })}>Delete</button>
            </div>}
          </li>
        })}
      </ul> : sync === 'ready' && <section>
        {!items.length ? 'No prices listed yet.' : favoritesOnly && !search && !category ?
          'Tap the star beside an item to save it here on this device.' : 'No matches. Try another name or category.'}
      </section>}
      {pages > 1 && <nav aria-label="Price list pages">
        <button disabled={current === 1} onClick={() => goTo(current - 1)}>Previous</button>
        <span>{current} of {pages}</span>
        <button disabled={current === pages} onClick={() => goTo(current + 1)}>Next</button>
      </nav>}
      {notice && <div className="notice" role="status">{notice}</div>}
    </main>
    {panel && <Modal close={close}>
      {panel.kind === 'login' && <form onSubmit={e => {
        e.preventDefault()
        const pin = new FormData(e.currentTarget).get('pin')
        if (pin === '110820') {
          setOwner(true)
          close()
        } else setError('Incorrect PIN. Try again.')
      }}>
        <h2 id="dialog-title">Owner login</h2>
        <label>Owner PIN<input type="password" name="pin" inputMode="numeric" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="actions"><button type="button" onClick={close}>Cancel</button><button className="primary">Sign in</button></div>
      </form>}
      {panel.kind === 'edit' && <ItemEditor item={panel.item} onClose={close} onSaved={saved}/>}
      {panel.kind === 'delete' && <div aria-busy={busy}>
        <h2 id="dialog-title">Delete {panel.item.name}?</h2>
        <p>This permanently removes the item from the price list.</p>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="actions">
          <button disabled={busy} onClick={close}>Cancel</button>
          <button className="danger" disabled={busy} onClick={() => remove(panel.item)}>{busy ? 'Deleting...' : 'Delete'}</button>
        </div>
      </div>}
    </Modal>}
  </>
}
