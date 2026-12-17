import { Injectable, signal, computed } from '@angular/core';
import { OtrFormData, createInitialOtrFormData } from '../models/otr-form.model';

/**
 * The signed-in user's Organization Registration Form in the `OtrFormData` shape the printed receipts and the PDF
 * use. It holds only what the backend returned: `OtrRegistrationService` fills it from GET /otr/me/* after every
 * load or save. Nothing is made up here and nothing is kept in the browser's storage.
 */
@Injectable({
  providedIn: 'root'
})
export class OtrFormService {
  private readonly _formData = signal<OtrFormData>(createInitialOtrFormData());

  readonly formData = computed(() => this._formData());
  readonly step1 = computed(() => this._formData().step1);
  readonly step2 = computed(() => this._formData().step2);
  readonly step3 = computed(() => this._formData().step3);
  readonly step4 = computed(() => this._formData().step4);

  /** The registration the backend returned (GET /otr/me/*). */
  applyServerData(data: OtrFormData): void {
    this._formData.set(data);
  }
}
