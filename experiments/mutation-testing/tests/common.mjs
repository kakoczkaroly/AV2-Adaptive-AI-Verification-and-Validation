import { labels } from './common-data.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedPartySize } from '../src/booking.mjs';

export const cases = {
  regular: () => assert.equal(isAllowedPartySize(5), true),
  tooLarge: () => assert.equal(isAllowedPartySize(7), false),
  boundary: () => assert.equal(isAllowedPartySize(6), true),
};
export function register(ids) {
  for (const id of ids) test(labels[id], cases[id]);
}
