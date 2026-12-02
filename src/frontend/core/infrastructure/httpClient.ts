export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...((init?.headers as Record<string, string> | undefined) || {}),
  };
  if (init?.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    if (res.ok) {
      throw new ApiRequestError('El servidor devolvió una respuesta inesperada.', res.status);
    }
  }
  if (!res.ok) {
    const firstIssue = Array.isArray(data.issues) && data.issues.length > 0
      ? (data.issues[0] as { path?: string; message?: string })
      : null;
    const baseMsg = (data.error as string) || `Error HTTP ${res.status}`;
    const detailMsg = firstIssue?.message
      ? `${baseMsg}${firstIssue.path ? ` (${firstIssue.path})` : ''}: ${firstIssue.message}`
      : baseMsg;
    throw new ApiRequestError(detailMsg, res.status, data.code as string | undefined);
  }
  return data as T;
}

export const httpClient = {
  get: <T>(url: string, options?: Pick<RequestInit, 'cache'>) => request<T>(url, { ...options, method: 'GET' }),
  post: <T>(url: string, body?: unknown) => request<T>(url, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  put: <T>(url: string, body?: unknown) => request<T>(url, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  patch: <T>(url: string, body?: unknown) => request<T>(url, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  delete: <T>(url: string) => request<T>(url, { method: 'DELETE' }),
};
