/**
 * DSH host route admission.
 *
 * Routes registered through `webServer.register` are outside the host's own
 * route table, so DSH will not add its Host/Origin fence automatically. Ask the
 * connection service first; fail closed if the host cannot answer.
 */
export function rejectUntrusted(req, res, connection) {
  if (!connection || typeof connection.requestRejection !== 'function') return false
  let status
  try {
    status = connection.requestRejection(req)
  } catch {
    status = 403
  }
  if (status !== 401 && status !== 403) return false
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify({ ok: false, error: status === 401 ? 'unauthenticated' : 'untrusted' }))
  return true
}