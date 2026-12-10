import { describe, expect, it } from 'vitest';
import type { MouContent } from './mou.models';
import { mouContentChanged, myMouStatusText, nextClause, toMouContent, toMouForm } from './mou.util';

const content: MouContent = {
  title: 'MEMORANDUM OF UNDERSTANDING',
  subtitle: '{scheme}',
  opening: [{ text: 'BETWEEN', align: 'center', bold: true }],
  recitalsTitle: 'WHEREAS:',
  recitals: [{ letter: 'A', text: 'First.' }, { letter: 'B', text: 'Second.' }],
  agreeLine: null,
  articles: [{ title: 'ARTICLE 1', items: [{ no: '1.1', text: 'Clause.', kind: 'clause', level: 1 }] }],
  closing: null
};

describe('mou.util', () => {
  it('round-trips the text and sees no change', () => {
    const form = toMouForm(content);
    expect(mouContentChanged(form, content)).toBe(false);
    expect(toMouContent(form).agreeLine).toBeNull();
  });

  it('drops empty items, trims and re-letters the recitals', () => {
    const form = toMouForm(content);
    form.recitals.splice(0, 1);
    form.recitals.push({ letter: 'Z', text: '  Third. ' }, { letter: '', text: '   ' });
    form.articles.push({ title: '', items: [] });
    const saved = toMouContent(form);
    expect(saved.recitals).toEqual([{ letter: 'A', text: 'Second.' }, { letter: 'B', text: 'Third.' }]);
    expect(saved.articles).toHaveLength(1);
    expect(mouContentChanged(form, content)).toBe(true);
  });

  it('numbers a new clause after the last numbered one', () => {
    expect(nextClause({ title: 'A', items: [{ no: '2.1.17', text: 'x', kind: 'clause', level: 2 }] }).no).toBe('2.1.18');
    expect(nextClause({ title: 'A', items: [] })).toEqual({ no: null, text: '', kind: 'clause', level: 2 });
  });

  it('tells the agency what to do next', () => {
    expect(myMouStatusText('Pending', false, false)).toContain('not published');
    expect(myMouStatusText('Rejected', true, false)).toContain('Upload the corrected');
    expect(myMouStatusText('Accepted', true, true)).toContain('withdrawn');
  });
});
