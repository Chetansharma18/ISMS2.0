import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { PublicTenderService, type PublicTenderItem } from '../../services/public-tender.service';

const TENDERS: PublicTenderItem[] = [
  { id: 'EOI-1', refNo: 'EOI-1', date: '01 Jan 2026', category: 'Scheme 1', isNew: true, status: 'Open', title: 'EOI 1' },
  { id: 'EOI-2', refNo: 'EOI-2', date: '02 Jan 2026', category: 'Scheme 2', isNew: false, status: 'Closed', title: 'EOI 2' }
];
import { TendersModalComponent } from './tenders-modal.component';

describe('TendersModalComponent', () => {
  let fixture: ComponentFixture<TendersModalComponent>;
  let component: TendersModalComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TendersModalComponent]
    }).compileComponents();

    TestBed.inject(PublicTenderService).tenders.set(TENDERS);
    fixture = TestBed.createComponent(TendersModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    document.getElementById('isms-popup-portal')?.remove();
    document.body.classList.remove('overflow-hidden');
  });

  it('renders centralized popup with title, subtitle, and public tenders', () => {
    const portal = document.getElementById('isms-popup-portal') as HTMLElement;
    const dialog = portal.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('All Published Tenders / EOI');
    expect(dialog?.textContent).toContain('Rajasthan Skill and Livelihoods Development Corporation');
    expect(component.filteredTenders().length).toBeGreaterThan(0);
  });

  it('opens Tender Details popup without requiring login when a tender is clicked', () => {
    const firstTender = component.filteredTenders()[0];
    component.openTenderDetails(firstTender);
    fixture.detectChanges();

    const dialogs = document.querySelectorAll('#isms-popup-portal [role="dialog"]');
    expect(dialogs.length).toBe(2);
    expect(dialogs[1].textContent).toContain('Tender / EOI Details');
    expect(dialogs[1].textContent).toContain('Apply for EOI');
  });

  it('filters tenders by search query and status', () => {
    component.statusFilter.set('Open');
    fixture.detectChanges();
    expect(component.filteredTenders().every(t => t.status === 'Open')).toBe(true);

    component.searchQuery.set('MNSKSY');
    fixture.detectChanges();
    expect(component.filteredTenders().every(t => t.category === 'MNSKSY' || t.title.includes('MNSKSY'))).toBe(true);
  });
});
