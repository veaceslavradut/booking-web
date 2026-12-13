export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
}

export class BackendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly problem?: ProblemDetails,
  ) {
    super(message);
  }
}

export async function backendRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = (process.env.BOOKING_API_BASE_URL ?? 'http://localhost:8080').replace(/\/$/, '');
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });

  if (!response.ok) {
    let problem: ProblemDetails | undefined;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      // Keep the HTTP status as the fallback error source.
    }

    throw new BackendError(
      problem?.detail ?? problem?.title ?? `Backend request failed (${response.status})`,
      response.status,
      problem,
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
