const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function harness({ row = { id: 308, do_number: 'SL-ETA-261201-02', status: 'pending', user_id: 23 }, routes = [], receipt = false, failAt, duplicate = false } = {}) {
  const calls = [], cache = {};
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (failAt && failAt(sql)) throw Object.assign(new Error('test database failure'), { code: '42P01' });
      if (/SELECT \* FROM (jobs|collections)/.test(sql)) return { rows: row ? duplicate ? [row, { ...row, id: 999 }] : [row] : [] };
      if (/FROM route_plans p/.test(sql)) return { rows: routes };
      if (/SELECT 1 FROM mealcart_/.test(sql)) return { rows: receipt ? [{ '?column?': 1 }] : [] };
      return { rows: row ? [row] : [] };
    },
    release() { calls.push({ sql: 'RELEASE' }); },
  };
  const pool = { query: client.query, connect: async () => client };
  function load(file) {
    file = path.resolve(__dirname, '../src', file);
    if (cache[file]) return cache[file];
    const module = { exports: {} };
    cache[file] = module.exports;
    const localRequire = name => {
      if (name.includes('config/database')) return { pool };
      if (name.includes('australianPhone')) return { normalizePhoneFields() {} };
      if (name.includes('utils/helpers')) return { generateBarcodes() { throw Error('Existing labels must stay intact'); } };
      if (name.includes('bookingType')) return require('../src/utils/bookingType');
      if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.js'));
      return require(name);
    };
    new Function('require', 'module', 'exports', 'console', fs.readFileSync(file, 'utf8'))(localRequire, module, module.exports, { error() {} });
    return cache[file] = module.exports;
  }
  return { calls, load };
}
function req(overrides = {}) { return { user: { id: 1, role: 'admin' }, params: { doNumber: 'SL-ETA-261201-02' }, query: { type: 'delivery', id: '308' }, body: {}, ...overrides }; }
function res() { return { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } }; }
async function call(h, action, request = req()) { const response = res(); await h.load('controllers/databaseJobController.js')[action](request, response); return response; }

test('assigned jobs are blocked with all route references and dates, without deleting or changing the route', async () => {
  const routes = [{ reference: 'RP-0034', date: '2026-12-01' }, { reference: 'RP-0040', date: '2026-12-03' }];
  const h = harness({ routes }), response = await call(h, 'deleteJob');
  assert.equal(response.code, 409);
  assert.equal(response.body.code, 'JOB_ASSIGNED_TO_ROUTE');
  assert.deepEqual(response.body.routes, routes);
  assert.match(response.body.error, /RP-0034.*2026-12-01.*RP-0040.*2026-12-03/);
  assert.match(response.body.error, /recalculate and save/);
  assert.ok(!h.calls.some(c => /^(DELETE|UPDATE)/.test(c.sql)));
  assert.ok(h.calls.some(c => c.sql === 'ROLLBACK'));
});

test('unassigned pending delivery deletes the exact ID and reference inside the assignment lock', async () => {
  const h = harness(), response = await call(h, 'deleteJob');
  assert.equal(response.code, 200);
  const lock = h.calls.findIndex(c => c.sql.startsWith('LOCK TABLE route_plans'));
  const select = h.calls.findIndex(c => c.sql.startsWith('SELECT * FROM jobs'));
  const remove = h.calls.find(c => c.sql.startsWith('DELETE'));
  assert.ok(lock >= 0 && lock < select);
  assert.match(h.calls[select].sql, /id::text = \$2.*FOR UPDATE/);
  assert.deepEqual(h.calls[select].params, ['SL-ETA-261201-02', '308']);
  assert.deepEqual(remove.params, [308, 'SL-ETA-261201-02']);
  assert.ok(h.calls.some(c => c.sql === 'COMMIT'));
});

test('route detection checks typed IDs and legacy references in both arrays without a date filter', async () => {
  const h = harness(); await call(h, 'deleteJob');
  const lookup = h.calls.find(c => /FROM route_plans p/.test(c.sql));
  assert.deepEqual(lookup.params, [['STP-J308', '308', 'SL-ETA-261201-02'], 'SL-ETA-261201-02']);
  assert.match(lookup.sql, /job_ids/); assert.match(lookup.sql, /stop_arrivals/);
  assert.doesNotMatch(lookup.sql, /WHERE.*plan_date\s*=/);
});

test('customers and staff cannot delete jobs, regardless of a forged booking owner', async () => {
  for (const role of ['customer', 'staff', undefined]) {
    const h = harness(), response = await call(h, 'deleteJob', req({ user: { role, id: 23 } }));
    assert.equal(response.code, 403); assert.equal(h.calls.length, 0);
  }
});

test('invalid type, bad identity, missing booking and ambiguous DO never delete another row', async () => {
  for (const [setup, query, code] of [
    [{}, { type: 'users', id: '308' }, 400], [{}, { type: 'delivery', id: "308 OR 1=1" }, 400],
    [{ row: null }, { type: 'delivery', id: '309' }, 404], [{ duplicate: true }, { type: 'delivery' }, 409],
  ]) {
    const h = harness(setup), response = await call(h, 'deleteJob', req({ query }));
    assert.equal(response.code, code); assert.ok(!h.calls.some(c => c.sql.startsWith('DELETE')));
  }
});

