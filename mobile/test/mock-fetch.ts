// Bun adds preconnect to fetch. Stubs must never open a real connection.
export function mockFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>): typeof fetch {
  return Object.assign(handler, { preconnect: () => {} });
}
