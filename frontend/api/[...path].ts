// Vercel function: forwards /api/* to the internal backend service and adds the API token,
// which never reaches the browser. API_URL (backend base URL) is injected by the Services binding.
export default {
  async fetch(request: Request): Promise<Response> {
    const { API_URL: apiUrl, API_TOKEN: apiToken } = process.env
    if (!apiUrl || !apiToken) return Response.json({ error: 'proxy not configured' }, { status: 500 })

    const { pathname, search } = new URL(request.url)
    const headers = new Headers(request.headers)
    headers.delete('host')
    headers.set('authorization', `Bearer ${apiToken}`)
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD'

    const response = await fetch(new URL(pathname + search, apiUrl), {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
    })
    // fetch already decoded the body: drop the headers that describe the encoded one.
    const responseHeaders = new Headers(response.headers)
    responseHeaders.delete('content-encoding')
    responseHeaders.delete('content-length')
    return new Response(response.body, { status: response.status, headers: responseHeaders })
  },
}
