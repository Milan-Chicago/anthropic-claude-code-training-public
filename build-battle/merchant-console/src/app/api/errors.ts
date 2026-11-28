/**
 * The one error shape for route handlers: a status code that means what it
 * says and `{ error: { message } }` with a message safe to show a user.
 * `field` names the input at fault, when there is one.
 */
export function apiError(
  status: number,
  message: string,
  field?: string,
  extra?: Record<string, string>,
) {
  return Response.json({ error: { message, ...(field ? { field } : {}), ...extra } }, { status })
}
