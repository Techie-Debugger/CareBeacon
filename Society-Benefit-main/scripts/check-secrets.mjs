import fs from 'node:fs';
import path from 'node:path';

const IGNORE_DIRS = new Set([
  'node_modules',
  '.next',
  '.git',
  'coverage',
  'playwright-report',
  'test-results',
  '.stryker-tmp',
]);

const SECRET_PATTERNS = [
  { name: 'Google AI API Key', regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'Private Key Header', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Hardcoded Bearer Token', regex: /Bearer\s+[A-Za-z0-9._-]{24,}/g },
];

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (/\.(ts|tsx|js|mjs|cjs|json|yml|yaml|md|env.*)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const findings = [];
for (const file of walk(process.cwd())) {
  const rel = path.relative(process.cwd(), file);
  if (
    rel === '.env.example' ||
    rel === 'scripts/check-secrets.mjs' ||
    rel === 'scripts\\check-secrets.mjs'
  ) {
    continue;
  }
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of SECRET_PATTERNS) {
    const matches = content.match(pattern.regex);
    if (matches) {
      findings.push(`${rel}: matched ${pattern.name}`);
    }
  }
}

if (findings.length > 0) {
  console.error('Potential secrets detected:');
  for (const f of findings) {
    console.error(` - ${f}`);
  }
  process.exit(1);
}

console.log('Secret scan passed: zero hardcoded credential patterns found.');
