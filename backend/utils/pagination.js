'use strict';
/** Parses page/limit/sort from validated query. sortable = whitelist of fields. */
function parsePagination(query = {}, { sortable = ['createdAt'], defaultSort = '-createdAt', maxLimit = 100 } = {}) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), maxLimit);
  let sort = {};
  const raw = typeof query.sort === 'string' && query.sort ? query.sort : defaultSort;
  for (const part of raw.split(',')) {
    const desc = part.startsWith('-');
    const field = part.replace(/^[-+]/, '');
    if (sortable.includes(field)) sort[field] = desc ? -1 : 1;
  }
  if (!Object.keys(sort).length) sort = { createdAt: -1 };
  return { page, limit, skip: (page - 1) * limit, sort };
}

async function paginate(model, filter, query, opts = {}, build) {
  const { page, limit, skip, sort } = parsePagination(query, opts);
  let q = model.find(filter).sort(sort).skip(skip).limit(limit);
  if (build) q = build(q);
  const [items, total] = await Promise.all([q.lean(), model.countDocuments(filter)]);
  return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
}

/** Escape user input before using it inside a RegExp. */
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { parsePagination, paginate, escapeRegex };
