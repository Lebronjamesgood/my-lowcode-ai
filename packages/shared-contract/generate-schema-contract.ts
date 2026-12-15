import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { CatalogSchema } from './src/catalog.ts';
import { PageDefinitionSchema } from '../ui-engine/src/core/ast-compiler.ts';

const outputDirectory = fileURLToPath(new URL('./schema/', import.meta.url));
mkdirSync(outputDirectory, { recursive: true });

writeFileSync(
  `${outputDirectory}component-catalog.schema.json`,
  `${JSON.stringify(z.toJSONSchema(CatalogSchema, { target: 'draft-2020-12' }), null, 2)}\n`
);
writeFileSync(
  `${outputDirectory}page-definition.schema.json`,
  `${JSON.stringify(z.toJSONSchema(PageDefinitionSchema, {
    target: 'draft-2020-12',
    unrepresentable: 'any'
  }), null, 2)}\n`
);
