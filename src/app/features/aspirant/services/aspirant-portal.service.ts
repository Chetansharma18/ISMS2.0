import { Injectable, inject, signal, computed } from '@angular/core';
import { StorageService } from '../../../core/services/storage.service';
import { createPersistedStore } from '../../../core/services/persisted-store';
import { UserPersona } from '../../../core/models/user.model';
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

export const INITIAL_TRAINING_CALENDAR: TrainingCalendarItem[] = [
  {
    id: 'tc-001',
    district: 'Jaipur',
    sector: 'Electronics & Hardware',
    course: 'Solar Panel Installation Technician',
    trainingPartner: 'Apex Technical & Infrastructure Solutions Pvt Ltd',
    sdcName: 'Jaipur Skill Development Centre - Vidhyadhar Nagar',
    batchDate: '05/08/2026 - 01/01/2027',
    batchTime: '10:00 AM - 05:00 PM',
    status: 'Admissions Open'
  }
];

@Injectable({
  providedIn: 'root'
})
export class AspirantPortalService {
  private readonly storage = inject(StorageService);

  private readonly PROFILE_COMPLETE_KEY = 'isms_aspirant_profile_complete';
  private readonly PROFILE_DATA_KEY = 'isms_aspirant_profile_data';
  private readonly EXPRESSED_INTERESTS_KEY = 'isms_aspirant_expressed_interests';

  /** Resource `TRAINING_CALENDAR` (read-only): the open batches an aspirant can express interest in. */
  private readonly calendarStore = createPersistedStore<TrainingCalendarItem>({
    dataKey: 'TRAINING_CALENDAR',
    seed: INITIAL_TRAINING_CALENDAR,
    writable: false
  });

  readonly calendarItems = this.calendarStore.items.asReadonly();
  readonly isProfileComplete = signal<boolean>(false);
  readonly profileData = signal<AspirantFormData>(createEmptyAspirantFormData());
  readonly expressedInterests = signal<TrainingCalendarItem[]>([]);

  constructor() {
    this.restoreState();
  }

  private restoreState(): void {
    const authUser = this.storage.getItem<UserPersona>('isms_user');
    if (authUser && authUser.role === 'aspirant' && authUser.isProfileComplete === false) {
      this.isProfileComplete.set(false);
      this.profileData.set(createEmptyAspirantFormData());
      return;
    }

    const savedComplete = this.storage.getItem<boolean>(this.PROFILE_COMPLETE_KEY);
    if (savedComplete !== null) {
      this.isProfileComplete.set(!!savedComplete);
    }

    const savedProfile = this.storage.getItem<AspirantFormData>(this.PROFILE_DATA_KEY);
    if (savedProfile) {
      this.profileData.set(savedProfile);
    }

    const savedExpressed = this.storage.getItem<TrainingCalendarItem[]>(this.EXPRESSED_INTERESTS_KEY);
    if (savedExpressed && Array.isArray(savedExpressed)) {
      this.expressedInterests.set(savedExpressed);
    }
  }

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
    const formattedDate = `${day}/${month}/${year}`;

    const expressedItem: TrainingCalendarItem = {
      ...calendarItem,
      status: 'Interest Submitted',
      expressedDate: formattedDate
    };

    const updated = [expressedItem, ...this.expressedInterests()];
    this.expressedInterests.set(updated);
    this.storage.setItem(this.EXPRESSED_INTERESTS_KEY, updated);
    return true;
  }

  saveProfile(data: AspirantFormData): void {
    this.profileData.set({ ...data });
    this.isProfileComplete.set(true);
    this.storage.setItem(this.PROFILE_DATA_KEY, data);
    this.storage.setItem(this.PROFILE_COMPLETE_KEY, true);

    const authUser = this.storage.getItem<UserPersona>('isms_user');
    if (authUser) {
      authUser.isProfileComplete = true;
      this.storage.setItem('isms_user', authUser);
    }
  }

  setProfileComplete(complete: boolean): void {
    this.isProfileComplete.set(complete);
    this.storage.setItem(this.PROFILE_COMPLETE_KEY, complete);
  }

  resetProfile(): void {
    this.profileData.set(createEmptyAspirantFormData());
    this.isProfileComplete.set(false);
    this.storage.removeItem(this.PROFILE_DATA_KEY);
    this.storage.removeItem(this.PROFILE_COMPLETE_KEY);
  }
}
