// NOC control client for the A.R.E. gate: quarantine, rollback, approvals and evidence checks.
// Every call fails closed: any non-2xx status, timeout, malformed body or bad argument throws,
// and the NOC must show the action as NOT done. Nothing here retries a quarantine silently.
import { createHash } from 'node:crypto';

export const SPIFFE_RE = /^spiffe:\/\/[a-z0-9.-]+\/[A-Za-z0-9._~\/-]+$/;
const HEX64 = /^[0-9a-f]{64}$/;

export class ControlError extends Error {
  constructor(code, detail) { super(`${code}${detail ? ': ' + detail : ''}`); this.code = code; }
}

// Same bytes as Python json.dumps(obj, sort_keys=True, separators=(',', ':'), ensure_ascii=False).
// Valid for integers, strings, booleans, null, arrays and objects (the evidence envelope uses no floats).
export function canonical(v) {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number' && !Number.isInteger(v)) throw new ControlError('CANONICAL_FLOAT');
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
}
export const sha256 = s => createHash('sha256').update(s, 'utf8').digest('hex');
const GENESIS = '0'.repeat(64);

// Offline check of a run of um-evidence/1 envelopes (what an auditor or the NOC does on export).
export function verifyChain(envelopes, prevHash = GENESIS) {
  let prev = prevHash;
  for (const e of envelopes) {
    if (e.v !== 'um-evidence/1') return { ok: false, seq: e.seq, why: 'VERSION' };
    const { hash, ...body } = e;
    if (e.prev_hash !== prev) return { ok: false, seq: e.seq, why: 'CHAIN_BROKEN' };
    if (sha256(canonical(body)) !== hash) return { ok: false, seq: e.seq, why: 'HASH_MISMATCH' };
    prev = hash;
  }
  return { ok: true, events: envelopes.length, head: prev };
}

// Per-control evidence counts, e.g. { 'EU-AI-ACT Art.12(1)': 4, ... }.
export function coverage(envelopes) {
  const c = {};
  for (const e of envelopes) for (const k of e.controls ?? []) c[`${k.fw} ${k.id}`] = (c[`${k.fw} ${k.id}`] ?? 0) + 1;
  return Object.fromEntries(Object.entries(c).sort());
}

export class ControlClient {
  constructor({ baseUrl, token, fetchImpl = globalThis.fetch, timeoutMs = 5000 }) {
    if (!/^https:\/\//.test(baseUrl) && !/^http:\/\/127\.0\.0\.1[:/]/.test(baseUrl)) throw new ControlError('BASE_URL_NOT_HTTPS');
    if (!token) throw new ControlError('NO_TOKEN');
    Object.assign(this, { baseUrl: baseUrl.replace(/\/$/, ''), token, fetchImpl, timeoutMs });
  }

  async #call(method, path, body) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), this.timeoutMs);
    let res;
    try {
      res = await this.fetchImpl(this.baseUrl + path, {
        method, signal: ac.signal,
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      throw new ControlError(e.name === 'AbortError' ? 'TIMEOUT' : 'UNREACHABLE', e.message);
    } finally { clearTimeout(t); }
    let data;
    try { data = await res.json(); } catch { throw new ControlError('BAD_BODY', `HTTP ${res.status}`); }
    if (!res.ok) throw new ControlError('HTTP_' + res.status, data?.error ?? '');
    return data;
  }

  // One click in the NOC: snapshot, STS revoke, breaker forced open, firewall deny, evidence event.
  async quarantine(agentId, reason) {
    if (!SPIFFE_RE.test(agentId)) throw new ControlError('BAD_AGENT_ID');
    if (!reason || reason.trim().length < 4) throw new ControlError('REASON_REQUIRED');
    const r = await this.#call('POST', `/v1/agents/${encodeURIComponent(agentId)}/quarantine`, { reason });
    const want = ['snapshot', 'sts_revoke', 'breaker_force_open', 'firewall_deny', 'event_recorded'];
    if (!HEX64.test(r.snapshot ?? '') || want.some(s => !(r.steps ?? []).includes(s))) throw new ControlError('QUARANTINE_INCOMPLETE', JSON.stringify(r.steps ?? []));
    return r;
  }

  async rollback(agentId, snapshotHash) {
    if (!SPIFFE_RE.test(agentId)) throw new ControlError('BAD_AGENT_ID');
    if (!HEX64.test(snapshotHash)) throw new ControlError('BAD_SNAPSHOT');
    const r = await this.#call('POST', `/v1/agents/${encodeURIComponent(agentId)}/rollback`, { snapshot: snapshotHash });
    if (r.matches_snapshot !== true) throw new ControlError('ROLLBACK_MISMATCH');
    return r;
  }

  async approve(callHash, reason) {
    if (!HEX64.test(callHash)) throw new ControlError('BAD_CALL_HASH');
    if (!reason) throw new ControlError('REASON_REQUIRED');
    return this.#call('POST', '/v1/approvals', { call_hash: callHash, reason });
  }

  verifyEvidence(from, to) { return this.#call('GET', `/v1/evidence/verify?from=${+from}&to=${+to}`); }
  evidenceCoverage(from, to) { return this.#call('GET', `/v1/evidence/coverage?from=${+from}&to=${+to}`); }
}
