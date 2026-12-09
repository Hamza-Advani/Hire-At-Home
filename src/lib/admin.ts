/**
 * Admin-only operations. The database enforces admin rights (RLS policies and
 * is_admin() checks inside functions); hiding the UI is only a convenience.
 */
import { breadcrumb } from './monitoring'
import { requireSupabase } from './supabase'
import type { Role } from './types'

export interface AdminUser {
  id: string
  email: string | null
  fullName: string | null
  role: Role
  createdAt: string
}

export async function adminListUsers(): Promise<AdminUser[]> {
  const { data, error } = await (await requireSupabase()).rpc('admin_list_users')
  if (error) throw error
  return ((data ?? []) as Array<{ id: string; email: string | null; full_name: string | null; role: Role; created_at: string }>).map(
    (u) => ({ id: u.id, email: u.email, fullName: u.full_name, role: u.role, createdAt: u.created_at }),
  )
}

export async function adminSetRole(userId: string, role: Role): Promise<void> {
  breadcrumb('admin', 'set role', { role })
  const { error } = await (await requireSupabase()).rpc('admin_set_role', { p_user: userId, p_role: role })
  if (error) throw error
}

export async function adminResolveComplaint(id: string, status: 'open' | 'resolved', note: string): Promise<void> {
  breadcrumb('admin', `complaint -> ${status}`)
  const { error } = await (await requireSupabase()).rpc('admin_resolve_complaint', {
    p_id: id,
    p_status: status,
    p_note: note,
  })
  if (error) throw error
}

export async function adminAddArea(a: { name: string; zone: string; lat: number; lng: number }): Promise<void> {
  const { error } = await (await requireSupabase()).from('areas').insert({ name: a.name.trim(), zone: a.zone, lat: a.lat, lng: a.lng })
  if (error) throw error
}

export async function adminDeleteArea(id: number): Promise<void> {
  const { error } = await (await requireSupabase()).from('areas').delete().eq('id', id)
  if (error) throw error
}

export async function adminAddService(s: { name: string; slug: string; description: string }): Promise<void> {
  const { error } = await (await requireSupabase())
    .from('services')
    .insert({ name: s.name.trim(), slug: s.slug, description: s.description.trim() || null })
  if (error) throw error
}

export async function adminDeleteService(id: number): Promise<void> {
  const { error } = await (await requireSupabase()).from('services').delete().eq('id', id)
  if (error) throw error
}

/** "Ghar ka kaam" -> "ghar-ka-kaam" */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}
