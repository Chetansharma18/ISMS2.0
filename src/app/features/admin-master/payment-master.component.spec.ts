import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { PaymentMasterComponent } from './payment-master.component';
import { TableAccessService } from '../../core/permissions/table-access.service';

describe('Stage 1: PaymentMasterComponent', () => {
  it('renders all policies and filters by schemeId query param', () => {
    TestBed.configureTestingModule({
      imports: [PaymentMasterComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({ schemeId: 'SCH-SAMARTH-01' }))
          }
        },
        {
          provide: TableAccessService,
          useValue: {
            isMock: () => false,
            loaded: () => true,
            table: () => undefined,
            can: () => false
          }
        }
      ]
    });

    const fixture = TestBed.createComponent(PaymentMasterComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    expect(cmp.rows().length).toBe(1);
    expect(cmp.rows()[0].schemeCode).toBe('SAMARTH');
    expect(cmp.rows()[0].installmentSplit).toBe('30% / 70%');
    expect(cmp.canCreate()).toBe(true);
    expect(cmp.canEdit()).toBe(true);
  });
});
