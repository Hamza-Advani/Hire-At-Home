import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Alert } from '../../components/Status'
import { ZONES } from '../../data/areas'
import { CategoryIcon } from '../../components/ui'
import {
  adminAddArea,
  adminAddService,
  adminDeleteArea,
  adminDeleteService,
  adminUpdateService,
  ICON_KEYS,
  slugify,
} from '../../lib/admin'
import type { ServiceRef } from '../../lib/types'
import { useAuth } from '../../lib/auth'
import { friendlyError } from '../../lib/errors'
import { invalidateReferenceData, useReferenceData } from '../../lib/useReferenceData'
import { hasErrors, validateArea, type AreaInput, type FieldErrors } from '../../lib/validation'
import { groupAreasByZone } from '../../lib/zones'

function AreasTab() {
  const { areas } = useReferenceData()
  const [form, setForm] = useState<AreaInput>({ name: '', zone: '', lat: '', lng: '' })
  const [errors, setErrors] = useState<FieldErrors<keyof AreaInput>>({})
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    const errs = validateArea(form, ZONES)
    setErrors(errs)
    if (hasErrors(errs)) return
    try {
      await adminAddArea({ name: form.name, zone: form.zone, lat: Number(form.lat), lng: Number(form.lng) })
      invalidateReferenceData()
      setMsg({ kind: 'success', text: `Added ${form.name}. Reload to see it in lists.` })
      setForm({ name: '', zone: '', lat: '', lng: '' })
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    }
  }

  async function remove(id: number, name: string) {
    if (!window.confirm(`Delete ${name}? Workers in this area will need to pick a new one.`)) return
    try {
      await adminDeleteArea(id)
      invalidateReferenceData()
      setMsg({ kind: 'success', text: `Deleted ${name}. Reload to update lists.` })
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    }
  }

  return (
    <div className="stack">
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <form className="card" onSubmit={add} noValidate aria-label="Add area">
        <h2>Add an area</h2>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="a-name">Name</label>
            <input id="a-name" type="text" maxLength={60} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-invalid={!!errors.name} />
            {errors.name && <span className="error">{errors.name}</span>}
          </div>
          <div className="field">
            <label htmlFor="a-zone">Zone</label>
            <select id="a-zone" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} aria-invalid={!!errors.zone}>
              <option value="">Choose…</option>
              {ZONES.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
            {errors.zone && <span className="error">{errors.zone}</span>}
          </div>
          <div className="field">
            <label htmlFor="a-lat">Latitude</label>
            <input id="a-lat" type="text" inputMode="decimal" placeholder="24.8607" value={form.lat} onChange={(e) => setForm({ ...form, lat: e.target.value })} aria-invalid={!!errors.lat} />
            {errors.lat && <span className="error">{errors.lat}</span>}
          </div>
          <div className="field">
            <label htmlFor="a-lng">Longitude</label>
            <input id="a-lng" type="text" inputMode="decimal" placeholder="67.0011" value={form.lng} onChange={(e) => setForm({ ...form, lng: e.target.value })} aria-invalid={!!errors.lng} />
            {errors.lng && <span className="error">{errors.lng}</span>}
          </div>
        </div>
        <button type="submit" className="btn btn-small">Add area</button>
      </form>
      {groupAreasByZone(areas).map((g) => (
        <section key={g.zone}>
          <h3>
            {g.zone} ({g.areas.length})
          </h3>
          <ul className="admin-list">
            {g.areas.map((a) => (
              <li key={a.id}>
                <span>{a.name}</span>
                <button type="button" className="btn btn-small btn-secondary" onClick={() => remove(a.id, a.name)} aria-label={`Delete ${a.name}`}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** One editable category: name, icon, shown or hidden, and position. Saved changes are logged by a trigger. */
function CategoryRow({
  service,
  onSaved,
  onError,
  onDelete,
}: {
  service: ServiceRef
  onSaved: (text: string) => void
  onError: (text: string) => void
  onDelete: () => void
}) {
  const [name, setName] = useState(service.name)
  const [iconKey, setIconKey] = useState(service.iconKey ?? 'wrench')
  const [isActive, setIsActive] = useState(service.isActive !== false)
  const [sortOrder, setSortOrder] = useState(String(service.sortOrder ?? 100))
  const [busy, setBusy] = useState(false)
  const id = `cat-${service.id}`
  const changed =
    name.trim() !== service.name ||
    iconKey !== (service.iconKey ?? 'wrench') ||
    isActive !== (service.isActive !== false) ||
    Number(sortOrder) !== (service.sortOrder ?? 100)

  async function save(e: FormEvent) {
    e.preventDefault()
    const order = Number(sortOrder)
    if (name.trim().length < 2 || name.trim().length > 40) return onError('Category name must be 2 to 40 characters.')
    if (!Number.isInteger(order) || order < 0 || order > 999) return onError('Order must be a whole number from 0 to 999.')
    setBusy(true)
    try {
      await adminUpdateService(service.id, { name, iconKey, isActive, sortOrder: order })
      invalidateReferenceData()
      onSaved(`Saved ${name.trim()}.`)
    } catch (err) {
      onError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li>
      <form className="category-row" onSubmit={save} aria-label={`Edit ${service.name}`} data-testid="category-row">
        <span className="icon-tile">
          <CategoryIcon iconKey={iconKey} />
        </span>
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-icon`}>Icon</label>
          <select id={`${id}-icon`} value={iconKey} onChange={(e) => setIconKey(e.target.value)}>
            {ICON_KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-order`}>Order</label>
          <input
            id={`${id}-order`}
            type="number"
            min={0}
            max={999}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Shown
        </label>
        <span className="btn-row">
          <button type="submit" className="btn btn-small" disabled={busy || !changed}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="btn btn-small btn-decline" onClick={onDelete} aria-label={`Delete ${service.name}`}>
            Delete
          </button>
        </span>
      </form>
    </li>
  )
}

function ServicesTab() {
  const { services } = useReferenceData()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  async function add(e: FormEvent) {
    e.preventDefault()
    const slug = slugify(name)
    if (name.trim().length < 2 || name.trim().length > 40 || !slug) {
      setMsg({ kind: 'error', text: 'Service name must be 2 to 40 characters.' })
      return
    }
    try {
      await adminAddService({ name, slug, description })
      invalidateReferenceData()
      setMsg({ kind: 'success', text: `Added ${name}. Reload to see it in lists.` })
      setName('')
      setDescription('')
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    }
  }

  async function remove(id: number, label: string) {
    if (!window.confirm(`Delete the service "${label}"?`)) return
    try {
      await adminDeleteService(id)
      invalidateReferenceData()
      setMsg({ kind: 'success', text: `Deleted ${label}. Reload to update lists.` })
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    }
  }

  return (
    <div className="stack">
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <form className="card" onSubmit={add} noValidate aria-label="Add service">
        <h2>Add a service</h2>
        <div className="field">
          <label htmlFor="s-name-new">Name</label>
          <input id="s-name-new" type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="s-desc-new">Short description</label>
          <input id="s-desc-new" type="text" maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-small">Add service</button>
      </form>
      <p className="small muted">
        Hidden categories stay on existing profiles and bookings but are not offered in search or on the home page.
      </p>
      <ul className="plain-list stack-sm">
        {services.map((s) => (
          <CategoryRow
            key={`${s.id}-${s.name}-${s.iconKey}-${s.isActive}-${s.sortOrder}`}
            service={s}
            onSaved={(text) => setMsg({ kind: 'success', text })}
            onError={(text) => setMsg({ kind: 'error', text })}
            onDelete={() => remove(s.id, s.name)}
          />
        ))}
      </ul>
    </div>
  )
}

export default function AdminSettings() {
  const { session, profile, signOut } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="stack-lg">
      <h1>Categories and areas</h1>
      <section className="card stack" aria-labelledby="me-h">
        <h2 id="me-h">Your admin account</h2>
        <dl className="kv">
          <div>
            <dt>Name</dt>
            <dd>{profile?.fullName ?? '(no name)'}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{session?.user.email ?? '-'}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>Admin. Granted by another admin or the seed script, never by sign-up.</dd>
          </div>
        </dl>
        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={async () => {
              await signOut()
              navigate('/')
            }}
          >
            Sign out
          </button>
        </div>
      </section>
      <section aria-labelledby="services-h" className="stack">
        <h2 id="services-h">Categories</h2>
        <ServicesTab />
      </section>
      <section aria-labelledby="areas-h" className="stack">
        <h2 id="areas-h">Areas</h2>
        <AreasTab />
      </section>
    </div>
  )
}
