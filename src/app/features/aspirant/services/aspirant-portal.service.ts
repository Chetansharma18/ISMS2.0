import { Injectable, signal } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { createPersistedStore } from '../../../core/services/persisted-store';
import { AspirantFormData } from '../../sdc/config/aspirant-form.config';
import { createEmptyAspirantFormData } from '../../sdc/components/aspirant-mapping/aspirant-form-data.factory';

export interface TrainingCalendarItem {
  id: string;
  district: string;
  sector: string;
  course: string;
  trainingPartner: string;
  sdcName: string;
  batchDate: string;
  batchTime: string;
  status?: string;
  expressedDate?: string;
}

<<<<<<< HEAD
/**
 * The aspirant portal: the training calendar (resource `TRAINING_CALENDAR`, read-only, from the API) and the aspirant's
 * profile and expressed interests for this session. There is no backend API for the profile or the interests yet, so
 * they live in memory only: nothing is kept in the browser's storage.
 */
=======
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
@Injectable({
  providedIn: 'root'
})
export class AspirantPortalService {
  private readonly calendarStore = createPersistedStore<TrainingCalendarItem>({
<<<<<<< HEAD
    dataKey: environment.aspirantPortal.enabled ? 'TRAINING_CALENDAR' : undefined,
=======
    dataKey: 'TRAINING_CALENDAR',
>>>>>>> 7361847bb06e2217f3bc2291503a975844fc6978
    writable: false
  });

  readonly calendarItems = this.calendarStore.items.asReadonly();
  readonly isProfileComplete = signal<boolean>(false);
  readonly profileData = signal<AspirantFormData>(createEmptyAspirantFormData());
  readonly expressedInterests = signal<TrainingCalendarItem[]>([]);

  isExpressed(batchId: string): boolean {
    return this.expressedInterests().some(item => item.id === batchId);
  }

  expressInterest(calendarItem: TrainingCalendarItem): boolean {
    if (!this.isProfileComplete()) {
      return false;
    }
    if (this.isExpressed(calendarItem.id)) {
      return true;
    }

    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const expressedItem: TrainingCalendarItem = {
      ...calendarItem,
      status: 'Interest Submitted',
      expressedDate: `${day}/${month}/${year}`
    };
    this.expressedInterests.set([expressedItem, ...this.expressedInterests()]);
    return true;
  }

  saveProfile(data: AspirantFormData): void {
    this.profileData.set({ ...data });
    this.isProfileComplete.set(true);
  }

  setProfileComplete(complete: boolean): void {
    this.isProfileComplete.set(complete);
  }

  resetProfile(): void {
    this.profileData.set(createEmptyAspirantFormData());
    this.isProfileComplete.set(false);
  }
}