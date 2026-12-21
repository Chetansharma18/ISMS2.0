import { notAdded } from './configure-eoi-form.component';

describe('notAdded (the "+ Add Document / Annexure" choices)', () => {
  it('offers the linked items not added yet, ignoring case and spaces', () => {
    expect(notAdded(['PAN Card', 'GST Certificate', 'Annexure-1'], [' pan card ', 'Annexure-1'])).toEqual(['GST Certificate']);
    expect(notAdded(['PAN Card'], [])).toEqual(['PAN Card']);
    expect(notAdded([], ['PAN Card'])).toEqual([]);
  });
});
