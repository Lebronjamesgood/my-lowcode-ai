import { useState } from 'react';
import { compilePageDefinition } from '../../../../../packages/ui-engine/src/core/ast-compiler.ts';
import { SchemaFormRenderer } from '../../../../../packages/ui-engine/src/renderer/SchemaFormRenderer.tsx';
import type { FormValue } from '../../../../../packages/ui-engine/src/renderer/form-value.ts';
import './ComponentGalleryPage.css';

const galleryPage = compilePageDefinition({
  schemaVersion: 1,
  nodes: [
    {
      id: 'personal-section',
      type: 'Section',
      props: {
        title: 'Applicant details',
        description: 'Synthetic data only. This page is a local component preview.',
        step: true
      }
    },
    {
      id: 'full-name',
      type: 'TextInput',
      sectionId: 'personal-section',
      props: {
        fieldName: 'fullName',
        label: 'Full name',
        required: true,
        placeholder: 'e.g. Alex Morgan',
        maxLength: 120
      }
    },
    {
      id: 'email',
      type: 'TextInput',
      sectionId: 'personal-section',
      props: {
        fieldName: 'email',
        label: 'Email address',
        inputType: 'email',
        required: true,
        helpText: 'Used only to demonstrate the email input variant.'
      }
    },
    {
      id: 'phone',
      type: 'TextInput',
      sectionId: 'personal-section',
      props: {
        fieldName: 'phone',
        label: 'Phone number',
        inputType: 'tel',
        placeholder: '+1 555 0100'
      }
    },
    {
      id: 'birth-date',
      type: 'DateInput',
      sectionId: 'personal-section',
      props: {
        fieldName: 'birthDate',
        label: 'Date of birth',
        required: true,
        helpText: 'Generic date field; it is not mapped to the current age-based rules.'
      }
    },
    {
      id: 'coverage-section',
      type: 'Section',
      props: {
        title: 'Coverage and preferences',
        description: 'Review your requested coverage and application preferences.',
        step: true
      }
    },
    {
      id: 'coverage',
      type: 'CurrencyInput',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'coverageAmount',
        label: 'Requested coverage',
        currencyCode: 'CAD',
        min: 1000,
        max: 1000000,
        fractionDigits: 0
      },
      validationRules: [{
        expression: 'values.coverageAmount >= 10000 && values.coverageAmount <= 1000000',
        message: 'Coverage must be between CAD 10,000 and CAD 1,000,000.'
      }]
    },
    {
      id: 'dependents-count',
      type: 'NumberInput',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'dependentsCount',
        label: 'Number of dependents',
        min: 0,
        max: 20,
        fractionDigits: 0
      }
    },
    {
      id: 'contact-preference',
      type: 'SelectInput',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'contactPreference',
        label: 'Preferred contact method',
        options: [
          { label: 'Email', value: 'email' },
          { label: 'Phone', value: 'phone' },
          { label: 'Mail', value: 'mail' }
        ]
      }
    },
    {
      id: 'smoking-status',
      type: 'RadioGroup',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'smokingStatus',
        label: 'Do you currently smoke?',
        direction: 'horizontal',
        options: [
          { label: 'Yes', value: 'yes' },
          { label: 'No', value: 'no' }
        ]
      }
    },
    {
      id: 'has-dependents',
      type: 'Checkbox',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'hasDependents',
        label: 'I have dependents to include'
      }
    },
    {
      id: 'address',
      type: 'AddressGroup',
      sectionId: 'personal-section',
      props: {
        fieldName: 'address',
        label: 'Residential address',
        required: true,
        includeLine2: true,
        countryOptions: [
          { label: 'Canada', value: 'CA' },
          { label: 'United States', value: 'US' }
        ]
      }
    },
    {
      id: 'country',
      type: 'SelectInput',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'country',
        label: 'Country for cascading selection',
        options: [
          { label: 'Canada', value: 'CA' },
          { label: 'United States', value: 'US' }
        ]
      }
    },
    {
      id: 'province',
      type: 'SelectInput',
      sectionId: 'coverage-section',
      visibleWhen: 'values.country == "CA" || values.country == "US"',
      props: {
        fieldName: 'province',
        label: 'Province / state',
        dependsOnFieldName: 'country',
        options: [
          { label: 'Ontario', value: 'CA-ON' },
          { label: 'British Columbia', value: 'CA-BC' },
          { label: 'New York', value: 'US-NY' }
        ],
        optionsByParentValue: {
          CA: [
            { label: 'Ontario', value: 'CA-ON' },
            { label: 'British Columbia', value: 'CA-BC' }
          ],
          US: [{ label: 'New York', value: 'US-NY' }]
        }
      }
    },
    {
      id: 'city',
      type: 'SelectInput',
      sectionId: 'coverage-section',
      visibleWhen: 'values.province == "CA-ON" || values.province == "CA-BC" || values.province == "US-NY"',
      props: {
        fieldName: 'city',
        label: 'City',
        dependsOnFieldName: 'province',
        options: [
          { label: 'Toronto', value: 'toronto' },
          { label: 'Vancouver', value: 'vancouver' },
          { label: 'New York City', value: 'new-york-city' }
        ],
        optionsByParentValue: {
          'CA-ON': [{ label: 'Toronto', value: 'toronto' }],
          'CA-BC': [{ label: 'Vancouver', value: 'vancouver' }],
          'US-NY': [{ label: 'New York City', value: 'new-york-city' }]
        }
      }
    },
    {
      id: 'beneficiaries',
      type: 'RepeatableGroup',
      sectionId: 'coverage-section',
      visibleWhen: 'values.hasDependents == true',
      props: {
        fieldName: 'beneficiaries',
        label: 'Beneficiaries',
        minItems: 0,
        maxItems: 5,
        addButtonLabel: 'Add beneficiary',
        fields: [
          { key: 'name', label: 'Beneficiary name', type: 'text', required: true },
          { key: 'share', label: 'Share (%)', type: 'number', min: 0, max: 100 }
        ]
      }
    },
    {
      id: 'privacy-consent',
      type: 'ConsentCheckbox',
      sectionId: 'coverage-section',
      props: {
        fieldName: 'privacyConsent',
        label: 'I agree to the privacy notice for this demo.',
        required: true,
        termsText: 'This local gallery does not submit or persist the information you enter.'
      }
    }
  ]
});

