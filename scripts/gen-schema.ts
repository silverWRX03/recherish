// Writes packages/schema/json-schema/project.v1.schema.json from the Zod source (O9).
// A unit test fails if the committed file is stale.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as z from 'zod';
import { ProjectForJsonSchema } from '../packages/schema/src/index.ts';

const out = new URL('../packages/schema/json-schema/', import.meta.url);
mkdirSync(out, { recursive: true });
const file = new URL('project.v1.schema.json', out);
writeFileSync(file, `${JSON.stringify(z.toJSONSchema(ProjectForJsonSchema), null, 2)}\n`);
console.log(`wrote ${file.pathname}`);
