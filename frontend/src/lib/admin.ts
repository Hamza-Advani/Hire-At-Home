/**
 * Admin-only operations. The database enforces admin rights (RLS policies and
 * is_admin() checks inside functions); hiding the UI is only a convenience.
 */
import { breadcrumb } from './monitoring'
import { requireSupabase } from './supabase'
import type { ReportStatus, Role } from './types'

export type AccountStatus = 'active' | 'suspended'

export interface AdminUser {
  id: string
  email: string | null
  fullName: string | null
  role: Role
  status: AccountStatus
  statusReason: string | null
  createdAt: string
  bookingsCount: number
  reportsAgainst: number
}

interface AdminUserRow {
  id: string
  email: string | null
  full_name: string | null
  role: Role
  status: AccountStatus | null
  status_reason: string | null
  created_at: string
  bookings_count: number | string | null
  reports_against: number | string | null
}

export function mapAdminUserRow(u: AdminUserRow): AdminUser {
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    status: u.status ?? 'active',
    statusReason: u.status_reason,
    createdAt: u.created_at,
    bookingsCount: Number(u.bookings_count ?? 0),
    reportsAgainst: Number(u.reports_against ?? 0),
  }
}

export async function adminListUsers(): Promise<AdminUser[]> {
  const { data, error } = await (await requireSupabase()).rpc('admin_list_users')
  if (error) throw error
  return ((data ?? []) as AdminUserRow[]).map(mapAdminUserRow)
}

export async function adminSetUserStatus(userId: string, status: AccountStatus, reason: string): Promise<void> {
  breadcrumb('admin', `user -> ${status}`)
  const { error } = await (await requireSupabase()).rpc('admin_set_user_status', { p_user: userId, p_status: status, p_reason: reason })
  if (error) throw error
}

export async function adminWarnUser(userId: string, reason: string): Promise<void> {
  breadcrumb('admin', 'warn user')
  const { error } = await (await requireSupabase()).rpc('admin_warn_user', { p_user: userId, p_reason: reason })
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export interface AdminStats {
  usersTotal: number
  employers: number
  workers: number
  suspended: number
  newUsersToday: number
  bookingsTotal: number
  bookingsRequested: number
  bookingsCompleted: number
  bookingsThisWeek: number
  openReports: number
  reviewsToModerate: number
  reportsOver48h: number
  hiddenReviews: number
  bookingsPerDay: Array<{ day: string; count: number }>
}

export function mapAdminStats(s: Record<string, unknown>): AdminStats {
  const n = (k: string) => Number(s[k] ?? 0)
  const days = Array.isArray(s.bookings_per_day) ? (s.bookings_per_day as Array<{ day: string; count: number | string }>) : []
  return {
    usersTotal: n('users_total'),
    employers: n('employers'),
    workers: n('workers'),
    suspended: n('suspended'),
    newUsersToday: n('new_users_today'),
    bookingsTotal: n('bookings_total'),
    bookingsRequested: n('bookings_requested'),
    bookingsCompleted: n('bookings_completed'),
    bookingsThisWeek: n('bookings_this_week'),
    openReports: n('open_reports'),
    reviewsToModerate: n('reviews_to_moderate'),
    reportsOver48h: n('reports_over_48h'),
    hiddenReviews: n('hidden_reviews'),
    bookingsPerDay: days.map((d) => ({ day: String(d.day), count: Number(d.count) })),
  }
}

export async function adminGetStats(): Promise<AdminStats> {
  const { data, error } = await (await requireSupabase()).rpc('admin_stats')
  if (error) throw error
  return mapAdminStats((data ?? {}) as Record<string, unknown>)
}

/* ------------------------------------------------------------------ */
/* Reviews                                                             */
/* ------------------------------------------------------------------ */

export interface AdminReview {
  id: string
  bookingId: string | null
  rating: number
  comment: string | null
  status: 'published' | 'hidden'
  createdAt: string
  reviewerId: string | null
  reviewerName: string | null
  revieweeId: string
  revieweeName: string | null
}

const REVIEW_SELECT =
  'id, booking_id, rating, comment, status, created_at, reviewer_id, reviewee_id, ' +
  'reviewer:profiles!reviewer_id(full_name), reviewee:profiles!reviewee_id(full_name)'

interface AdminReviewRow {
  id: string
  booking_id: string | null
  rating: number
  comment: string | null
  status: 'published' | 'hidden' | null
  created_at: string
  reviewer_id: string | null
  reviewee_id: string
  reviewer: { full_name: string | null } | null
  reviewee: { full_name: string | null } | null
}

function mapAdminReview(r: AdminReviewRow): AdminReview {
  return {
    id: r.id,
    bookingId: r.booking_id,
    rating: r.rating,
    comment: r.comment,
    status: r.status ?? 'published',
    createdAt: r.created_at,
    reviewerId: r.reviewer_id,
    reviewerName: r.reviewer?.full_name ?? null,
    revieweeId: r.reviewee_id,
    revieweeName: r.reviewee?.full_name ?? null,
  }
}

/** Admins see every review (RLS). */
export async function adminListReviews(): Promise<AdminReview[]> {
  const { data, error } = await (await requireSupabase())
    .from('reviews')
    .select(REVIEW_SELECT)
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) throw error
  return ((data ?? []) as unknown as AdminReviewRow[]).map(mapAdminReview)
}

