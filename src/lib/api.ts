import { auth } from './firebase'

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken() : ''
  const headers = new Headers(options.headers || {})
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  const resp = await fetch(url, { ...options, headers })
  const data = (await resp.json().catch(() => ({}))) as { error?: string } & T
  if (!resp.ok) {
    throw new Error(data.error || `Request failed with HTTP ${resp.status}.`)
  }
  return data
}
