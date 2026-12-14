import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Alert } from '../../components/Status'
import { ZONES } from '../../data/areas'
import { adminAddArea, adminAddService, adminDeleteArea, adminDeleteService, slugify } from '../../lib/admin'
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
      <ul className="admin-list">
        {services.map((s) => (
          <li key={s.id}>
            <span>
              <strong>{s.name}</strong> <span className="muted small">/{s.slug}</span>
            </span>
            <button type="button" className="btn btn-small btn-secondary" onClick={() => remove(s.id, s.name)} aria-label={`Delete ${s.name}`}>
              Delete
            </button>
          </li>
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
      <h1>Settings</h1>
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
        <h2 id="services-h">Service categories</h2>
        <ServicesTab />
      </section>
      <section aria-labelledby="areas-h" className="stack">
        <h2 id="areas-h">Areas</h2>
        <AreasTab />
      </section>
    </div>
  )
}
