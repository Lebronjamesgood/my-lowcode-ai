import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { createServer } from 'vite';
import { compilePageDefinition } from '../../../packages/ui-engine/src/core/ast-compiler.ts';

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
const fixturePath = path.join(
  repositoryRoot,
  'packages',
  'shared-contract',
  'test-fixtures',
  'ai-schema-renderable-page.json'
);
const viteConfigPath = fileURLToPath(new URL('../vite.config.ts', import.meta.url));

let viteServer;
let SchemaFormRenderer;

before(async () => {
  viteServer = await createServer({
    root: repositoryRoot,
    configFile: viteConfigPath,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error'
  });
  ({ SchemaFormRenderer } = await viteServer.ssrLoadModule(
    '/packages/ui-engine/src/renderer/SchemaFormRenderer.tsx'
  ));
});

after(async () => {
  await viteServer?.close();
});

test('compiles and renders every supported component from the shared AI Schema fixture', async () => {
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8'));
  const page = compilePageDefinition(fixture);
  const markup = await renderMarkup(createElement(SchemaFormRenderer, {
    page,
    values: {
      beneficiaries: [{ name: '', age: 0, since: '', relationship: '' }]
    },
    onValueChange: () => {}
  }));

  for (const expectedLabel of [
    'Applicant details',
    'Legacy age',
    'Applicant name',
    'Number of dependents',
    'Coverage amount',
    'Date of birth',
    'Contact method',
    'Smoking status',
    'Marketing updates',
    'I agree to the terms',
    'Synthetic consent text.',
    'Applicant address',
    'Beneficiaries',
    'Beneficiary name',
    'Beneficiary age',
    'Beneficiary date',
    'Relationship',
    'Child',
    'risk-level',
    'Standard'
  ]) {
    assert.ok(markup.includes(expectedLabel), `Expected rendered markup to include "${expectedLabel}"`);
  }
  assert.doesNotMatch(markup, /Loading field/);
  assert.match(markup, /name="applicantName"/);
  assert.match(markup, /name="coverage"/);
});

test('renders visibility and dependent option behavior from compiled expressions', async () => {
  const visibilityPage = compilePageDefinition({
    schemaVersion: 1,
    nodes: [
      {
        id: 'show-contact',
        type: 'Checkbox',
        props: { fieldName: 'showContact', label: 'Show contact details' }
      },
      {
        id: 'email',
        type: 'TextInput',
        props: { fieldName: 'email', label: 'Email address' },
        visibleWhen: 'values.showContact == true'
      }
    ]
  });
  const hiddenMarkup = await renderMarkup(createElement(SchemaFormRenderer, {
    page: visibilityPage,
    values: { showContact: false },
    onValueChange: () => {}
  }));
  const visibleMarkup = await renderMarkup(createElement(SchemaFormRenderer, {
    page: visibilityPage,
    values: { showContact: true },
    onValueChange: () => {}
  }));

  assert.doesNotMatch(hiddenMarkup, /Email address/);
  assert.match(visibleMarkup, /Email address/);

  const cascadePage = compilePageDefinition({
    schemaVersion: 1,
    nodes: [
      {
        id: 'country',
        type: 'SelectInput',
        props: {
          fieldName: 'country',
          label: 'Country',
          options: [
            { label: 'Canada', value: 'CA' },
            { label: 'United States', value: 'US' }
          ]
        }
      },
      {
        id: 'province',
        type: 'SelectInput',
        props: {
          fieldName: 'province',
          label: 'Province',
          options: [{ label: 'Select a province', value: 'placeholder' }],
          dependsOnFieldName: 'country',
          optionsByParentValue: {
            CA: [{ label: 'Ontario', value: 'ON' }],
            US: [{ label: 'California', value: 'CA' }]
          }
        }
      }
    ]
  });
  const cascadeMarkup = await renderMarkup(createElement(SchemaFormRenderer, {
    page: cascadePage,
    values: { country: 'CA', province: 'ON' },
    onValueChange: () => {}
  }));

  assert.match(cascadeMarkup, /Ontario/);
  assert.doesNotMatch(cascadeMarkup, /California/);
});

function renderMarkup(element) {
  return new Promise((resolve, reject) => {
    let markup = '';
    let renderError;
    let stream;
    const output = new PassThrough();

    output.setEncoding('utf8');
    output.on('data', chunk => {
      markup += chunk;
    });
    output.on('error', reject);
    output.on('end', () => {
      if (renderError) {
        reject(renderError);
      } else {
        resolve(markup);
      }
    });

    stream = renderToPipeableStream(element, {
      onAllReady() {
        if (renderError) {
          reject(renderError);
          return;
        }
        stream.pipe(output);
      },
      onShellError: reject,
      onError(error) {
        renderError ??= error;
      }
    });
  });
}
