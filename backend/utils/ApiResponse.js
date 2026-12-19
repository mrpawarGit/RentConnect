'use strict';
const send = (res, status, message, data, meta) => {
  const body = { success: true, message, data: data === undefined ? {} : data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
};
module.exports = {
  ok: (res, data, message = 'Operation completed successfully', meta) => send(res, 200, message, data, meta),
  created: (res, data, message = 'Created successfully') => send(res, 201, message, data),
  send,
};
