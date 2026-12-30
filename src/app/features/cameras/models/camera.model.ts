export type { SdcCameraFeed, SdcMonitoringItem } from '../../../core/models/camera.model';

export type CameraVerificationStatus = 'Pending' | 'Verified' | 'Rejected';

export const CAMERA_VENDORS = ['Hikvision', 'CP Plus', 'Dahua', 'Axis', 'Bosch', 'Honeywell', 'Other'];

/** One IP camera configured for a batch (RFP Module 5: multi-brand, credentials, live feed link, PTZ/recording, verification). */
export interface CameraItem {
  id?: string;
  cameraName?: string;
  locationInCenter?: string;
  vendor: string;
  ipAddress: string;
  username: string;
  password: string;
  liveFeedUrl: string;
  ptzSupported?: boolean;
  recordingSupported?: boolean;
  verificationStatus?: CameraVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationRemark?: string;
}

export interface CameraQuotaResult {
  requiredCameras: number;
  existingUniqueCameras: number;
  currentUniqueCameras: number;
  totalUniqueCameras: number;
  isSatisfied: boolean;
  message: string;
}

export interface CameraVerifyEvent {
  cameraIndex: number;
  status: 'Verified' | 'Rejected';
  remark: string;
}
