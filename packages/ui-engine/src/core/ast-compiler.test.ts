import assert from 'node:assert/strict';
import test from 'node:test';
import { compilePageDefinition, PageSchemaCompileError } from './ast-compiler.ts';

const validDefinition = {
  schemaVersion: 1,
  nodes: [
    {
      id: 'insured-name',
      type: 'InsuranceInput',
      props: { label: 'Insured name', required: true }
    },
    {
      id: 'risk-level',
      type: 'RiskSelect',
      props: { options: [{ label: 'Standard', value: 'standard' }] },
      visibleWhen: 'values.age >= 18'
    }
  ]
};

test('compiles a valid page and precompiles visibility rules', () => {
  const page = compilePageDefinition(validDefinition);

  assert.equal(page.nodes.length, 2);
  assert.equal(page.getNodeById('risk-level')?.visibleWhen?.evaluate({ values: { age: 20 } }), true);
  assert.equal(page.getNodeById('risk-level')?.visibleWhen?.evaluate({ values: { age: 16 } }), false);
  assert.equal(Object.isFrozen(page.getNodeById('risk-level')?.props), true);
});

test('accepts a multi-step form whose fields belong to step sections', () => {
  const page = compilePageDefinition({
    schemaVersion: 1,
    nodes: [
      { id: 'applicant', type: 'Section', props: { title: 'Applicant', step: true } },
      {
        id: 'name',
        type: 'TextInput',
        sectionId: 'applicant',
        props: { fieldName: 'name', label: 'Name', required: true }
      },
      { id: 'coverage', type: 'Section', props: { title: 'Coverage', step: true } },
      {
        id: 'amount',
        type: 'CurrencyInput',
        sectionId: 'coverage',
        props: { fieldName: 'amount', label: 'Coverage amount', currencyCode: 'CAD' }
      }
    ]
  });

  assert.equal(page.getNodeById('applicant')?.type, 'Section');
  assert.equal(page.getNodeById('coverage')?.type, 'Section');
});

test('rejects incomplete multi-step form section configuration', () => {
  const fields = [{
    id: 'name',
    type: 'TextInput',
    sectionId: 'applicant',
    props: { fieldName: 'name', label: 'Name' }
  }];
  const section = { id: 'applicant', type: 'Section', props: { title: 'Applicant', step: true } };

  assert.throws(() => compilePageDefinition({
    schemaVersion: 1,
    nodes: [section, ...fields]
  }), PageSchemaCompileError);

  assert.throws(() => compilePageDefinition({
    schemaVersion: 1,
    nodes: [
      section,
      { id: 'coverage', type: 'Section', props: { title: 'Coverage' } },
      ...fields
    ]
  }), PageSchemaCompileError);

  assert.throws(() => compilePageDefinition({
    schemaVersion: 1,
    nodes: [
      section,
      { id: 'coverage', type: 'Section', props: { title: 'Coverage', step: true } },
      ...fields,
      { id: 'unassigned', type: 'Checkbox', props: { fieldName: 'unassigned', label: 'Unassigned' } }
    ]
  }), PageSchemaCompileError);
});

