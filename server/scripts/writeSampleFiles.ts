// Writes the sample district's export files to sample-data/ so they can be uploaded by hand.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleAssessments, sampleRoster } from '../src/connect/sampleData.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../sample-data');
for (const [dir, files] of [
  ['roster', sampleRoster()],
  ['fall', sampleAssessments('fall')],
  ['winter', sampleAssessments('winter')],
] as const) {
  fs.mkdirSync(path.join(root, dir), { recursive: true });
  for (const f of files) fs.writeFileSync(path.join(root, dir, f.name), f.text);
}
console.log(`Wrote sample files to ${root}`);
