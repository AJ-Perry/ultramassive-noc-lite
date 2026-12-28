import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { ControlClient, ControlError, canonical, coverage, verifyChain } from '../index.mjs';

const FIX = JSON.parse(readFileSync(new URL('./fixture-envelopes.json', import.meta.url), 'utf8'));
const AGENT = 'spiffe://example.org/ns/agents/sa/agent-a';
const SNAP = 'a'.repeat(64);

test('canonical JSON matches the Python exporter byte for byte (fixture made by umcp/evidence.py)', () => {
  const r = verifyChain(FIX);
  assert.equal(r.ok, true);
  assert.equal(r.events, 6);
  assert.equal(r.head, FIX.at(-1).hash);
});
test('tampered, dropped and reordered envelopes are caught', () => {
  const t = structuredClone(FIX); t[2].event.message = 'ALLOW';
  assert.deepEqual(verifyChain(t), { ok: false, seq: 3, why: 'HASH_MISMATCH' });
  assert.equal(verifyChain(FIX.filter((_, i) => i !== 1)).why, 'CHAIN_BROKEN');
  assert.equal(verifyChain([FIX[1], FIX[0], ...FIX.slice(2)]).why, 'CHAIN_BROKEN');
});
test('coverage counts each mapped control', () => {
  const c = coverage(FIX);
  assert.equal(c['EU-AI-ACT Art.12(1)'], 4);
  assert.equal(c['EU-AI-ACT Art.15(5)'], 2);
});
test('canonical refuses floats (they would not match Python)', () => {
  assert.throws(() => canonical({ a: 1.5 }), ControlError);
});

function server(handler) {
  return new Promise(res => {
    const s = createServer(async (req, rsp) => {
      let body = ''; for await (const c of req) body += c;
      const out = await handler(req, body ? JSON.parse(body) : undefined);
      rsp.writeHead(out.status ?? 200, { 'content-type': 'application/json' }); rsp.end(out.raw ?? JSON.stringify(out.json));
    }).listen(0, '127.0.0.1', () => res(s));
  });
}
const url = s => `http://127.0.0.1:${s.address().port}`;

test('quarantine sends the reason with the bearer token and checks every step was done', async () => {
  let seen;
  const s = await server((req, b) => { seen = { path: req.url, auth: req.headers.authorization, b };
    return { json: { agent: AGENT, snapshot: SNAP, steps: ['snapshot', 'sts_revoke', 'breaker_force_open', 'firewall_deny', 'event_recorded'] } }; });
  const c = new ControlClient({ baseUrl: url(s), token: 't0k' });
  const r = await c.quarantine(AGENT, 'drill: unexpected tool grant');
  assert.equal(r.snapshot, SNAP);
  assert.equal(seen.auth, 'Bearer t0k');
  assert.equal(seen.path, '/v1/agents/' + encodeURIComponent(AGENT) + '/quarantine');
  assert.equal(seen.b.reason, 'drill: unexpected tool grant');
  s.close();
});
test('a partial quarantine is reported as not done', async () => {
  const s = await server(() => ({ json: { snapshot: SNAP, steps: ['snapshot', 'sts_revoke'] } }));
  await assert.rejects(new ControlClient({ baseUrl: url(s), token: 't' }).quarantine(AGENT, 'drill'), { code: 'QUARANTINE_INCOMPLETE' });
  s.close();
});
test('server errors, bad bodies and timeouts fail closed', async () => {
  const s = await server(req => req.url.includes('slow') ? new Promise(r => setTimeout(() => r({ json: {} }), 300))
    : req.url.includes('rollback') ? { raw: 'not json', status: 200 } : { status: 503, json: { error: 'valkey down' } });
  const c = new ControlClient({ baseUrl: url(s), token: 't', timeoutMs: 100 });
  await assert.rejects(c.quarantine(AGENT, 'drill'), { code: 'HTTP_503' });
  await assert.rejects(c.rollback(AGENT, SNAP), { code: 'BAD_BODY' });
  const slow = new ControlClient({ baseUrl: url(s) + '/slow', token: 't', timeoutMs: 100 });
  await assert.rejects(slow.approve('b'.repeat(64), 'ok'), { code: 'TIMEOUT' });
  s.close();
});
test('rollback must report it matches the snapshot', async () => {
  const s = await server(() => ({ json: { matches_snapshot: false } }));
  await assert.rejects(new ControlClient({ baseUrl: url(s), token: 't' }).rollback(AGENT, SNAP), { code: 'ROLLBACK_MISMATCH' });
  s.close();
});
test('bad arguments are refused before any request is sent', async () => {
  let calls = 0;
  const c = new ControlClient({ baseUrl: 'https://are.invalid', token: 't', fetchImpl: async () => { calls++; } });
  await assert.rejects(c.quarantine('agent-a', 'drill'), { code: 'BAD_AGENT_ID' });
  await assert.rejects(c.quarantine(AGENT, ''), { code: 'REASON_REQUIRED' });
  await assert.rejects(c.rollback(AGENT, 'abc'), { code: 'BAD_SNAPSHOT' });
  await assert.rejects(c.approve('x', 'ok'), { code: 'BAD_CALL_HASH' });
  assert.equal(calls, 0);
  assert.throws(() => new ControlClient({ baseUrl: 'http://are.example', token: 't' }), { code: 'BASE_URL_NOT_HTTPS' });
});
