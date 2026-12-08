import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from '../frontend/node_modules/react/index.js';
import { renderToStaticMarkup } from '../frontend/node_modules/react-dom/server.node.js';
import { createServer } from '../frontend/node_modules/vite/dist/node/index.js';

const server = await createServer({ root: fileURLToPath(new URL('../frontend', import.meta.url)), envDir: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { default: Cell } = await server.ssrLoadModule('/src/components/AdminPrintsToday.jsx');
  const render = props => renderToStaticMarkup(React.createElement('table', null, React.createElement('tbody', null, React.createElement('tr', null, React.createElement(Cell, props)))));
  assert.match(render({ count: 0, available: true }), />0<\/strong>/);
  assert.match(render({ count: 1234, available: true }), />1,234<\/strong>/);
  assert.match(render({ count: 10, available: false }), /—/);
  assert.doesNotMatch(render({ count: 10, available: false }), />10<\/strong>/);
  for (const count of [undefined, -1, NaN]) assert.match(render({ count, available: true }), /—/);
  assert.match(render({ count: 1, available: true }), /one completed job, regardless of its page count/);
  await server.ssrLoadModule('/src/pages/Admin.jsx');
  console.log('PASS admin count cells: zero, formatting, unavailable/stale counts, completion wording and existing Admin integration. No browser opened.');
} finally { await server.close(); }
