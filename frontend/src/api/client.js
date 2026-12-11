// Tiny fetch wrapper for the Django REST API.
//
// The token lives in sessionStorage so each browser tab can be signed in as a
// different user, which makes it easy to try chat and calls on one computer.
const TOKEN_KEY = 'vibe.token'

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  constructor(message, status, fields = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

// Turn a DRF error body into one readable message plus per-field errors.
function parseError(body, status) {
  if (!body || typeof body !== 'object') return new ApiError('Something went wrong.', status)
  if (body.detail) return new ApiError(body.detail, status)
  const fields = {}
  for (const [key, val] of Object.entries(body)) fields[key] = Array.isArray(val) ? val.join(' ') : String(val)
  const first = Object.entries(fields)[0]
  const message = first ? (first[0] === 'non_field_errors' ? first[1] : `${first[0].replace('_', ' ')}: ${first[1]}`) : 'Request failed.'
  return new ApiError(message, status, fields)
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Token ${token}`
  let payload
  if (form) payload = form
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let res
  try {
    res = await fetch(`/api${path}`, { method, headers, body: payload })
  } catch {
    throw new ApiError('Cannot reach the server. Is the backend running?', 0)
  }
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) throw parseError(data, res.status)
  return data
}
