/** One place that turns any thrown value into { status, message, fieldErrors, code }. */
export function normalizeApiError(err) {
  if (!err) return { status: 0, message: 'Something went wrong', fieldErrors: {}, code: undefined };
  if (err.response) {
    const { status, data } = err.response;
    const fieldErrors = {};
    for (const e of data?.errors || []) if (e?.field && !fieldErrors[e.field]) fieldErrors[e.field] = e.message;
    let message = data?.message || 'Something went wrong';
    if (status === 429) message = 'Too many attempts. Please wait a moment and try again.';
    if (status >= 500) message = 'The server had a problem. Please try again.';
    return { status, message, fieldErrors, code: data?.code };
  }
  if (err.code === 'ECONNABORTED')
    return { status: 0, message: 'The request timed out. Check your connection.', fieldErrors: {}, code: 'TIMEOUT' };
  if (err.request || err.message === 'Network Error')
    return { status: 0, message: "Can't reach the server. Check your connection.", fieldErrors: {}, code: 'NETWORK' };
  return { status: 0, message: err.message || 'Something went wrong', fieldErrors: {}, code: undefined };
}

export const errorMessage = (err) => normalizeApiError(err).message;
