import { NO_PINS, collectActionLegend, findRowViewControl, fitColumnTexts, fitColumns, readCellTexts, tablePins } from './table.component';
import { TableColumn } from './table.types';

describe('tablePins', () => {
  const columns: TableColumn[] = [
    { key: 'sNo', label: 'S. No.' }, { key: 'refNo', label: 'EOI Reference No.' }, { key: 'scheme', label: 'Scheme Name' },
    { key: 'date', label: 'Date of Closing' }, { key: 'viewAction', label: 'Action', type: 'custom' }
  ];
  const base = { enabled: true, columns, widths: [64, 160.6, 340, 120, 200], scrollLeft: 0, scrollWidth: 1200, clientWidth: 800, viewportWidth: 1280 };

  it('pins S. No. + the reference on the left and the Action column on the right while the table overflows', () => {
    expect(tablePins(base)).toEqual({ left: 2, right: true, offset: 64, shadowLeft: false, shadowRight: true });
    expect(tablePins({ ...base, scrollLeft: 400 })).toMatchObject({ shadowLeft: true, shadowRight: false });
  });

  it('pins nothing when the table fits, is small or is switched off', () => {
    expect(tablePins({ ...base, scrollWidth: 800 })).toEqual(NO_PINS);
    expect(tablePins({ ...base, enabled: false })).toEqual(NO_PINS);
    expect(tablePins({ ...base, columns: columns.slice(0, 3), widths: [64, 160, 340] })).toEqual(NO_PINS);
  });

  it('keeps a wide second column scrolling, and skips the right pin on phones or without an action column', () => {
    expect(tablePins({ ...base, widths: [64, 420, 340, 120, 200] }).left).toBe(1);
    expect(tablePins({ ...base, viewportWidth: 390 }).right).toBe(false);
    expect(tablePins({ ...base, columns: [...columns.slice(0, 4), { key: 'status', label: 'Status' }] }).right).toBe(false);
  });
});

describe('readCellTexts / fitColumnTexts', () => {
  it('reads rendered cells (custom templates included) and keeps a value with its badge on one line', () => {
    const table = document.createElement('table');
    table.innerHTML = `<tbody>
      <tr aria-hidden="true"><td></td><td></td></tr>
      <tr><td><span>v2</span> <span>Current</span></td><td>Annexure-10: Details of Working Experience in Relevant Sector</td></tr>
      <tr><td colspan="2">No records</td></tr>
    </tbody>`;
    const columns = [{ key: 'version', label: 'Version' }, { key: 'name', label: 'Name' }];
    const texts = readCellTexts(table.querySelector('tbody')!, columns);
    expect(texts).toEqual({ version: ['v2 Current'], name: ['Annexure-10: Details of Working Experience in Relevant Sector'] });
    const fit = fitColumnTexts(columns, texts);
    expect(fit['version']).toMatchObject({ nowrap: true, minWidth: 0 });
    expect(fit['name']).toMatchObject({ nowrap: false, minWidth: 360 });
  });

  it('makes a scheme name with its NEW tag wide enough for one line', () => {
    const columns = [{ key: 'scheme', label: 'Scheme Name' }];
    const fit = fitColumnTexts(columns, { scheme: ['Mukhyamantri Yuva Swarojgar Yojana (2026) NEW', 'Vishwakarma Yuva Udyami Protsahan Yojana EXPIRED'] });
    // 48 characters at 7.5px + 28px padding, under the 360px cap.
    expect(fit['scheme'].minWidth).toBe(Math.min(360, Math.round(48 * 7.5 + 28)));
  });
});

describe('collectActionLegend', () => {
  function body(html: string): HTMLElement {
    const table = document.createElement('table');
    table.innerHTML = `<tbody>${html}</tbody>`;
    return table.querySelector('tbody')!;
  }

  it('lists each icon-only button once, named by override, aria-label, short title or default', () => {
    const tbody = body(`
      <tr><td>
        <button aria-label="View"><app-icon data-icon="eye"></app-icon></button>
        <button aria-label="Create Committee"><app-icon data-icon="users-committee"></app-icon><span>2</span></button>
        <button title="Edit is locked while the EOI is open for applications"><app-icon data-icon="edit"></app-icon></button>
        <button><app-icon data-icon="trash"></app-icon></button>
        <button><app-icon data-icon="download"></app-icon><span>PDF</span></button>
        <app-switch></app-switch>
      </td></tr>
      <tr><td><button aria-label="View"><app-icon data-icon="eye"></app-icon></button></td></tr>`);
    const legend = collectActionLegend(tbody, { 'users-committee': 'Manage Committee' });
    expect(legend.map(e => e.label)).toEqual(['View', 'Manage Committee', 'Edit', 'Delete', 'Active / Inactive']);
    // A button without a name gets the label as its tooltip.
    expect(tbody.querySelector('app-icon[data-icon="trash"]')!.closest('button')!.getAttribute('title')).toBe('Delete');
  });

  it('is empty when the rows have no icon-only buttons', () => {
    expect(collectActionLegend(body('<tr><td>Text</td><td><button>Edit</button></td></tr>'))).toEqual([]);
  });
});

describe('fitColumns', () => {
  const columns: TableColumn[] = [
    { key: 'code', label: 'Code' },
    { key: 'name', label: 'Annexure Name' },
    { key: 'size', label: 'Max File Size Mb' },
    { key: 'note', label: 'Description', width: 'w-40' }
  ];
  const rows = [
    { code: 'AXN-20261212-10', name: 'Annexure-10: Details of Working Experience in Relevant Sector Format', size: 5, note: 'x y '.repeat(40) },
    { code: 'AXN-20261212-09', name: 'Annexure-11', size: 25, note: '-' }
  ];
  const fit = fitColumns(columns, rows, (r, c) => String((r as Record<string, unknown>)[c.key] ?? ''));

  it('keeps codes on one line and gives long text a minimum width', () => {
    expect(fit['code']).toEqual({ nowrap: true, minWidth: 0, headerWraps: false });
    expect(fit['name']).toMatchObject({ nowrap: false, minWidth: 360 });
  });

  it('lets a long header wrap over short values, and keeps a width the screen set', () => {
    expect(fit['size'].headerWraps).toBe(true);
    expect(fit['note'].minWidth).toBe(0);
  });
});

function row(html: string): HTMLTableRowElement {
  const table = document.createElement('table');
  table.innerHTML = `<tbody><tr>${html}</tr></tbody>`;
  return table.querySelector('tr')!;
}

describe('findRowViewControl', () => {
  it('finds the row\'s View (eye) button outside the clicked cell', () => {
    const tr = row('<td>1</td><td id="c">REF-1</td><td><button id="v"><app-icon data-icon="eye"></app-icon></button></td>');
    expect(findRowViewControl(tr.querySelector<HTMLElement>('#c')!)?.id).toBe('v');
  });

  it('ignores rows without a View button, disabled buttons and the clicked cell itself', () => {
    expect(findRowViewControl(row('<td>1</td><td id="c">REF</td><td><button><app-icon data-icon="edit"></app-icon></button></td>').querySelector<HTMLElement>('#c')!)).toBeNull();
    expect(findRowViewControl(row('<td id="c">x</td><td><button disabled><app-icon data-icon="eye"></app-icon></button></td>').querySelector<HTMLElement>('#c')!)).toBeNull();
    expect(findRowViewControl(row('<td id="c"><button><app-icon data-icon="eye"></app-icon></button></td>').querySelector<HTMLElement>('#c')!)).toBeNull();
  });
});
