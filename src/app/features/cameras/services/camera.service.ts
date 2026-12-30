import { Injectable, inject } from '@angular/core';
import type { SdcMonitoringItem } from '../../../core/models/camera.model';
import { BatchService } from '../../sdc/services/batch.service';
import { SdcService } from '../../sdc/services/sdc.service';
import type { CameraItem, CameraQuotaResult, CameraVerifyEvent } from '../models/camera.model';
import { checkSdcCameraQuota, normalizeFeedUrl } from '../utils/camera.util';

/**
 * Standalone IP Camera feature service (RFP Module 5: IP Camera-based Monitoring & Recording).
 * Linked to BatchService and SdcService for quota checks, admin validation, and live monitoring feeds.
 * Backend endpoints: /api/cameras/monitoring, /api/my/cameras/monitoring, /api/cameras/batches/{batchId}/{cameraId}/verify.
 */
@Injectable({ providedIn: 'root' })
export class CameraService {
  private readonly batchService = inject(BatchService);
  private readonly sdcService = inject(SdcService);

  /** Computes the SDC-wide IP camera quota (unique IP cameras >= active batches). */
  getQuotaForSdc(sdcId: string, currentCameras: CameraItem[], options?: { excludeBatchId?: string; isEdit?: boolean }): CameraQuotaResult {
    const isEdit = !!options?.isEdit;
    if (!sdcId) {
      return checkSdcCameraQuota(0, [], currentCameras, isEdit);
    }
    const activeOthers = this.batchService
      .getBatchesBySdc(sdcId)
      .filter(
        b =>
          b.id !== options?.excludeBatchId &&
          b.status !== 'REJECTED' &&
          b.status !== 'CANCELLED' &&
          b.status !== 'WITHDRAWN'
      );
    const existingFeeds = activeOthers
      .flatMap(b => (b.cameras ?? []).map(c => normalizeFeedUrl(c.liveFeedUrl)))
      .filter(Boolean);

    return checkSdcCameraQuota(
      activeOthers.length + (isEdit ? 1 : 0),
      existingFeeds,
      currentCameras,
      isEdit
    );
  }

  /** Records an admin's validation/rejection decision on a camera attached to a batch. */
  verifyBatchCamera(batchId: string, event: CameraVerifyEvent): void {
    const batch = this.batchService.getBatchById(batchId);
    if (!batch) return;
    const updated = (batch.cameras ?? []).map((cam, idx) =>
      idx === event.cameraIndex
        ? {
            ...cam,
            verificationStatus: event.status,
            verificationRemark: event.remark,
            verifiedAt: new Date().toISOString()
          }
        : cam
    );
    this.batchService.updateBatch(batchId, { cameras: updated });
  }

