/**
 * Blank starting documents for the sanction order and IPA editors: the corporation's letterhead and the standard
 * terms and copy-to lists, with every scheme, company, date, number and table row left empty for the user (or the
 * backend's data) to fill. Each builder returns fresh objects.
 */
import type { IpaDocumentData, SanctionOrderDocumentData } from './eoi-state.models';
import { createDefaultTerms } from '../pages/eoi-sanction-editor/eoi-sanction-editor.util';
import { createDefaultCopyTo as createDefaultIpaCopyTo, createDefaultTerms as createDefaultIpaTerms } from '../pages/ipa-editor/ipa-editor.util';

const HEADER = {
  headerTitle: 'Rajasthan Skill and Livelihoods Development Corporation',
  headerSubtitle: '(A Government of Rajasthan Enterprise)',
  headerAddress: 'EMI Campus, J-8-A, Jhalana Institutional Area, Jaipur- 302004 (Rajasthan)',
  leftLogoUrl: '/rsldc-logo.png',
  rightLogoUrl: '/Rajasthan-Sarkar.png'
};

export function buildDefaultSanctionOrderData(schemeId: string = ''): SanctionOrderDocumentData {
  return {
    ...HEADER,
    schemeId,
    fileNo: '',
    sanctionDate: '',
    documentTitle: 'Sanction Order',
    subjectText: '',
    referenceText: '',
    preambleText: '',
    tableRows: [],
    termsAndConditions: createDefaultTerms(),
    dispatchRef: '',
    copyToList: [],
    rightLogoText: 'RSLDC\nJAIPUR'
  };
}

export function buildDefaultIpaData(schemeId: string = '', appId: string = ''): IpaDocumentData {
  return {
    ...HEADER,
    schemeId,
    appId,
    fileNo: '',
    ipaDate: '',
    recipientName: '',
    recipientAddress1: '',
    recipientAddress2: '',
    sarNumber: '',
    referenceNo: '',
    subjectText: '',
    preambleText: '',
    piaName: '',
    sdcAddress: '',
    courseRows: [],
    targetSummary: [],
    termsAndConditions: createDefaultIpaTerms(),
    ccList: createDefaultIpaCopyTo(),
    signatoryTitle: '',
    signatorySub: ''
  };
}
