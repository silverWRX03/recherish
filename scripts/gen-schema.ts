// Writes packages/schema/json-schema/project.v1.schema.json from the Zod source (O9), and beside it the
// sample boxes both languages' tests check. A unit test fails if either committed file is stale.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as z from 'zod';
import { ProjectForJsonSchema } from '../packages/schema/src/index.ts';
import { samples } from '../packages/schema/test/samples.ts';

const out = new URL('../packages/schema/json-schema/', import.meta.url);
mkdirSync(out, { recursive: true });
function write(name: string, data: unknown) {
  const file = new URL(name, out);
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${file.pathname}`);
}
write('project.v1.schema.json', z.toJSONSchema(ProjectForJsonSchema));
write('project.v1.samples.json', samples());