  /**
   * Aggregates all unique configured IP cameras across active batches by SDC for the Live Monitoring dashboard.
   * Falls back to realistic demo SDCs & multi-brand IP cameras when no batch cameras are configured yet so the UI
   * can be previewed immediately.
   */
  getMonitoringSdcs(): SdcMonitoringItem[] {
    const batches = this.batchService.batches();
    const bySdc = new Map<string, SdcMonitoringItem>();

    for (const batch of batches) {
      if (batch.status === 'REJECTED' || batch.status === 'CANCELLED' || batch.status === 'WITHDRAWN') continue;
      const cams = batch.cameras ?? [];
      if (cams.length === 0) continue;

      const sdc = this.sdcService.getSdcById(batch.sdcId);
      const existing: SdcMonitoringItem = bySdc.get(batch.sdcId) ?? {
        id: batch.sdcId,
        tpId: batch.tpName,
        tpName: batch.tpName,
        name: batch.sdcName,
        code: batch.sdcCode,
        location: batch.sdcDistrict || sdc?.district || '—',
        configuredFeeds: 0,
        cameraStatus: 'Pending Verification',
        cameras: []
      };

      const seenUrls = new Set(existing.cameras.map(c => (c.streamUrl ?? '').toLowerCase()).filter(Boolean));
      cams.forEach((cam, idx) => {
        const feedUrl = (cam.liveFeedUrl ?? '').trim();
        if (!feedUrl || seenUrls.has(feedUrl.toLowerCase())) return;
        seenUrls.add(feedUrl.toLowerCase());
        existing.cameras.push({
          id: cam.id || `${batch.id}-cam-${idx + 1}`,
          cameraCode: `${batch.batchCode}-C${idx + 1}`,
          cameraName: cam.cameraName?.trim() || `${cam.vendor || 'IP'} Camera ${idx + 1}`,
          locationInCenter: cam.locationInCenter || batch.courseName,
          sdcId: batch.sdcId,
          sdcName: batch.sdcName,
          tpName: batch.tpName,
          branch: existing.location,
          status: cam.verificationStatus === 'Rejected' ? 'Offline' : 'Online',
          ipAddress: cam.ipAddress,
          streamUrl: feedUrl
        });
      });

      existing.configuredFeeds = existing.cameras.length;
      const verified = cams.filter(c => c.verificationStatus === 'Verified').length;
      existing.cameraStatus =
        verified === cams.length && verified > 0
          ? 'All Verified'
          : verified > 0
            ? `${verified}/${cams.length} Verified`
            : 'Pending Verification';

      bySdc.set(batch.sdcId, existing);
    }

    const live = [...bySdc.values()];
    return live.length > 0 ? live : DEMO_MONITORING_SDCS;
  }
}