const initialValues: Record<string, FormValue> = {
  fullName: '',
  email: '',
  phone: '',
  birthDate: '',
  coverageAmount: 100000,
  dependentsCount: 0,
  contactPreference: '',
  country: '',
  province: '',
  city: '',
  smokingStatus: undefined,
  hasDependents: false,
  address: {},
  beneficiaries: [],
  privacyConsent: false
};

export function ComponentGalleryPage() {
  const [values, setValues] = useState(initialValues);
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  function updateValue(fieldName: string, value: FormValue) {
    setValues(current => ({ ...current, [fieldName]: value }));
  }

  function resetValues() {
    setValues({ ...initialValues, address: {}, beneficiaries: [] });
  }

  return (
    <main className="component-gallery">
      <header className="component-gallery__header">
        <div>
          <a href="/">← Home</a>
          <h1>Schema component gallery</h1>
          <p>Preview the supported form controls and inspect their structured values.</p>
        </div>
        <button type="button" className="component-gallery__reset" onClick={resetValues}>
          Reset demo
        </button>
      </header>

      <div className="component-gallery__layout">
        <section className="component-gallery__panel" aria-label="Interactive component preview">
          <SchemaFormRenderer
            page={galleryPage}
            values={values}
            onValueChange={updateValue}
            showValidationErrors={showValidationErrors}
          />
          <button type="button" className="component-gallery__validate" onClick={() => setShowValidationErrors(true)}>
            Validate sample
          </button>
        </section>
        <aside className="component-gallery__panel component-gallery__values">
          <h2>Form values</h2>
          <p>Address values are objects; repeatable entries are arrays of objects.</p>
          <pre aria-live="polite">{JSON.stringify(values, null, 2)}</pre>
        </aside>
      </div>
    </main>
  );
}
