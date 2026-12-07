export function apiBase(): string {
  return "/api";
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("content-type", "application/json");
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers, credentials: "same-origin", cache: "no-store" });
  const body = (await response.json()) as T & { error?: string; message?: string };
  if (!response.ok) throw new Error(body.message || body.error || `Request failed (${response.status}).`);
  return body;
}

export function post<T>(path: string, data: object = {}): Promise<T> {
  return api<T>(path, { method: "POST", body: JSON.stringify(data) });
}
