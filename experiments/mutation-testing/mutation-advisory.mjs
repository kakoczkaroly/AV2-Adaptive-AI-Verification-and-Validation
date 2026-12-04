import { createHash } from 'node:crypto';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const eq = (a,b,keys) => a != null && b != null && keys.every(k => a[k] === b[k]);
const point = (a,b) => eq(a,b,['line','column']);

export function mutationAdvisory(core, measurement, map, input) {
  const clean = { mode: 'advisory', affectsDecision: false };
  const unknown = reason => ({ ...clean, status: 'UNVERIFIED', reason });
  if (measurement === undefined) return { ...clean, status: 'DISABLED' };
  const { receipt, raw } = measurement ?? {};
  if (!receipt || !core?.candidate || !Array.isArray(core.rows)) return unknown('REPORT_UNAVAILABLE');
  if (!Buffer.isBuffer(raw) || sha(raw) !== receipt.reportSha256) return unknown('REPORT_DIGEST_MISMATCH');
  let report;
  try { report = JSON.parse(raw); } catch { return unknown('MALFORMED_REPORT'); }
  if (!eq(receipt?.candidate, core?.candidate,['pr','head','tested','artifact'])
      || receipt.policySha256 !== core.policySha256 || receipt.inputSha256 !== input.digest) return unknown('INPUT_MISMATCH');
  const row = core.rows.find(r => r.criterion === map.criterion && r.revision === map.revision);
  if (!row || row.impact !== 'APPLICABLE' || row.requirementSha256 !== input.requirementSha256
      || !row.matchedPaths.includes(map.file)) return unknown('UNMAPPED_REQUIREMENT');
  if (report?.schemaVersion !== '1.0' || !Object.hasOwn(report.files ?? {}, map.file)) return unknown('UNSUPPORTED_REPORT');
  const file = report.files[map.file];
  if (typeof file?.source !== 'string' || sha(file.source) !== input.sourceSha256 || !Array.isArray(file.mutants)) return unknown('SOURCE_MISMATCH');
  const { start, end } = map.location;
  const line = file.source.split(/\r?\n/)[start.line - 1];
  if (start.line !== end.line || line?.slice(start.column - 1, end.column - 1) !== map.original) return unknown('MAPPING_MISMATCH');
  const matches = file.mutants.filter(m => m?.mutatorName === map.mutatorName && m.replacement === map.replacement
    && point(m.location?.start, start) && point(m.location?.end, end));
  if (matches.length !== 1) return unknown('MUTATION_MISSING_OR_AMBIGUOUS');
  const mutant = matches[0];
  const status = mutant.status === 'Survived' ? 'TEST_GAP' : mutant.status === 'Killed' ? 'DETECTED_BY_SUITE' : null;
  if (!['TEST_GAP','DETECTED_BY_SUITE'].includes(status)) return unknown('MUTATION_NOT_CONCLUSIVE');
  return { ...clean, status, criterion: row.criterion, revision: row.revision, file: map.file,
    line: start.line, original: map.original, replacement: map.replacement,
    strykerStatus: mutant.status, reportSha256: receipt.reportSha256,
    ...(status === 'TEST_GAP' ? { recommendation: map.recommendation } : {}) };
}
