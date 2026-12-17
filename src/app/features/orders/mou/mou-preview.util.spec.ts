import { describe, expect, it } from 'vitest';
import { isEmptyPreview, mouPreview, segmentsOf } from './mou-preview.util';

describe('MoU preview', () => {
  it('splits bold parts, placeholders and blanks', () => {
    expect(segmentsOf('made on {blankShort} day of **{scheme}** at Jaipur', { scheme: 'Scheme 1' })).toEqual([
      { kind: 'text', text: 'made on ' },
      { kind: 'blank', text: '', width: 'short' },
      { kind: 'text', text: ' day of ' },
      { kind: 'value', text: 'Scheme 1' },
      { kind: 'text', text: ' at Jaipur' }
    ]);
    expect(segmentsOf('EOI {eoiRef}')).toEqual([
      { kind: 'text', text: 'EOI ' },
      { kind: 'placeholder', text: '{eoiRef}' }
    ]);
    expect(segmentsOf('**Party A** and B')).toEqual([
      { kind: 'bold', text: 'Party A' },
      { kind: 'text', text: ' and B' }
    ]);
  });

  it('lays out the MoU text and skips empty items', () => {
    const p = mouPreview({
      title: 'MEMORANDUM OF UNDERSTANDING',
      opening: [{ text: 'Opening', align: 'center', bold: true }, { text: '  ' }],
      recitals: [{ text: 'First' }, { letter: 'X', text: 'Second' }],
      articles: [{ title: 'Article 1', items: [{ no: '1.1', text: 'Clause', kind: 'clause', level: '3' }, { text: 'Sub', kind: 'heading' }] }]
    });
    expect(p.opening).toEqual([{ segments: [{ kind: 'text', text: 'Opening' }], align: 'center', bold: true }]);
    expect(p.recitals.map(r => r.letter)).toEqual(['A', 'X']);
    expect(p.articles[0].clauses).toEqual([
      { no: '1.1', segments: [{ kind: 'text', text: 'Clause' }], heading: false, level: 3 },
      { no: '', segments: [{ kind: 'text', text: 'Sub' }], heading: true, level: 2 }
    ]);
    expect(isEmptyPreview(p)).toBe(false);
    expect(isEmptyPreview(mouPreview({}))).toBe(true);
  });
});