test('preserves rule bindings and version metadata generated from Excel', () => {
  const page = compilePageDefinition({
    schemaVersion: 1,
    sourceRuleVersion: 7,
    nodes: [
      {
        id: 'age',
        type: 'InsuranceInput',
        props: {
          fieldName: 'age',
          label: 'Age',
          required: true,
          inputType: 'number',
          min: 0,
          max: 120
        }
      },
      {
        id: 'coverage',
        type: 'CurrencyInput',
        props: {
          fieldName: 'coverageAmount',
          label: 'Coverage amount',
          currencyCode: 'CAD',
          min: 1
        }
      }
    ],
    ruleBindings: {
      ageFieldName: 'age',
      coverageAmountFieldName: 'coverageAmount',
      ageBands: [{
        minAge: 18,
        maxAge: 64,
        premiumRate: 0.012,
        underwritingResult: 'APPROVE'
      }],
      underwritingOutcomes: ['APPROVE']
    }
  });

  assert.equal(page.sourceRuleVersion, 7);
  assert.equal(page.getNodeById('age')?.type, 'InsuranceInput');
  assert.deepEqual(page.ruleBindings?.ageBands[0], {
    minAge: 18,
    maxAge: 64,
    premiumRate: 0.012,
    underwritingResult: 'APPROVE'
  });

  test('compiles the extended field catalog, section placement, and nested values', () => {
    const page = compilePageDefinition({
      schemaVersion: 1,
      nodes: [
        { id: 'details', type: 'Section', props: { title: 'Details', description: 'Applicant data' } },
        { id: 'name', type: 'TextInput', sectionId: 'details', props: { fieldName: 'name', label: 'Name' } },
        { id: 'birth-date', type: 'DateInput', props: { fieldName: 'birthDate', label: 'Birth date' } },
        { id: 'dependents', type: 'NumberInput', props: { fieldName: 'dependents', label: 'Dependents', min: 0 } },
        {
          id: 'contact-method',
          type: 'SelectInput',
          props: {
            fieldName: 'contactMethod',
            label: 'Contact method',
            options: [{ label: 'Email', value: 'email' }]
          }
        },
        {
          id: 'smoking',
          type: 'RadioGroup',
          props: {
            fieldName: 'smoking',
            label: 'Smoking status',
            options: [{ label: 'No', value: 'no' }]
          }
        },
        { id: 'marketing', type: 'Checkbox', props: { fieldName: 'marketing', label: 'Marketing updates' } },
        {
          id: 'consent',
          type: 'ConsentCheckbox',
          props: {
            fieldName: 'consent',
            label: 'I agree',
            required: true,
            termsText: 'Synthetic consent text.'
          }
        },
        { id: 'address', type: 'AddressGroup', props: { fieldName: 'address', label: 'Address' } },
        {
          id: 'beneficiaries',
          type: 'RepeatableGroup',
          props: {
            fieldName: 'beneficiaries',
            label: 'Beneficiaries',
            maxItems: 3,
            fields: [{ key: 'name', label: 'Name', type: 'text' }]
          }
        }
      ]
    });

    assert.equal(page.nodes[0].type, 'Section');
    assert.equal(page.nodes[1].sectionId, 'details');
    assert.equal(Object.isFrozen(page.getNodeById('beneficiaries')?.props), true);
    assert.equal(Object.isFrozen(page.getNodeById('beneficiaries')?.props.fields), true);
    assert.equal(page.nodes.length, 10);
  });

  test('rejects duplicate field names, unknown sections, and non-numeric rule bindings', () => {
    const base = {
      schemaVersion: 1,
      sourceRuleVersion: 1,
      ruleBindings: {
        ageFieldName: 'age',
        coverageAmountFieldName: 'coverage',
        ageBands: [{ minAge: 18, maxAge: 64, premiumRate: 0.01, underwritingResult: 'APPROVE' }],
        underwritingOutcomes: ['APPROVE']
      },
      nodes: [
        { id: 'age', type: 'NumberInput', props: { fieldName: 'age', label: 'Age', min: 0, max: 120 } },
        { id: 'coverage', type: 'CurrencyInput', props: { fieldName: 'coverage', label: 'Coverage', currencyCode: 'CAD' } }
      ]
    };

    assert.throws(() => compilePageDefinition({
      ...base,
      nodes: [
        ...base.nodes,
        { id: 'duplicate-age', type: 'TextInput', props: { fieldName: 'age', label: 'Other age' } }
      ]
    }), PageSchemaCompileError);

    assert.throws(() => compilePageDefinition({
      ...base,
      nodes: [
        ...base.nodes,
        { id: 'orphan', type: 'TextInput', sectionId: 'missing', props: { fieldName: 'orphan', label: 'Orphan' } }
      ]
    }), PageSchemaCompileError);

    assert.throws(() => compilePageDefinition({
      ...base,
      ruleBindings: { ...base.ruleBindings, ageFieldName: 'name' },
      nodes: [
        { id: 'name', type: 'TextInput', props: { fieldName: 'name', label: 'Name' } },
        base.nodes[1]
      ]
    }), PageSchemaCompileError);

    assert.throws(() => compilePageDefinition({
      schemaVersion: 1,
      nodes: [{
        id: 'consent',
        type: 'ConsentCheckbox',
        props: {
          fieldName: 'consent',
          label: 'I agree',
          required: true,
          termsText: 'Terms',
          termsUrl: 'http://example.test/terms'
        }
      }]
    }), PageSchemaCompileError);

    assert.throws(() => compilePageDefinition({
      schemaVersion: 1,
      nodes: [{
        id: 'beneficiaries',
        type: 'RepeatableGroup',
        props: {
          fieldName: 'beneficiaries',
          label: 'Beneficiaries',
          fields: [
            { key: 'name', label: 'Name', type: 'text' },
            { key: 'name', label: 'Other name', type: 'text' }
          ]
        }
      }]
    }), PageSchemaCompileError);
  });

  test('compiles cross-field validations and hierarchical dropdown options', () => {
    const page = compilePageDefinition({
      schemaVersion: 1,
      nodes: [
        {
          id: 'country',
          type: 'SelectInput',
          props: {
            fieldName: 'country',
            label: 'Country',
            options: [{ label: 'Canada', value: 'CA' }]
          }
        },
        {
          id: 'province',
          type: 'SelectInput',
          props: {
            fieldName: 'province',
            label: 'Province',
            options: [{ label: 'Ontario', value: 'ON' }],
            dependsOnFieldName: 'country',
            optionsByParentValue: {
              CA: [{ label: 'Ontario', value: 'ON' }]
            }
          },
          validationRules: [{
            expression: 'values.province != ""',
            message: 'Select a province.'
          }]
        }
      ]
    });

    const province = page.getNodeById('province');
    assert.equal(province?.type, 'SelectInput');
    assert.equal(province?.type === 'SelectInput' && province.validationRules?.[0]?.evaluate({
      values: { province: 'ON' }
    }), true);
    assert.equal(province?.type === 'SelectInput' && province.validationRules?.[0]?.evaluate({
      values: { province: '' }
    }), false);
    assert.equal(province?.type === 'SelectInput' && province.props.optionsByParentValue?.CA?.[0]?.value, 'ON');
  });

  test('rejects invalid cascade references and validation expressions', () => {
    assert.throws(() => compilePageDefinition({
      schemaVersion: 1,
      nodes: [{
        id: 'region',
        type: 'SelectInput',
        props: {
          fieldName: 'region',
          label: 'Region',
          options: [{ label: 'Ontario', value: 'ON' }],
          dependsOnFieldName: 'country',
          optionsByParentValue: {
            US: [{ label: 'Ontario', value: 'ON' }]
          }
        }
      }]
    }), PageSchemaCompileError);

    assert.throws(
      () => compilePageDefinition({
        schemaVersion: 1,
        nodes: [{
          id: 'coverage',
          type: 'CurrencyInput',
          props: { fieldName: 'coverage', label: 'Coverage', currencyCode: 'CAD' },
          validationRules: [{ expression: 'values.coverage === 1000', message: 'Invalid expression.' }]
        }]
      }),
      (error: unknown) =>
        error instanceof PageSchemaCompileError &&
        error.issues[0] === 'nodes.0.validationRules.0.expression'
    );
  });
});

