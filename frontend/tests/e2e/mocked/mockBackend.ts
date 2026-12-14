import type { Page, Route } from '@playwright/test'

/**
 * A tiny in-memory stand-in for Supabase's REST API, used only by the specs
 * in this folder against the build served on :4174 (see playwright.config.ts).
 * It answers the requests the app makes and records the RPC calls, so tests can
 * assert that the UI sends the right action with the right arguments.
 * Authorization itself is tested against real Postgres in backend/tests/db.
 */
export const MOCK_URL = 'http://localhost:4174'
const STORAGE_KEY = 'sb-mock-auth-token'

export interface MockUser {
  id: string
  email: string
  fullName: string
  role: 'employer' | 'worker' | 'admin'
}

export interface RpcCall {
  fn: string
  args: Record<string, unknown>
}

type Handler = (args: Record<string, unknown>) => unknown

export async function signInAs(page: Page, user: MockUser): Promise<void> {
  const now = Math.floor(Date.now() / 1000)
  const session = {
    access_token: 'e2e-mock-token',
    refresh_token: 'e2e-mock-refresh',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    user: {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email,
      app_metadata: {},
      user_metadata: { full_name: user.fullName, role: user.role },
      created_at: '2026-12-01T00:00:00Z',
    },
  }
  await page.addInitScript(
    ([key, value]) => (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem(key, value),
    [STORAGE_KEY, JSON.stringify(session)] as const,
  )
}

/**
 * Install the mock. `tables` answers GET /rest/v1/<table>; `rpcs` answers
 * POST /rest/v1/rpc/<fn>. Returns the list of RPC calls made (live array).
 */
export async function mockBackend(
  page: Page,
  me: MockUser | null,
  {
    tables = {},
    rpcs = {},
    functions = {},
  }: {
    tables?: Record<string, unknown[] | (() => unknown[])>
    rpcs?: Record<string, Handler>
    /** Edge Functions (POST /functions/v1/<name>); calls are recorded as "fn:<name>". */
    functions?: Record<string, Handler>
  } = {},
): Promise<RpcCall[]> {
  const calls: RpcCall[] = []
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await page.route('https://mock.supabase.test/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname

    if (path.startsWith('/auth/v1/')) {
      if (path.endsWith('/logout')) return route.fulfill({ status: 204, body: '' })
      if (path.endsWith('/user') && me) return json(route, { id: me.id, email: me.email, aud: 'authenticated', role: 'authenticated' })
      return json(route, {})
    }

    const edge = path.match(/^\/functions\/v1\/([a-z-]+)$/)
    if (edge) {
      const args = (req.postDataJSON() as Record<string, unknown> | null) ?? {}
      calls.push({ fn: `fn:${edge[1]}`, args })
      const handler = functions[edge[1]]
      if (!handler) return json(route, { error: 'Not mocked' }, 404)
      try {
        return json(route, handler(args))
      } catch (err) {
        return json(route, { error: (err as Error).message }, 400)
      }
    }

    const rpc = path.match(/^\/rest\/v1\/rpc\/([a-z_]+)$/)
    if (rpc) {
      const fn = rpc[1]
      const args = (req.postDataJSON() as Record<string, unknown> | null) ?? {}
      calls.push({ fn, args })
      if (fn === 'get_my_profile') {
        return json(route, me ? [{ id: me.id, full_name: me.fullName, role: me.role, phone: null, created_at: '2026-12-01T00:00:00Z' }] : [])
      }
      const handler = rpcs[fn]
      if (!handler) return route.fulfill({ status: 204, body: '' })
      try {
        const result = handler(args)
        return result === undefined ? route.fulfill({ status: 204, body: '' }) : json(route, result)
      } catch (err) {
        return json(route, { code: '22023', message: (err as Error).message, details: null, hint: null }, 400)
      }
    }

    const table = path.match(/^\/rest\/v1\/([a-z_]+)$/)
    if (table) {
      const src = tables[table[1]]
      let rows = (typeof src === 'function' ? src() : (src ?? [])) as Array<Record<string, unknown>>
      // Apply simple "column=eq.value" filters, as PostgREST would.
      for (const [col, val] of url.searchParams) {
        if (val.startsWith('eq.')) rows = rows.filter((r) => String(r[col]) === val.slice(3))
      }
      const single = (req.headers()['accept'] ?? '').includes('application/vnd.pgrst.object+json')
      if (single) {
        const id = url.searchParams.get('id')?.replace(/^eq\./, '')
        const row = (rows as Array<{ id?: string }>).find((r) => !id || r.id === id)
        return row ? json(route, row) : route.fulfill({ status: 406, contentType: 'application/json', body: '{}' })
      }
      return json(route, rows)
    }
    return json(route, [])
  })
  return calls
}
