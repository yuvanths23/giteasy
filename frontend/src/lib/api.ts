import type { ApiErrorBody } from '@shared/types'

export const CSRF_HEADER = 'X-Requested-With'
export const CSRF_VALUE = 'git-workflow-manager'

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

async function parseError(res: Response): Promise<ApiError> {
  let body: ApiErrorBody | null = null
  try {
    body = await res.json()
  } catch {
    /* non-JSON */
  }
  return new ApiError(res.status, body?.error ?? `Request failed (${res.status})`, body?.code)
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        [CSRF_HEADER]: CSRF_VALUE,
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the backend running?', 'NETWORK')
  }
  if (!res.ok) throw await parseError(res)
  return res.json() as Promise<T>
}

/** Multipart upload with progress reporting (fetch has no upload progress). */
export function uploadForm<T>(path: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api${path}`)
    xhr.withCredentials = true
    xhr.setRequestHeader(CSRF_HEADER, CSRF_VALUE)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total)
    }
    xhr.onerror = () => reject(new ApiError(0, 'Upload failed — check your connection.', 'NETWORK'))
    xhr.onload = () => {
      let body: (ApiErrorBody & T) | null = null
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T)
      else reject(new ApiError(xhr.status, body?.error ?? `Request failed (${xhr.status})`, body?.code))
    }
    xhr.send(form)
  })
}
