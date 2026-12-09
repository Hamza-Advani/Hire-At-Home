import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { StatusBadge } from '../components/dashboard/BookingCard'
import { Alert, EmptyState, Loading, SampleBadge } from '../components/Status'
import { ZONES } from '../data/areas'
import { listAllBookings, listComplaints } from '../lib/account'
import {
  adminAddArea,
  adminAddService,
  adminDeleteArea,
  adminDeleteService,
  adminListUsers,
  adminResolveComplaint,
  adminSetRole,
  slugify,
} from '../lib/admin'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { usePageMeta } from '../lib/seo'
import type { Complaint, Role } from '../lib/types'
import { useAsync } from '../lib/useAsync'
import { invalidateReferenceData, useReferenceData } from '../lib/useReferenceData'
import { hasErrors, validateArea, type AreaInput, type FieldErrors } from '../lib/validation'
import { groupAreasByZone } from '../lib/zones'

const TABS = ['Complaints', 'Areas', 'Services', 'Users', 'Bookings'] as const
type Tab = (typeof TABS)[number]

function ComplaintRow({ c, onChanged }: { c: Complaint; onChanged: () => void }) {
  const [note, setNote] = useState(c.adminNote ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function setStatus(status: 'open' | 'resolved') {
    setBusy(true)
    setError(null)
    try {
      await adminResolveComplaint(c.id, status, note)
      onChanged()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className="card stack">
      <div className="worker-card-head">
        <h3>{c.subject}</h3>
        <span className={`badge ${c.status === 'resolved' ? 'badge-available' : 'badge-status-requested'}`}>
          {c.status === 'resolved' ? 'Resolved' : 'Open'}
        </span>
      </div>
      <p>{c.message}</p>
      <p className="small muted">
        Reported {new Date(c.createdAt).toLocaleString('en-PK')} · reporter {c.reporterId.slice(0, 8)}
        {c.bookingId && ` · booking ${c.bookingId.slice(0, 8)}`}
      </p>
      {error && <Alert kind="error">{error}</Alert>}
      <div className="field">
        <label htmlFor={`note-${c.id}`}>Note to reporter</label>
        <textarea id={`note-${c.id}`} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="btn-row">
        {c.status === 'open' ? (
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => setStatus('resolved')}>
            Mark resolved
          </button>
        ) : (
          <button type="button" className="btn btn-small btn-secondary" disabled={busy} onClick={() => setStatus('open')}>
            Reopen
          </button>
        )}
      </div>
    </li>
  )
}

function ComplaintsTab() {
  const { data, loading, error, reload } = useAsync(listComplaints, [])
  const [show, setShow] = useState<'open' | 'all'>('open')
  if (loading) return <Loading />
  if (error) return <Alert kind="error">{error}</Alert>
  const list = (data ?? []).filter((c) => show === 'all' || c.status === 'open')
  return (
    <div className="stack">
      <label className="checkbox">
        <input type="checkbox" checked={show === 'all'} onChange={(e) => setShow(e.target.checked ? 'all' : 'open')} />
        Show resolved complaints too
      </label>
      {list.length === 0 ? (
        <EmptyState title="No open complaints." />
      ) : (
        <ul className="plain-list stack">
          {list.map((c) => (
            <ComplaintRow key={c.id} c={c} onChanged={reload} />
          ))}
        </ul>
      )}
    </div>
  )
}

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

function UsersTab() {
  const { profile } = useAuth()
  const { data, loading, error, reload } = useAsync(adminListUsers, [])
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [query, setQuery] = useState('')
  if (loading) return <Loading />
  if (error) return <Alert kind="error">{error}</Alert>

  async function change(id: string, role: Role) {
    setMsg(null)
    try {
      await adminSetRole(id, role)
      setMsg({ kind: 'success', text: 'Role updated.' })
      reload()
    } catch (err) {
      setMsg({ kind: 'error', text: friendlyError(err) })
    }
  }

  const q = query.trim().toLowerCase()
  const users = (data ?? []).filter((u) => !q || (u.email ?? '').toLowerCase().includes(q) || (u.fullName ?? '').toLowerCase().includes(q))
  return (
    <div className="stack">
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="field">
        <label htmlFor="u-search">Search users</label>
        <input id="u-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="table-wrap">
        <table>
          <caption className="visually-hidden">Users and roles</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Joined</th>
              <th scope="col">Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.fullName ?? '(no name)'}</td>
                <td>{u.email}</td>
                <td>{new Date(u.createdAt).toLocaleDateString('en-PK')}</td>
                <td>
                  <label className="visually-hidden" htmlFor={`role-${u.id}`}>
                    Role for {u.email}
                  </label>
                  <select id={`role-${u.id}`} value={u.role} disabled={u.id === profile?.id} onChange={(e) => change(u.id, e.target.value as Role)}>
                    <option value="employer">Employer</option>
                    <option value="worker">Worker</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function BookingsTab() {
  const { data, loading, error } = useAsync(listAllBookings, [])
  if (loading) return <Loading />
  if (error) return <Alert kind="error">{error}</Alert>
  if (!data?.length) return <EmptyState title="No bookings yet." />
  return (
    <div className="table-wrap">
      <table>
        <caption className="visually-hidden">All bookings</caption>
        <thead>
          <tr>
            <th scope="col">Created</th>
            <th scope="col">Employer</th>
            <th scope="col">Worker</th>
            <th scope="col">Scheduled</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {data.map((b) => (
            <tr key={b.id}>
              <td>{new Date(b.createdAt).toLocaleDateString('en-PK')}</td>
              <td>{b.employerName ?? b.employerId.slice(0, 8)}</td>
              <td>{b.workerName ?? b.workerId.slice(0, 8)}</td>
              <td>{b.scheduledFor ? new Date(b.scheduledFor).toLocaleString('en-PK') : '-'}</td>
              <td>
                <StatusBadge status={b.status} /> {b.isSample && <SampleBadge />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function AdminPage() {
  usePageMeta({ title: 'Admin panel', description: 'HireAtHome administration.', path: '/admin', noIndex: true })
  const [tab, setTab] = useState<Tab>('Complaints')

  // Arrow-key navigation between tabs (WAI-ARIA tabs pattern).
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = TABS.indexOf(tab)
    let next: number | null = null
    if (e.key === 'ArrowRight') next = (i + 1) % TABS.length
    if (e.key === 'ArrowLeft') next = (i - 1 + TABS.length) % TABS.length
    if (e.key === 'Home') next = 0
    if (e.key === 'End') next = TABS.length - 1
    if (next === null) return
    e.preventDefault()
    setTab(TABS[next])
    document.getElementById(`tab-${TABS[next]}`)?.focus()
  }

  return (
    <div className="page container">
      <h1>Admin panel</h1>
      <div className="tabs" role="tablist" aria-label="Admin sections" onKeyDown={onKeyDown}>
        {TABS.map((t) => (
          <button
            key={t}
            id={`tab-${t}`}
            type="button"
            role="tab"
            aria-selected={tab === t}
            aria-controls={`panel-${t}`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
        {tab === 'Complaints' && <ComplaintsTab />}
        {tab === 'Areas' && <AreasTab />}
        {tab === 'Services' && <ServicesTab />}
        {tab === 'Users' && <UsersTab />}
        {tab === 'Bookings' && <BookingsTab />}
      </div>
    </div>
  )
}