export async function adminGetReview(id: string): Promise<AdminReview | null> {
  const { data, error } = await (await requireSupabase()).from('reviews').select(REVIEW_SELECT).eq('id', id).maybeSingle()
  if (error) throw error
  return data ? mapAdminReview(data as unknown as AdminReviewRow) : null
}

export async function adminModerateReview(reviewId: string, action: 'approve' | 'hide', reason: string): Promise<void> {
  breadcrumb('admin', `review ${action}`)
  const { error } = await (await requireSupabase()).rpc('admin_moderate_review', { p_review: reviewId, p_action: action, p_reason: reason })
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* Activity log                                                        */
/* ------------------------------------------------------------------ */

export interface AuditEntry {
  id: number
  actorId: string | null
  actorName: string | null
  action: string
  targetType: string
  targetId: string
  reason: string | null
  createdAt: string
}

export async function adminListAuditLog(limit = 200): Promise<AuditEntry[]> {
  const { data, error } = await (await requireSupabase())
    .from('audit_logs')
    .select('id, actor_id, action, target_type, target_id, reason, created_at, actor:profiles!actor_id(full_name)')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (
    (data ?? []) as unknown as Array<{
      id: number
      actor_id: string | null
      action: string
      target_type: string
      target_id: string
      reason: string | null
      created_at: string
      actor: { full_name: string | null } | null
    }>
  ).map((r) => ({
    id: r.id,
    actorId: r.actor_id,
    actorName: r.actor?.full_name ?? null,
    action: r.action,
    targetType: r.target_type,
    targetId: r.target_id,
    reason: r.reason,
    createdAt: r.created_at,
  }))
}

/** "review_hide" -> "Hid review", for the activity log. */
export function describeAction(action: string): string {
  const known: Record<string, string> = {
    suspend: 'Suspended account',
    reactivate: 'Reactivated account',
    warn: 'Warned user',
    review_hide: 'Hid review',
    review_approve: 'Approved review',
    report_open: 'Reopened report',
    report_in_review: 'Started reviewing report',
    report_resolved: 'Resolved report',
    set_role_admin: 'Made admin',
    set_role_worker: 'Changed role to worker',
    set_role_employer: 'Changed role to employer',
    booking_cancelled: 'Cancelled booking',
    booking_completed: 'Marked booking completed',
  }
  return known[action] ?? action.replace(/_/g, ' ')
}

/** R-204 style label for a report. */
export function reportLabel(refNo: number | null, id: string): string {
  return refNo ? `R-${refNo}` : `R-${id.slice(0, 6)}`
}

export async function adminSetRole(userId: string, role: Role): Promise<void> {
  breadcrumb('admin', 'set role', { role })
  const { error } = await (await requireSupabase()).rpc('admin_set_role', { p_user: userId, p_role: role })
  if (error) throw error
}

export async function adminResolveComplaint(id: string, status: ReportStatus, note: string): Promise<void> {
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
