'use strict';
const { api } = require('../helpers/factory');
const app = require('../../app');
const { endpoints } = require('../../docs/openapi');

// walk express router stacks and rebuild "METHOD /full/path"
function collect(stack, prefix = '', out = []) {
  for (const layer of stack) {
    if (layer.route) {
      for (const m of Object.keys(layer.route.methods)) out.push(`${m.toUpperCase()} ${prefix}${layer.route.path}`);
    } else if (layer.handle && layer.handle.stack) {
      const src = layer.regexp.source;
      const mount = src.startsWith('^\\/')
        ? src
            .replace('^\\/', '/')
            .replace(/\\\/\?\(\?=\\\/\|\$\)$/, '')
            .replace(/\\\//g, '/')
        : '';
      collect(layer.handle.stack, prefix + (mount === '/' ? '' : mount), out);
    }
  }
  return out;
}

test('Swagger UI and the JSON spec load', async () => {
  const ui = await api().get('/api-docs/');
  expect(ui.status).toBe(200);
  expect(ui.text).toContain('swagger-ui');
  const spec = (await api().get('/api-docs.json')).body;
  expect(spec.openapi).toBe('3.0.3');
  expect(spec.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
  expect(spec.paths['/auth/login'].post.requestBody.content['application/json'].schema.properties.email).toBeTruthy();
  expect(spec.paths['/admin/users'].get.parameters.some((p) => p.name === 'role')).toBe(true);
  expect(spec.paths['/admin/users'].get.description).toContain('admin');
});

test('every /api/v1 route is documented (no undocumented endpoints)', () => {
  const v1 = collect(app._router.stack)
    .filter((r) => r.includes('/api/v1/') && !r.includes('/dev/'))
    .map((r) =>
      r
        .replace('/api/v1', '')
        .replace(/:(\w+)/g, '{$1}')
        .replace(/(.)\/$/, '$1')
    );
  expect(v1.length).toBeGreaterThan(60);
  const documented = new Set(endpoints);
  const missing = v1.filter((r) => !documented.has(r));
  expect(missing).toEqual([]);
});
