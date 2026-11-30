/**
 * Blank document templates of the EOI feature: the sanction order and the IPA an officer starts from when none has
 * been saved yet. Only the RSLDC letterhead and the standard wording are filled in; file numbers, dates, recipients
 * and rows are entered by the officer. Each builder returns fresh objects so callers can never share (and accidentally
 * mutate) one another's copy.
 */
import type { IpaDocumentData, SanctionOrderDocumentData } from './eoi-state.models';
import { createDefaultTerms } from '../pages/eoi-sanction-editor/eoi-sanction-editor.util';
import { createDefaultCopyTo as createDefaultIpaCopyTo, createDefaultTerms as createDefaultIpaTerms } from '../pages/ipa-editor/ipa-editor.util';

const HEADER_TITLE = 'Rajasthan Skill and Livelihoods Development Corporation';
const HEADER_SUBTITLE = '(A Government of Rajasthan Enterprise)';
const HEADER_ADDRESS = 'EMI Campus, J-8-A, Jhalana Institutional Area, Jaipur- 302004 (Rajasthan)';

export function buildDefaultSanctionOrderData(schemeId: string = ''): SanctionOrderDocumentData {
  return {
    schemeId,
    headerTitle: HEADER_TITLE,
    headerSubtitle: HEADER_SUBTITLE,
    headerAddress: HEADER_ADDRESS,
    fileNo: '',
    sanctionDate: '',
    documentTitle: 'Sanction Order',
    subjectText: '',
    referenceText: '',
    preambleText: '',
    tableRows: [],
    // Worded exactly as in the printed order; the same list is the default of the sanction order editor.
    termsAndConditions: createDefaultTerms(),
    dispatchRef: '',
    copyToList: [
      'PS to Hon\'ble Minister, DSEE, GoR',
      'PS to ACS, DSEE, GoR',
      'PS to Managing Director, RSLDC',
      'CAO, RSLDC',
      'GM-I (Admin.)',
      'OIC-MIS to upload on RSLDC website',
      'PM, PMCA',
      'Respective (Project Implementing Agencies) via mail'
    ],
    leftLogoUrl: '/rsldc-logo.png',
    rightLogoUrl: '/Rajasthan-Sarkar.png',
    rightLogoText: 'RSLDC\nJAIPUR'
  };
}

export function buildDefaultIpaData(schemeId: string = '', appId: string = ''): IpaDocumentData {
  return {
    schemeId,
    appId,
    headerTitle: HEADER_TITLE,
    headerSubtitle: HEADER_SUBTITLE,
    headerAddress: HEADER_ADDRESS,
    fileNo: '',
    ipaDate: '',
    // The company's own name is filled in from the sanction order when the IPA is opened.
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
    targetSummary: [
      { sNo: 1, particular: "Total Training Target/District/SDC's as per SO", value: '' },
      { sNo: 2, particular: 'Target allocation in previous IPA', value: '' },
      { sNo: 3, particular: 'Target Allocation in this IPA', value: '' },
      { sNo: 4, particular: 'Remaining Targets', value: '' }
    ],
    // Worded exactly as in the printed IPA; the same lists are the defaults of the IPA editor.
    termsAndConditions: createDefaultIpaTerms(),
    ccList: createDefaultIpaCopyTo(),
    signatoryTitle: 'Scheme OIC',
    signatorySub: 'RSLDC',
    leftLogoUrl: '/rsldc-logo.png',
    rightLogoUrl: '/Rajasthan-Sarkar.png'
  };
}
