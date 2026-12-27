#!/usr/bin/env node
/**
 * Checks every scenario JSON file in src/scenarios/ and src/scenarios/examples/.
 * Prints clear errors: file, line/field, what is wrong, and what is allowed.
 * Exits with code 0 if all files are valid, or 1 if any file has errors.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const ROOT = process.cwd();
const DIRS = [
  path.join(ROOT, 'src', 'scenarios'),
  path.join(ROOT, 'src', 'scenarios', 'examples'),
];

function findJsonFiles(dirs) {
  const out = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith('.json')) continue;
      if (entry.name === 'scenario.schema.json') continue;
      out.push(path.join(dir, entry.name));
    }
  }
  return out.sort();
}

/** Approximates the line number of a JSON field path in the raw source text. */
function findLine(raw, fieldPath) {
  const leaf = fieldPath.split('.').pop()?.replace(/\[\d+\]$/, '');
  if (!leaf || leaf === '(root)') return null;
  const lines = raw.split(/\r?\n/);
  const needle = `"${leaf}"`;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(needle)) return i + 1;
  }
  return null;
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { validateScenario } = await server.ssrLoadModule('/src/sim/scenarioValidate.ts');
  const files = findJsonFiles(DIRS);
  if (!files.length) {
    console.error('No scenario JSON files found.');
    process.exitCode = 1;
  } else {
    const seenIds = new Map();
    let totalErrors = 0;
    for (const fullPath of files) {
      const rel = path.relative(ROOT, fullPath).replace(/\\/g, '/');
      const raw = fs.readFileSync(fullPath, 'utf8');
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (err) {
        totalErrors++;
        console.error(`ERROR ${rel}: invalid JSON — ${err.message}`);
        continue;
      }
      const issues = validateScenario(parsed, rel);
      if (parsed && typeof parsed.id === 'string') {
        if (seenIds.has(parsed.id)) {
          issues.push({
            file: rel,
            field: 'id',
            message: `duplicate scenario id "${parsed.id}" (already defined in ${seenIds.get(parsed.id)})`,
          });
        } else {
          seenIds.set(parsed.id, rel);
        }
      }
      if (issues.length) {
        totalErrors += issues.length;
        for (const issue of issues) {
          const line = findLine(raw, issue.field);
          const loc = line ? `${issue.file}:${line} (${issue.field})` : `${issue.file} (${issue.field})`;
          const allowed = issue.allowed ? ` Allowed: ${issue.allowed}` : '';
          console.error(`ERROR ${loc}: ${issue.message}.${allowed}`);
        }
      } else {
        console.log(`OK    ${rel} (${parsed.id}: "${parsed.title}")`);
      }
    }
    if (totalErrors > 0) {
      console.error(`\nFound ${totalErrors} error(s) across ${files.length} scenario file(s).`);
      process.exitCode = 1;
    } else {
      console.log(`\nAll ${files.length} scenario file(s) passed.`);
    }
  }
} finally {
  await server.close();
}