test('route lookup or proof lookup failure is unavailable, never treated as unassigned', async () => {
  for (const expression of [/FROM route_plans p/, /SELECT 1 FROM mealcart_/]) {
    const h = harness({ failAt: sql => expression.test(sql) }), response = await call(h, 'deleteJob');
    assert.equal(response.code, 503); assert.ok(h.calls.some(c => c.sql === 'ROLLBACK'));
    assert.ok(!h.calls.some(c => c.sql.startsWith('DELETE')));
  }
});

test('proof receipts, stored proof and completed or active jobs are retained', async () => {
  for (const setup of [
    { receipt: true }, { row: { id: 308, do_number: 'SL-ETA-261201-02', status: 'completed' } },
    { row: { id: 308, do_number: 'SL-ETA-261201-02', status: 'pending', completion_photos: ['photo'] } },
    { row: { id: 308, do_number: 'SL-ETA-261201-02', status: 'in_transit' } },
  ]) {
    const h = harness(setup), response = await call(h, 'deleteJob');
    assert.equal(response.code, 409); assert.ok(!h.calls.some(c => c.sql.startsWith('DELETE')));
  }
});

test('collection deletion uses C stop IDs, its receipt table and the same route guard on the old endpoint', async () => {
  const h = harness(), response = res();
  await h.load('controllers/databaseCollectionController.js').deleteCollection(req({ params: { do_number: 'SL-ETA-261201-02' }, query: { id: '308' } }), response);
  assert.equal(response.code, 200);
  assert.equal(h.calls.find(c => /FROM route_plans p/.test(c.sql)).params[0][0], 'STP-C308');
  assert.ok(h.calls.some(c => /mealcart_collection_completions/.test(c.sql)));
  assert.ok(h.calls.some(c => /^DELETE FROM collections/.test(c.sql)));
  const blocked = harness({ routes: [{ reference: 'RP-C', date: '2026-12-02' }] }), r = res();
  await blocked.load('controllers/databaseCollectionController.js').deleteCollection(req({ params: { do_number: 'SL-ETA-261201-02' } }), r);
  assert.equal(r.code, 409); assert.equal(r.body.code, 'JOB_ASSIGNED_TO_ROUTE');
});

test('recipient email can be changed or cleared independently without touching account, labels, status or proof', async () => {
  for (const [input, expected] of [[{ notify_email: ' recipient@example.com ' }, 'recipient@example.com'], [{ notify_email: '' }, null], [{ recipient_email: null }, null]]) {
    const h = harness(), response = await call(h, 'updateJob', req({ body: input }));
    assert.equal(response.code, 200);
    const write = h.calls.find(c => c.sql.startsWith('UPDATE'));
    assert.match(write.sql, /^UPDATE jobs SET recipient_email=\$1,updated_at=/);
    assert.deepEqual(write.params, [expected, 308]);
    assert.doesNotMatch(write.sql, /scheduled_date|barcodes|scans|completion_|status=|user_id=/);
  }
});

test('bad, multiple and conflicting notification email values are rejected without writes', async () => {
  for (const body of [{ notify_email: 'bad' }, { notify_email: 'a@b.com\r\nBcc: x@y.com' }, { notify_email: 'a@b.com,c@d.com' }, { notify_email: {} }, { notify_email: 'a@b.com', recipient_email: 'other@b.com' }]) {
    const h = harness(), response = await call(h, 'updateJob', req({ body }));
    assert.equal(response.code, 400); assert.ok(!h.calls.some(c => c.sql.startsWith('UPDATE')));
  }
});

test('failed jobs permit an email-only correction but do not reopen or rewrite delivery history', async () => {
  const row = { id: 308, do_number: 'SL-ETA-261201-02', status: 'failed' };
  const h = harness({ row }), response = await call(h, 'updateJob', req({ body: { notify_email: 'correct@example.com' } }));
  assert.equal(response.code, 200); assert.equal(h.calls.filter(c => c.sql.startsWith('UPDATE')).length, 1);
  const other = harness({ row }), rejected = await call(other, 'updateJob', req({ body: { notify_email: 'correct@example.com', status: 'pending' } }));
  assert.equal(rejected.code, 409); assert.ok(!other.calls.some(c => c.sql.startsWith('UPDATE')));
});

test('recipient edit enforces ownership and collection type even for colliding numeric IDs', async () => {
  const h = harness(), response = await call(h, 'updateJob', req({ user: { role: 'customer', id: 23 }, query: { id: '308', type: 'collection' }, body: { notify_email: 'recipient@example.com' } }));
  assert.equal(response.code, 200);
  const select = h.calls.find(c => c.sql.startsWith('SELECT'));
  assert.match(select.sql, /FROM collections.*user_id = \$2.*id::text = \$3/);
  assert.deepEqual(select.params, ['SL-ETA-261201-02', 23, '308']);
  assert.match(h.calls.find(c => c.sql.startsWith('UPDATE')).sql, /^UPDATE collections SET recipient_email=/);
});
