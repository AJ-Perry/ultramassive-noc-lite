import test from 'node:test';
import assert from 'node:assert/strict';
import { toBf16Bits, fromBf16Bits, roundBf16, weightBytes, cosine } from '../index.mjs';
import { makeModel, forward, forward64, randInput, prng } from './model.mjs';

test('bf16 rounding: exact values, ties to even, NaN and infinities', () => {
  assert.equal(roundBf16(1), 1); assert.equal(roundBf16(-2.5), -2.5);
  assert.equal(fromBf16Bits(toBf16Bits(1 + 2 ** -8)), 1);          // tie -> even (down)
  assert.equal(fromBf16Bits(toBf16Bits(1 + 3 * 2 ** -8)), 1 + 2 ** -6); // tie -> even (up)
  assert.ok(Number.isNaN(roundBf16(NaN)));
  assert.equal(roundBf16(Infinity), Infinity);
});
test('LayerCast weights take half the bytes of fp32', () => {
  assert.equal(weightBytes('layercast', 1000), 2000); assert.equal(weightBytes('fp32', 1000), 4000);
});
test('LayerCast output cosine to the fp64 reference is >= 0.9964 (INT8 floor used as a sanity bar)', () => {
  const m = makeModel(1, 64, 2, 256), r = prng(2);
  for (let i = 0; i < 20; i++) {
    const x = randInput(r, 64);
    assert.ok(cosine(forward(m, 'layercast', x, 1), forward64(m, x)) >= 0.9964);
  }
});
test('the same split order is bit-identical run to run', () => {
  const m = makeModel(3, 64, 2, 256), x = randInput(prng(4), 64);
  assert.deepEqual(forward(m, 'layercast', x, 4), forward(m, 'layercast', x, 4));
});
