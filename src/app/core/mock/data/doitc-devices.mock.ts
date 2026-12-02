import type { DoitcDevice } from '../../../features/attendance/models/attendance.model';
import { resolveMock } from '../mock.config';

export type { BiometricDeviceType, DoitcDevice } from '../../../features/attendance/models/attendance.model';

/**
 * Dummy DoITC device registry: a training partner's Attender User links a device to a batch by its serial number, and
 * the serial is checked here. Replace with the DoITC registry lookup when it is available.
 */
export const DOITC_DEVICES: DoitcDevice[] = resolveMock([
  { serialNo: 'DOITC-FP-0001', type: 'Fingerprint', model: 'DoITC Fingerprint Terminal' }
]);