/** Realistic demo SDC camera data shown when no live batch cameras exist yet (RFP Module 5 multi-brand feeds). */
const DEMO_MONITORING_SDCS: SdcMonitoringItem[] = [
  {
    id: 'demo-sdc-1',
    tpId: 'TP-RAJ-001',
    tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
    name: 'Jaipur Mansarovar Skill Development Center',
    code: 'SDC-JPR-001',
    location: 'Jaipur',
    configuredFeeds: 4,
    cameraStatus: 'All Verified',
    cameras: [
      {
        id: 'demo-cam-1',
        cameraCode: 'JPR-001-C1',
        cameraName: 'Hikvision Lab 1 Front',
        locationInCenter: 'Theory Classroom 1',
        sdcId: 'demo-sdc-1',
        sdcName: 'Jaipur Mansarovar Skill Development Center',
        tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
        branch: 'Jaipur',
        status: 'Online',
        ipAddress: '192.168.10.21:554',
        streamUrl: 'rtsp://192.168.10.21:554/Streaming/Channels/101'
      },
      {
        id: 'demo-cam-2',
        cameraCode: 'JPR-001-C2',
        cameraName: 'CP Plus Practical Bay A',
        locationInCenter: 'IT & Computer Lab',
        sdcId: 'demo-sdc-1',
        sdcName: 'Jaipur Mansarovar Skill Development Center',
        tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
        branch: 'Jaipur',
        status: 'Online',
        ipAddress: '192.168.10.22:554',
        streamUrl: 'rtsp://192.168.10.22:554/cam/realmonitor?channel=1&subtype=0'
      },
      {
        id: 'demo-cam-3',
        cameraCode: 'JPR-001-C3',
        cameraName: 'Dahua Entrance & Biometric',
        locationInCenter: 'Main Reception',
        sdcId: 'demo-sdc-1',
        sdcName: 'Jaipur Mansarovar Skill Development Center',
        tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
        branch: 'Jaipur',
        status: 'Online',
        ipAddress: '192.168.10.23:554',
        streamUrl: 'rtsp://192.168.10.23:554/live/ch0'
      },
      {
        id: 'demo-cam-4',
        cameraCode: 'JPR-001-C4',
        cameraName: 'Axis Workshop PTZ',
        locationInCenter: 'Electrical Workshop',
        sdcId: 'demo-sdc-1',
        sdcName: 'Jaipur Mansarovar Skill Development Center',
        tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
        branch: 'Jaipur',
        status: 'Online',
        ipAddress: '192.168.10.24:554',
        streamUrl: 'rtsp://192.168.10.24:554/axis-media/media.amp'
      }
    ]
  },
  {
    id: 'demo-sdc-2',
    tpId: 'TP-RAJ-001',
    tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
    name: 'Udaipur Hiran Magri Training Center',
    code: 'SDC-UDR-002',
    location: 'Udaipur',
    configuredFeeds: 2,
    cameraStatus: '1/2 Verified',
    cameras: [
      {
        id: 'demo-cam-5',
        cameraCode: 'UDR-002-C1',
        cameraName: 'Bosch Classroom 1',
        locationInCenter: 'Retail Training Hall',
        sdcId: 'demo-sdc-2',
        sdcName: 'Udaipur Hiran Magri Training Center',
        tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
        branch: 'Udaipur',
        status: 'Online',
        ipAddress: '192.168.20.11:554',
        streamUrl: 'rtsp://192.168.20.11:554/rtsp_tunnel'
      },
      {
        id: 'demo-cam-6',
        cameraCode: 'UDR-002-C2',
        cameraName: 'Honeywell Practical Lab',
        locationInCenter: 'Hospitality Lab',
        sdcId: 'demo-sdc-2',
        sdcName: 'Udaipur Hiran Magri Training Center',
        tpName: 'Rajasthan Skill Academy Pvt. Ltd.',
        branch: 'Udaipur',
        status: 'Online',
        ipAddress: '192.168.20.12:554',
        streamUrl: 'rtsp://192.168.20.12:554/h264/ch1/main/av_stream'
      }
    ]
  },
  {
    id: 'demo-sdc-3',
    tpId: 'TP-RAJ-002',
    tpName: 'Marwar Livelihoods Foundation',
    name: 'Jodhpur Shastri Nagar SDC',
    code: 'SDC-JDH-003',
    location: 'Jodhpur',
    configuredFeeds: 3,
    cameraStatus: '2/3 Verified',
    cameras: [
      {
        id: 'demo-cam-7',
        cameraCode: 'JDH-003-C1',
        cameraName: 'Hikvision Sewing Lab',
        locationInCenter: 'Apparel Workshop',
        sdcId: 'demo-sdc-3',
        sdcName: 'Jodhpur Shastri Nagar SDC',
        tpName: 'Marwar Livelihoods Foundation',
        branch: 'Jodhpur',
        status: 'Online',
        ipAddress: '10.12.4.15:554',
        streamUrl: 'rtsp://10.12.4.15:554/Streaming/Channels/101'
      },
      {
        id: 'demo-cam-8',
        cameraCode: 'JDH-003-C2',
        cameraName: 'CP Plus Theory Room',
        locationInCenter: 'Classroom B',
        sdcId: 'demo-sdc-3',
        sdcName: 'Jodhpur Shastri Nagar SDC',
        tpName: 'Marwar Livelihoods Foundation',
        branch: 'Jodhpur',
        status: 'Online',
        ipAddress: '10.12.4.16:554',
        streamUrl: 'rtsp://10.12.4.16:554/cam/realmonitor?channel=1&subtype=0'
      },
      {
        id: 'demo-cam-9',
        cameraCode: 'JDH-003-C3',
        cameraName: 'Dahua Entry Corridor',
        locationInCenter: 'Main Gate',
        sdcId: 'demo-sdc-3',
        sdcName: 'Jodhpur Shastri Nagar SDC',
        tpName: 'Marwar Livelihoods Foundation',
        branch: 'Jodhpur',
        status: 'Offline',
        ipAddress: '10.12.4.17:554',
        streamUrl: 'rtsp://10.12.4.17:554/live/ch1'
      }
    ]
  }
];