test('rejects duplicate ids, unknown components, and unknown component props', () => {
  assert.throws(
    () => compilePageDefinition({
      schemaVersion: 1,
      nodes: [validDefinition.nodes[0], { ...validDefinition.nodes[0] }]
    }),
    PageSchemaCompileError
  );
  assert.throws(
    () => compilePageDefinition({
      schemaVersion: 1,
      nodes: [{ id: 'unknown', type: 'ArbitraryComponent', props: {} }]
    }),
    PageSchemaCompileError
  );
  assert.throws(
    () => compilePageDefinition({
      schemaVersion: 1,
      nodes: [{
        id: 'insured-name',
        type: 'InsuranceInput',
        props: { label: 'Name', onClick: 'alert(1)' }
      }]
    }),
    PageSchemaCompileError
  );
});

test('reports invalid visibility expressions with their node path', () => {
  assert.throws(
    () => compilePageDefinition({
      schemaVersion: 1,
      nodes: [{
        id: 'risk-level',
        type: 'RiskSelect',
        props: { options: [{ label: 'Standard', value: 'standard' }] },
        visibleWhen: 'values.age.constructor'
      }]
    }),
    (error: unknown) =>
      error instanceof PageSchemaCompileError &&
      error.issues[0] === 'nodes.0.visibleWhen'
  );
});
