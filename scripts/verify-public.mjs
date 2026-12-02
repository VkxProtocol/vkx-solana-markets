import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORBIDDEN_PATTERNS = [
  new RegExp('-----BEGIN [A-Z ]*PRI' + 'VATE KEY-----'),
  new RegExp('CG-[A-Za-z0-9]{16,}'),
  new RegExp('mh_' + 'live_[A-Za-z0-9]{10,}'),
  new RegExp('api\\.' + 'vkinha\\.com', 'i'),
  new RegExp('vkxtech\\.com\\.br/' + 'admin', 'i'),
  new RegExp('firebase-' + 'adminsdk', 'i'),
  new RegExp('129\\.121\\.' + '54\\.85'),
  new RegExp('host' + 'gator', 'i'),
];

let errors = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist' || entry.name === 'artifacts') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (entry.name === '.env' || (entry.name.startsWith('.env.') && entry.name !== '.env.example')) {
      const giPath = path.join(ROOT, '.gitignore');
      const giText = fs.existsSync(giPath) ? fs.readFileSync(giPath, 'utf8') : '';
      const ignoredLocally = giText.includes('.env.*') || giText.includes(entry.name);
      if (!ignoredLocally) {
        console.error(`FORBIDDEN UNIGNORED ENV FILE: ${path.relative(ROOT, full)}`);
        errors++;
      }
      continue;
    }
    if (/\.(ts|js|mjs|cjs|json|md|html|yml|yaml|py)$/i.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      for (const rx of FORBIDDEN_PATTERNS) {
        if (rx.test(text)) {
          console.error(`SECRET/INTERNAL PATTERN MATCH in ${path.relative(ROOT, full)}: ${rx}`);
          errors++;
        }
      }
    }
  }
}

walk(ROOT);
if (errors > 0) process.exit(1);
console.log('verify:public passed — zero secrets or private VKX artifacts detected.');
