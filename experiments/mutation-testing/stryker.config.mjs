const suite = process.env.AV2_BOOKING_SUITE;
const report = process.env.AV2_STRYKER_REPORT;
if (!['weak', 'strong'].includes(suite) || !report) throw new Error('Use run-pilot.mjs');
export default {
  mutate: ['src/booking.mjs'],
  testRunner: 'command',
  commandRunner: { command: `node --test tests/boundary-${suite}.mjs` },
  reporters: ['clear-text', 'json'],
  jsonReporter: { fileName: report },
  thresholds: { high: 80, low: 60, break: null },
  concurrency: 1,
  incremental: false,
};
