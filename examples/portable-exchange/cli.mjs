#!/usr/bin/env node
import { statSync, readFileSync } from 'node:fs';
import { snapshotJira, requirementRef, inspectReport, planXray } from './portable.mjs';

const print = data => console.log(JSON.stringify(data, null, 2));
const read = path => {
  const s = statSync(path);
  if (!s.isFile() || s.size > 8 * 1024 * 1024) throw new Error('Unsupported input path or file size');
  return JSON.parse(readFileSync(path, 'utf8'));
};
const [op, ...files] = process.argv.slice(2);
const variants = new Map([['jira-snapshot',2],['requirement-ref',1],['inspect',2],['xray-preview',3]]);
if (!variants.has(op) || files.length !== variants.get(op)) {
  console.error('Usage: node cli.mjs jira-snapshot ISSUE SCOPE | requirement-ref SNAPSHOT | inspect BINDING REPORT | xray-preview BINDING REPORT MAPPING');
  process.exitCode = 1;
} else {
  try {
    const args = files.map(read);
    const out = op === 'jira-snapshot' ? snapshotJira(...args) :
      op === 'requirement-ref' ? requirementRef(...args) :
      op === 'inspect' ? inspectReport(...args) : planXray(...args);
    print(out);
    if (out.disposition === 'HOLD' || out.inspection?.disposition === 'HOLD') process.exitCode = 2;
  } catch (error) {
    print({ disposition: 'HOLD', reason: /^(INVALID|UNMAPPABLE|DUPLICATE|INCOMPLETE|CANDIDATE|SUITE|REQUIREMENT|MISSING)_/.test(error.code ?? '')
      ? error.code : 'INPUT_UNREADABLE_OR_INVALID_JSON', deployAuthorised: false });
    process.exitCode = 2;
  }
}
