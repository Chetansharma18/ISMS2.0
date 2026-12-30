import type { CameraItem, CameraQuotaResult } from '../models/camera.model';

const LIVE_FEED_PATTERN = /^(rtsp|rtmp|http|https):\/\/\S+$/i;

/** An empty IP camera row to fill in. */
export function createCameraRow(): CameraItem {
  return {
    cameraName: '',
    locationInCenter: '',
    vendor: '',
    ipAddress: '',
    username: '',
    password: '',
    liveFeedUrl: '',
    ptzSupported: false,
    recordingSupported: true
  };
}

/** True when nothing has been filled in for the camera row. */
export function isCameraRowBlank(camera: CameraItem): boolean {
  return (
    !(camera.cameraName ?? '').trim() &&
    !camera.vendor &&
    !camera.ipAddress.trim() &&
    !camera.username.trim() &&
    !camera.password &&
    !camera.liveFeedUrl.trim()
  );
}

/** Normalizes a feed URL for uniqueness comparison (case-insensitive, trailing slash stripped). */
export function normalizeFeedUrl(url: string | undefined): string {
  return (url ?? '').trim().replace(/\/+$/, '').toLowerCase();
}

/**
 * Validates each IP camera row in a batch form.
 * Checks vendor, credentials, feed link protocol, and uniqueness within the form.
 */
export function validateCameras(cameras: CameraItem[]): string[] {
  const seen = new Set<string>();
  return cameras.map(camera => {
    if (isCameraRowBlank(camera)) return 'Enter the camera details.';
    if (!camera.vendor) return 'Select the camera vendor.';
    if (!camera.username.trim() || !camera.password) return 'Enter the camera user name and password.';
    const url = camera.liveFeedUrl.trim();
    if (!LIVE_FEED_PATTERN.test(url)) return 'Enter a live feed link starting with rtsp://, rtmp://, http:// or https://.';
    const normalized = normalizeFeedUrl(url);
    if (seen.has(normalized)) return 'Duplicate live feed link. Each IP camera must have a unique feed link.';
    seen.add(normalized);
    return '';
  });
}

/**
 * Enforces the SDC quota rule:
 * number of unique IP cameras across an SDC's active batches >= number of active batches.
 * Example: creating the 4th batch requires at least 4 unique IP camera feeds for that SDC.
 */
export function checkSdcCameraQuota(
  existingActiveBatchCount: number,
  existingUniqueFeedUrls: string[],
  currentCameras: CameraItem[],
  isEdit: boolean
): CameraQuotaResult {
  const requiredCameras = Math.max(1, isEdit ? existingActiveBatchCount : existingActiveBatchCount + 1);
  const existingSet = new Set(existingUniqueFeedUrls.map(normalizeFeedUrl).filter(Boolean));
  const currentSet = new Set(currentCameras.map(c => normalizeFeedUrl(c.liveFeedUrl)).filter(Boolean));
  const totalUniqueCameras = new Set([...existingSet, ...currentSet]).size;
  const isSatisfied = totalUniqueCameras >= requiredCameras;
  const shortfall = Math.max(0, requiredCameras - totalUniqueCameras);
  const message = isSatisfied
    ? `Camera requirement met: ${totalUniqueCameras} unique IP camera(s) configured for ${requiredCameras} active batch(es).`
    : `This SDC will have ${requiredCameras} active batch(es), so at least ${requiredCameras} unique IP camera(s) are required. Add ${shortfall} more unique camera feed link${shortfall === 1 ? '' : 's'} (currently ${totalUniqueCameras} of ${requiredCameras}).`;

  return {
    requiredCameras,
    existingUniqueCameras: existingSet.size,
    currentUniqueCameras: currentSet.size,
    totalUniqueCameras,
    isSatisfied,
    message
  };
}
