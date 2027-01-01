import { ApiError } from '../../../../core/http/api-error';
import type { EoiApplicationForm, EoiFormField } from '../scheme-form/eoi-apply.model';
import {
  FORM_ERROR,
  canAddRow,
  canRemoveRow,
  displayValue,
  formErrorsFrom,
  formPayload,
  initialFormValues,
  tableRows,
  withCell,
  withRowAdded,
  withRowRemoved,
  withoutTableErrors
} from './eoi-form.util';

const financials: EoiFormField = {
  fieldKey: 'financials',
  label: 'Financial Details',
  fieldType: 'table',
  minRows: 3,
  maxRows: 3,
  fixedRows: true,
  columns: [
    { fieldKey: 'financialYear', label: 'Financial Year', fieldType: 'text' },
    { fieldKey: 'totalTurnover', label: 'Total Turnover', fieldType: 'number' }
  ]
};

const placements: EoiFormField = {
  fieldKey: 'trainingPlacements',
  label: 'Training & Placement',
  fieldType: 'table',
  isRequired: true,
  maxRows: 2,
  columns: [
    { fieldKey: 'sector', label: 'Sector', fieldType: 'text' },
    { fieldKey: 'trained', label: 'Trained', fieldType: 'number' },
    { fieldKey: 'proofDocument', label: 'Supporting Proof', fieldType: 'file' }
  ]
};

const blacklisted: EoiFormField = {
  fieldKey: 'isBlacklisted',
  label: 'Blacklisted?',
  fieldType: 'radio',
  options: [
    { label: 'Yes', value: 'Yes' },
    { label: 'No', value: 'No' }
  ]
};

const netWorth: EoiFormField = { fieldKey: 'netWorth', label: 'Net Worth', fieldType: 'number' };
const heading: EoiFormField = { fieldKey: 'h1', label: 'Heading', fieldType: 'heading' };

const fields = [blacklisted, netWorth, heading, financials, placements];

describe('eoi-form.util tables', () => {
  it('pads a fixed table to its rows and a free table to one row', () => {
    expect(tableRows(financials, null).length).toBe(3);
    expect(tableRows(placements, undefined)).toEqual([{}]);
    expect(tableRows(placements, [{ sector: 'IT' }, { sector: 'Health' }]).length).toBe(2);
  });

  it('adds and removes rows within the limits; a fixed table never changes', () => {
    let values = initialFormValues({ fields, answers: {}, files: [] } as unknown as EoiApplicationForm);
    expect(canAddRow(financials, tableRows(financials, values['financials']))).toBe(false);
    expect(canRemoveRow(financials, tableRows(financials, values['financials']))).toBe(false);

    values = withRowAdded(values, placements);
    expect((values['trainingPlacements'] as unknown[]).length).toBe(2);
    expect(withRowAdded(values, placements)).toBe(values); // maxRows 2
    values = withRowRemoved(values, placements, 0);
    expect((values['trainingPlacements'] as unknown[]).length).toBe(1);
    expect(withRowRemoved(values, placements, 0)).toBe(values); // keeps one row to type in
  });

  it('sets one cell', () => {
    const values = withCell({}, placements, 0, 'proofDocument', 12);
    expect(values['trainingPlacements']).toEqual([{ proofDocument: 12 }]);
  });
});

describe('formPayload', () => {
  it('sends typed answers, leaves out headings and empty free rows, keeps fixed rows', () => {
    const body = formPayload(fields, {
      isBlacklisted: 'No',
      netWorth: '1500.5',
      h1: 'x',
      financials: [{ financialYear: '2024-25', totalTurnover: '10' }],
      trainingPlacements: [{ sector: 'IT', trained: '5', proofDocument: 7 }, { sector: '', trained: '' }]
    });
    expect(body['h1']).toBeUndefined();
    expect(body['netWorth']).toBe(1500.5);
    expect(body['financials']).toEqual([
      { financialYear: '2024-25', totalTurnover: 10 },
      { financialYear: null, totalTurnover: null },
      { financialYear: null, totalTurnover: null }
    ]);
    expect(body['trainingPlacements']).toEqual([{ sector: 'IT', trained: 5, proofDocument: 7 }]);
  });
});

describe('formErrorsFrom', () => {
  it('maps the backend paths to the form keys', () => {
    const error = new ApiError(400, 'Invalid', undefined, [], undefined, undefined, [
      { field: 'answers.TrainingPlacements[0].Sector', message: 'Sector is required.' },
      { field: 'netWorth', message: 'Net Worth: enter a number.' },
      { field: 'somethingElse', message: 'General problem.' }
    ]);
    expect(formErrorsFrom(error, fields)).toEqual({
      'trainingPlacements[0].sector': 'Sector is required.',
      netWorth: 'Net Worth: enter a number.',
      [FORM_ERROR]: 'General problem.'
    });
    expect(formErrorsFrom(new Error('x'), fields)).toEqual({});
  });

  it('drops the errors of a table whose rows moved', () => {
    expect(withoutTableErrors({ 'trainingPlacements[1].sector': 'x', trainingPlacements: 'y', netWorth: 'z' }, 'trainingPlacements')).toEqual({
      netWorth: 'z'
    });
  });
});

describe('displayValue', () => {
  it('shows labels, numbers, files and empty answers', () => {
    expect(displayValue(blacklisted, 'Yes')).toBe('Yes');
    expect(displayValue(netWorth, 150000)).toBe('1,50,000');
    expect(displayValue(netWorth, null)).toBe('-');
    const proof = placements.columns![2];
    expect(displayValue(proof, 3, [{ id: 3, field: 'trainingPlacements.proofDocument', fileName: 'proof.pdf', sizeBytes: 1, url: '' }])).toBe('proof.pdf');
  });
});
