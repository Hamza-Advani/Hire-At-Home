import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { adminListUsers, adminSetRole, adminSetUserStatus, adminWarnUser, type AdminUser } from '../../lib/admin'
import { useAuth } from '../../lib/auth'
import { friendlyError } from '../../lib/errors'
import type { Role } from '../../lib/types'
import { useAsync } from '../../lib/useAsync'
import { ErrorPanel, fmtDate, Notice, ReasonActions, SkeletonRows, type ReasonAction } from './shared'

const ROLE_LABEL: Record<Role, string> = { employer: 'Employer', worker: 'Worker', admin: 'Admin' }

function UserDetail({ user, isMe, onChanged }: { user: AdminUser; isMe: boolean; onChanged: (m: { kind: 'success' | 'error'; text: string }) => void }) {
  const [busy, setBusy] = useState(false)
  async function changeRole(role: Role) {
    if (role === user.role) return
    if (!window.confirm(`Change ${user.fullName ?? user.email} to ${ROLE_LABEL[role]}?`)) return
    setBusy(true)
    try {
      await adminSetRole(user.id, role)
      onChanged({ kind: 'success', text: `Role changed to ${ROLE_LABEL[role]}.` })
    } catch (err) {
      onChanged({ kind: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  const actions: ReasonAction[] = [
    user.status === 'suspended'
      ? { key: 'reactivate', label: 'Reactivate account', run: (r) => adminSetUserStatus(user.id, 'active', r) }
      : { key: 'suspend', label: 'Suspend account', kind: 'danger', run: (r) => adminSetUserStatus(user.id, 'suspended', r) },
    { key: 'warn', label: 'Warn user', kind: 'secondary', run: (r) => adminWarnUser(user.id, r) },
  ]

  return (
    <aside className="detail-panel" aria-labelledby="user-detail-h" data-testid="user-detail">
      <h2 id="user-detail-h">{user.fullName ?? '(no name)'}</h2>
      <dl className="kv">
        <div>
          <dt>Email</dt>
          <dd>{user.email ?? '-'}</dd>
        </div>
        <div>
          <dt>Joined</dt>
          <dd>{fmtDate(user.createdAt)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <span className={user.status === 'suspended' ? 'pill pill-danger' : 'pill pill-teal'}>{user.status === 'suspended' ? 'Suspended' : 'Active'}</span>
            {user.statusReason && <span className="small muted block">Reason: {user.statusReason}</span>}
          </dd>
        </div>
        <div>
          <dt>Bookings</dt>
          <dd>{user.bookingsCount}</dd>
        </div>
        <div>
          <dt>Reports against</dt>
          <dd>{user.reportsAgainst}</dd>
        </div>
      </dl>
      {user.role === 'worker' && (
        <p>
          <Link to={`/workers/${user.id}`}>View public worker profile</Link>
        </p>
      )}
      <div className="field">
        <label htmlFor="role-select">Role</label>
        <select id="role-select" value={user.role} disabled={busy || isMe} onChange={(e) => changeRole(e.target.value as Role)}>
          <option value="employer">Employer</option>
          <option value="worker">Worker</option>
          <option value="admin">Admin</option>
        </select>
        {isMe && <span className="small muted">You cannot change your own role or status.</span>}
      </div>
      {!isMe && <ReasonActions actions={actions} onDone={(text) => onChanged({ kind: 'success', text })} />}
    </aside>
  )
}

export default function AdminUsers() {
  const { profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const role = (['employer', 'worker', 'admin'].includes(params.get('role') ?? '') ? params.get('role') : '') as Role | ''
  const status = (['active', 'suspended'].includes(params.get('status') ?? '') ? params.get('status') : '') as '' | 'active' | 'suspended'
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const { data, loading, error, reload } = useAsync(adminListUsers, [])

  function setFilter(key: 'role' | 'status', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  const q = query.trim().toLowerCase()
  const users = (data ?? []).filter(
    (u) =>
      (!role || u.role === role) &&
      (!status || u.status === status) &&
      (!q || (u.email ?? '').toLowerCase().includes(q) || (u.fullName ?? '').toLowerCase().includes(q)),
  )
  const current = data?.find((u) => u.id === selected) ?? null

  return (
    <div className="stack-lg">
      <h1>Users</h1>
      <div className="filter-row">
        <div className="field">
          <label htmlFor="u-search">Search by name or email</label>
          <input id="u-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="u-role">Role</label>
          <select id="u-role" value={role} onChange={(e) => setFilter('role', e.target.value)}>
            <option value="">All roles</option>
            <option value="employer">Employers</option>
            <option value="worker">Workers</option>
            <option value="admin">Admins</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="u-status">Status</label>
          <select id="u-status" value={status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>
      </div>
      <Notice message={msg} />
      {loading && <SkeletonRows rows={4} />}
      {error && <ErrorPanel message={error} onRetry={reload} />}
      {data && (
        <div className="split split-detail">
          <div>
            <p className="small muted" aria-live="polite">
              {users.length} of {data.length} users
            </p>
            {users.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">No users match</p>
                <p className="muted">Clear the search or filters.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <caption className="visually-hidden">Users</caption>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Email</th>
                      <th scope="col">Role</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} aria-selected={u.id === selected}>
                        <td>
                          <button type="button" className="link-button" onClick={() => setSelected(u.id)}>
                            {u.fullName ?? '(no name)'}
                          </button>
                        </td>
                        <td>{u.email}</td>
                        <td>{ROLE_LABEL[u.role]}</td>
                        <td>
                          <span className={u.status === 'suspended' ? 'pill pill-danger' : 'pill pill-mist'}>{u.status === 'suspended' ? 'Suspended' : 'Active'}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {current && (
            <UserDetail
              key={current.id + current.status + current.role}
              user={current}
              isMe={current.id === profile?.id}
              onChanged={(m) => {
                setMsg(m)
                reload()
              }}
            />
          )}
        </div>
      )}
    </div>
  )
}
