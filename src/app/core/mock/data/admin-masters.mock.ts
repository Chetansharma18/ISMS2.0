import { resolveMock } from '../mock.config';
import { SKILL_SECTORS } from '../../config/sector.config';
import { buildCourseCatalogue } from './course-catalogue.mock';

import {
  CourseMasterItem,
  SectorMasterItem,
  DesignationMasterItem,
  DistrictBlockMasterItem,
  EoiCategoryItem,
  PermissionMasterItem,
  SchemeMasterItem,
  UserRoleMasterItem,
  SchemeCategoryMasterItem,
  RemarkMasterItem,
  GradingMasterItem,
  DocMasterItem,
  AnnexureMasterItem,
  TwoStepVerificationItem,
  AuthMethodType,
  DynamicFormBuilderItem,
  DynamicFormField,
  DynamicFormFieldType,
  FormStep
} from '../../models/admin-masters.model';

// Types live in core/models; re-exported so existing imports keep working.
export type {
  CourseMasterItem,
  SectorMasterItem,
  DesignationMasterItem,
  DistrictBlockMasterItem,
  EoiCategoryItem,
  PermissionMasterItem,
  SchemeMasterItem,
  UserRoleMasterItem,
  SchemeCategoryMasterItem,
  RemarkMasterItem,
  GradingMasterItem,
  DocMasterItem,
  AnnexureMasterItem,
  TwoStepVerificationItem,
  AuthMethodType,
  DynamicFormBuilderItem,
  DynamicFormField,
  DynamicFormFieldType,
  FormStep
};

/** Course Master: the official Course List (Sr.No. 1 to 568), see course-catalogue.mock.ts. */
export const MOCK_COURSE_MASTER_ITEMS: CourseMasterItem[] = resolveMock(buildCourseCatalogue());

/** Sector Master: the sectors covered by the Course List, see core/config/sector.config.ts. */
export const MOCK_SECTOR_MASTER_ITEMS: SectorMasterItem[] = SKILL_SECTORS.map(
  (sector, index): SectorMasterItem => ({
    sNo: index + 1,
    id: `sec-${index + 1}`,
    sectorName: sector.name,
    sectorCode: sector.code,
    status: 'Active'
  })
);
export const MOCK_DESIGNATION_MASTER_ITEMS: DesignationMasterItem[] = resolveMock([
  { sNo: 1, id: 'desig-1', designationName: 'Managing Director', designationCode: 'MD', departmentWing: 'Administration', status: 'Active' },
  { sNo: 2, id: 'desig-2', designationName: 'Joint Director', designationCode: 'JD', departmentWing: 'Operations & Skill Training', status: 'Active' },
  { sNo: 3, id: 'desig-3', designationName: 'Deputy Director', designationCode: 'DD', departmentWing: 'Scrutiny & Approvals', status: 'Active' },
  { sNo: 4, id: 'desig-4', designationName: 'District Nodal Officer', designationCode: 'DNO', departmentWing: 'Operations & Skill Training', status: 'Active' },
  { sNo: 5, id: 'desig-5', designationName: 'Assistant Manager - Accounts', designationCode: 'AM-ACC', departmentWing: 'Finance & Accounts', status: 'Active' },
  { sNo: 6, id: 'desig-6', designationName: 'IT Project Lead', designationCode: 'IT-LEAD', departmentWing: 'IT & CCTV Monitoring', status: 'Active' }
]);

export const MOCK_DISTRICT_BLOCK_MASTER_ITEMS: DistrictBlockMasterItem[] = resolveMock([
  { sNo: 1, id: 'db-1', districtName: 'Jaipur', districtCode: 'JPR', blockName: 'Amber', blockCode: 'JPR-AMB', status: 'Active' },
  { sNo: 2, id: 'db-2', districtName: 'Jaipur', districtCode: 'JPR', blockName: 'Sanganer', blockCode: 'JPR-SNG', status: 'Active' },
  { sNo: 3, id: 'db-3', districtName: 'Jodhpur', districtCode: 'JDH', blockName: 'Mandore', blockCode: 'JDH-MND', status: 'Active' },
  { sNo: 4, id: 'db-4', districtName: 'Udaipur', districtCode: 'UDP', blockName: 'Girwa', blockCode: 'UDP-GRW', status: 'Active' },
  { sNo: 5, id: 'db-5', districtName: 'Ajmer', districtCode: 'AJM', blockName: 'Kishangarh', blockCode: 'AJM-KSG', status: 'Active' },
  { sNo: 6, id: 'db-6', districtName: 'Kota', districtCode: 'KTA', blockName: 'Ladpura', blockCode: 'KTA-LDP', status: 'Active' }
]);

/** Districts in the backend's shape (`/api/master/districts`), as other screens (OTR, Department Users) read them. */
export const MOCK_DISTRICT_MASTER_ITEMS: { id: number; name: string; code: string; state: string; isActive: boolean }[] = resolveMock([
  { id: 1, name: 'Jaipur', code: 'JPR', state: 'Rajasthan', isActive: true },
  { id: 2, name: 'Jodhpur', code: 'JDH', state: 'Rajasthan', isActive: true },
  { id: 3, name: 'Udaipur', code: 'UDP', state: 'Rajasthan', isActive: true },
  { id: 4, name: 'Ajmer', code: 'AJM', state: 'Rajasthan', isActive: true },
  { id: 5, name: 'Kota', code: 'KTA', state: 'Rajasthan', isActive: true }
]);

export const MOCK_EOI_CATEGORY_ITEMS: EoiCategoryItem[] = resolveMock([
  { sNo: 1, id: 'cat-1', categoryTitle: 'General', description: 'Standard Expression of Interest for all eligible training partners across general sectors.', status: 'Active' },
  { sNo: 2, id: 'cat-2', categoryTitle: 'Special', description: 'Specialized scheme proposals for specific target demographics, tribal regions, or high-priority sectors.', status: 'Active' }
]);

export const MOCK_PERMISSION_MASTER_ITEMS: PermissionMasterItem[] = resolveMock([
  {
    sNo: 1,
    id: 'pm-1',
    roleType: 'Super Admin',
    moduleName: 'Role Management',
    canView: true,
    canEdit: true,
    canDelete: true,
    status: 'Active'
  },
  {
    sNo: 2,
    id: 'pm-2',
    roleType: 'Super Admin',
    moduleName: 'User Management',
    canView: true,
    canEdit: true,
    canDelete: true,
    status: 'Active'
  },
  {
    sNo: 3,
    id: 'pm-3',
    roleType: 'Super Admin',
    moduleName: 'EOI Configuration',
    canView: true,
    canEdit: true,
    canDelete: true,
    status: 'Active'
  },
  {
    sNo: 4,
    id: 'pm-4',
    roleType: 'Super Admin',
    moduleName: 'Scheme Master',
    canView: true,
    canEdit: true,
    canDelete: true,
    status: 'Active'
  },
  {
    sNo: 5,
    id: 'pm-5',
    roleType: 'Department Officer',
    moduleName: 'Batch Approval & Scrutiny',
    canView: true,
    canEdit: true,
    canDelete: false,
    status: 'Active'
  },
  {
    sNo: 6,
    id: 'pm-6',
    roleType: 'Department Officer',
    moduleName: 'Camera CCTV Live Monitoring',
    canView: true,
    canEdit: true,
    canDelete: false,
    status: 'Active'
  },
  {
    sNo: 7,
    id: 'pm-7',
    roleType: 'Department Officer',
    moduleName: 'Payment & Financial Reports',
    canView: true,
    canEdit: false,
    canDelete: false,
    status: 'Active'
  },
  {
    sNo: 8,
    id: 'pm-8',
    roleType: 'Scrutiny Officer',
    moduleName: 'Doc Master',
    canView: true,
    canEdit: true,
    canDelete: false,
    status: 'Active'
  },
  {
    sNo: 9,
    id: 'pm-9',
    roleType: 'Scrutiny Officer',
    moduleName: 'Candidate / Aspirant Database',
    canView: true,
    canEdit: false,
    canDelete: false,
    status: 'Active'
  },
  {
    sNo: 10,
    id: 'pm-10',
    roleType: 'Training Partner',
    moduleName: 'Grievance Redressal',
    canView: true,
    canEdit: true,
    canDelete: false,
    status: 'Active'
  }
]);

export const MOCK_SCHEME_MASTER_ITEMS: SchemeMasterItem[] = resolveMock([
  { sNo: 1, id: 'sch-1', schemeName: 'Vishwakarma Yuva Udyami Protsahan Yojana', schemeCategory: 'Rajvik', categoryName: 'GENERAL', budget: 50000000, amount: 50000, processFees: 10000, status: 'Active' },
  { sNo: 2, id: 'sch-2', schemeName: 'Mukhyamantri Yuva Swarojgar Yojana (2026)', schemeCategory: 'samarth', categoryName: 'GOVERNMENT INSTITUTION/PSU', budget: 75000000, amount: 75000, processFees: 15000, status: 'Active' },
  { sNo: 3, id: 'sch-3', schemeName: 'Mukhyamantri Yuva Sambal Yojana', schemeCategory: 'saksham', categoryName: 'GOVERNMENT INSTITUTION/INSTITUTION', budget: 25000000, amount: 25000, processFees: 5000, status: 'Active' },
  { sNo: 4, id: 'sch-4', schemeName: 'Mukhya Mantri Yuva Kaushal Yojana', schemeCategory: 'Rajvik, samarth', categoryName: 'SPECIAL TARGET GROUP', budget: 100000000, amount: 100000, processFees: 25000, status: 'Active' },
  { sNo: 5, id: 'sch-5', schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)', schemeCategory: 'Rajvik', categoryName: 'GENERAL', budget: 50000000, amount: 50000, processFees: 10000, status: 'Active' },
  { sNo: 6, id: 'sch-6', schemeName: 'Pradhan Mantri Kaushal Vikas Yojana (PMKVY 4.0)', schemeCategory: 'PMKVY, Central', categoryName: 'GENERAL', budget: 80000000, amount: 50000, processFees: 10000, status: 'Active' },
  { sNo: 7, id: 'sch-7', schemeName: 'Rooftop Solar Skill Development Scheme (Surya Ghar Yojana)', schemeCategory: 'Solar, Rajvik', categoryName: 'SPECIAL TARGET GROUP', budget: 60000000, amount: 60000, processFees: 12000, status: 'Active' }
]);

export const MOCK_USER_ROLE_MASTER_ITEMS: UserRoleMasterItem[] = resolveMock([
  { sNo: 1, id: 'role-1', roleTypeName: 'Super Admin', permissions: ['View EOI Configuration', 'Create & Edit EOI', 'Delete EOI Proposal', 'Manage Master Records', 'Batch Approval & Scrutiny', 'Camera CCTV Live Monitoring'], status: 'Active' },
  { sNo: 2, id: 'role-2', roleTypeName: 'Department Officer', permissions: ['View EOI Configuration', 'Create & Edit EOI', 'Batch Approval & Scrutiny'], status: 'Active' },
  { sNo: 3, id: 'role-3', roleTypeName: 'Scrutiny Officer', permissions: ['View EOI Configuration', 'Batch Approval & Scrutiny'], status: 'Active' },
  { sNo: 4, id: 'role-4', roleTypeName: 'Training Partner', permissions: ['View EOI Configuration', 'Grievance Redressal Access'], status: 'Active' }
]);

export const MOCK_SCHEME_CATEGORY_MASTER_ITEMS: SchemeCategoryMasterItem[] = resolveMock([
  { sNo: 1, id: 'sc-1', categoryName: 'Rajvik', schemeName: 'Rajvik', status: 'Active' },
  { sNo: 2, id: 'sc-2', categoryName: 'samarth', schemeName: 'samarth', status: 'Active' },
  { sNo: 3, id: 'sc-3', categoryName: 'saksham', schemeName: 'saksham', status: 'Active' },
  { sNo: 4, id: 'sc-4', categoryName: 'na', schemeName: 'na', status: 'Active' },
  { sNo: 5, id: 'sc-5', categoryName: 'ALL', schemeName: 'ALL', status: 'Active' }
]);

export const MOCK_REMARK_MASTER_ITEMS: RemarkMasterItem[] = resolveMock([
  {
    sNo: 1,
    id: 'rem-1',
    remarkType: 'Positive remark',
    description: 'All submitted compliance documents verified and approved.',
    status: 'Active'
  },
  {
    sNo: 2,
    id: 'rem-2',
    remarkType: 'Positive remark',
    description: 'Infrastructure and training center facilities meet required standards.',
    status: 'Active'
  },
  {
    sNo: 3,
    id: 'rem-3',
    remarkType: 'Negative remark',
    description: 'Discrepancy observed in financial turnover documents.',
    status: 'Active'
  },
  {
    sNo: 4,
    id: 'rem-4',
    remarkType: 'Negative remark',
    description: 'Incomplete trainer certification details provided.',
    status: 'Active'
  }
]);

export const MOCK_GRADING_MASTER_ITEMS: GradingMasterItem[] = resolveMock([
  {
    sNo: 1,
    id: 'grade-1',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    grade: 'A+',
    minimum: 85,
    maximum: 100,
    range: '85 - 100',
    status: 'Active'
  },
  {
    sNo: 2,
    id: 'grade-2',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    grade: 'A',
    minimum: 70,
    maximum: 84,
    range: '70 - 84',
    status: 'Active'
  },
  {
    sNo: 3,
    id: 'grade-3',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    grade: 'B',
    minimum: 55,
    maximum: 69,
    range: '55 - 69',
    status: 'Active'
  },
  {
    sNo: 4,
    id: 'grade-4',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    grade: 'C',
    minimum: 40,
    maximum: 54,
    range: '40 - 54',
    status: 'Active'
  },
  {
    sNo: 5,
    id: 'grade-5',
    schemeName: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)',
    grade: 'D',
    minimum: 0,
    maximum: 39,
    range: '0 - 39',
    status: 'Active'
  },
  {
    sNo: 6,
    id: 'grade-6',
    schemeName: 'Vishwakarma Yuva Udyami Protsahan Yojana',
    grade: 'A+',
    minimum: 85,
    maximum: 100,
    range: '85 - 100',
    status: 'Active'
  },
  {
    sNo: 7,
    id: 'grade-7',
    schemeName: 'Vishwakarma Yuva Udyami Protsahan Yojana',
    grade: 'A',
    minimum: 70,
    maximum: 84,
    range: '70 - 84',
    status: 'Active'
  },
  {
    sNo: 8,
    id: 'grade-8',
    schemeName: 'Vishwakarma Yuva Udyami Protsahan Yojana',
    grade: 'B',
    minimum: 55,
    maximum: 69,
    range: '55 - 69',
    status: 'Active'
  },
  {
    sNo: 9,
    id: 'grade-9',
    schemeName: 'Vishwakarma Yuva Udyami Protsahan Yojana',
    grade: 'C',
    minimum: 40,
    maximum: 54,
    range: '40 - 54',
    status: 'Active'
  },
  {
    sNo: 10,
    id: 'grade-10',
    schemeName: 'Vishwakarma Yuva Udyami Protsahan Yojana',
    grade: 'D',
    minimum: 0,
    maximum: 39,
    range: '0 - 39',
    status: 'Active'
  },
  {
    sNo: 11,
    id: 'grade-11',
    schemeName: 'Mukhyamantri Yuva Swarojgar Yojana (2026)',
    grade: 'A+',
    minimum: 85,
    maximum: 100,
    range: '85 - 100',
    status: 'Active'
  },
  {
    sNo: 12,
    id: 'grade-12',
    schemeName: 'Mukhyamantri Yuva Swarojgar Yojana (2026)',
    grade: 'A',
    minimum: 70,
    maximum: 84,
    range: '70 - 84',
    status: 'Active'
  },
  {
    sNo: 13,
    id: 'grade-13',
    schemeName: 'Mukhyamantri Yuva Swarojgar Yojana (2026)',
    grade: 'B',
    minimum: 55,
    maximum: 69,
    range: '55 - 69',
    status: 'Active'
  },
  {
    sNo: 14,
    id: 'grade-14',
    schemeName: 'Mukhyamantri Yuva Swarojgar Yojana (2026)',
    grade: 'C',
    minimum: 40,
    maximum: 54,
    range: '40 - 54',
    status: 'Active'
  },
  {
    sNo: 15,
    id: 'grade-15',
    schemeName: 'Mukhyamantri Yuva Swarojgar Yojana (2026)',
    grade: 'D',
    minimum: 0,
    maximum: 39,
    range: '0 - 39',
    status: 'Active'
  },
  {
    sNo: 16,
    id: 'grade-16',
    schemeName: 'Mukhyamantri Yuva Sambal Yojana',
    grade: 'A+',
    minimum: 85,
    maximum: 100,
    range: '85 - 100',
    status: 'Active'
  },
  {
    sNo: 17,
    id: 'grade-17',
    schemeName: 'Mukhyamantri Yuva Sambal Yojana',
    grade: 'A',
    minimum: 70,
    maximum: 84,
    range: '70 - 84',
    status: 'Active'
  },
  {
    sNo: 18,
    id: 'grade-18',
    schemeName: 'Mukhyamantri Yuva Sambal Yojana',
    grade: 'B',
    minimum: 55,
    maximum: 69,
    range: '55 - 69',
    status: 'Active'
  },
  {
    sNo: 19,
    id: 'grade-19',
    schemeName: 'Mukhyamantri Yuva Sambal Yojana',
    grade: 'C',
    minimum: 40,
    maximum: 54,
    range: '40 - 54',
    status: 'Active'
  },
  {
    sNo: 20,
    id: 'grade-20',
    schemeName: 'Mukhyamantri Yuva Sambal Yojana',
    grade: 'D',
    minimum: 0,
    maximum: 39,
    range: '0 - 39',
    status: 'Active'
  },
  {
    sNo: 21,
    id: 'grade-21',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana',
    grade: 'A+',
    minimum: 85,
    maximum: 100,
    range: '85 - 100',
    status: 'Active'
  },
  {
    sNo: 22,
    id: 'grade-22',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana',
    grade: 'A',
    minimum: 70,
    maximum: 84,
    range: '70 - 84',
    status: 'Active'
  },
  {
    sNo: 23,
    id: 'grade-23',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana',
    grade: 'B',
    minimum: 55,
    maximum: 69,
    range: '55 - 69',
    status: 'Active'
  },
  {
    sNo: 24,
    id: 'grade-24',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana',
    grade: 'C',
    minimum: 40,
    maximum: 54,
    range: '40 - 54',
    status: 'Active'
  },
  {
    sNo: 25,
    id: 'grade-25',
    schemeName: 'Mukhya Mantri Yuva Kaushal Yojana',
    grade: 'D',
    minimum: 0,
    maximum: 39,
    range: '0 - 39',
    status: 'Active'
  }
]);

export const MOCK_DOC_MASTER_ITEMS: DocMasterItem[] = resolveMock([
  {
    sNo: 1,
    id: 'doc-1',
    docName: 'Company PAN Card',
    docType: 'Statutory & Legal',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Clear scanned copy of Organization PAN card with authorized stamp.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana',
      'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)'
    ],
    status: 'Active'
  },
  {
    sNo: 2,
    id: 'doc-2',
    docName: 'GST Registration Certificate',
    docType: 'Statutory & Legal',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Valid GSTIN certificate issued by Goods & Services Tax Department.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Sambal Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana',
      'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)'
    ],
    status: 'Active'
  },
  {
    sNo: 3,
    id: 'doc-3',
    docName: 'Certificate of Incorporation / Registration',
    docType: 'Statutory & Legal',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Certificate of incorporation under Companies Act or Trust/Society registration deed.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 4,
    id: 'doc-4',
    docName: 'MSME / Udyam Registration Certificate',
    docType: 'Statutory & Legal',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Udyam registration certificate issued by Ministry of MSME.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)'
    ],
    status: 'Active'
  },
  {
    sNo: 5,
    id: 'doc-5',
    docName: 'Audited Financial Statements',
    docType: 'Financial Documents',
    allowedFormats: ['PDF'],
    maxSizeMb: '25 MB',
    description: 'Audited balance sheet and profit & loss statements for the last 3 financial years.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)'
    ],
    status: 'Active'
  },
  {
    sNo: 6,
    id: 'doc-6',
    docName: 'CA-Certified Turnover Certificate',
    docType: 'Financial Documents',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '10 MB',
    description: 'Chartered Accountant certified turnover certificate bearing a valid UDIN.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)'
    ],
    status: 'Active'
  },
  {
    sNo: 7,
    id: 'doc-7',
    docName: 'Affidavit for not being blacklisted by any Govt. / PSU',
    docType: 'Affidavit & Undertaking',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Notarized affidavit on non-judicial stamp paper affirming non-blacklisting.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana',
      'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)'
    ],
    status: 'Active'
  },
  {
    sNo: 8,
    id: 'doc-8',
    docName: 'Authorized Person / Signatory Details',
    docType: 'Organization & Signatory',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Board resolution or power of attorney authorizing the signatory.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Sambal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 9,
    id: 'doc-9',
    docName: 'Details of Officer In-Charge (OIC)',
    docType: 'Organization & Signatory',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Designation letter and statutory identity proof of the Officer In-Charge.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 10,
    id: 'doc-10',
    docName: 'Bank Account Details with Cancelled Cheque',
    docType: 'Financial Documents',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Bank passbook copy or cancelled cheque showing verified IFSC code and account details.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 11,
    id: 'doc-11',
    docName: 'Training Centre Infrastructure Details',
    docType: 'Technical & Infrastructure',
    allowedFormats: ['PDF', 'JPG', 'PNG', 'DOCX'],
    maxSizeMb: '15 MB',
    description: 'Layout diagrams, classroom carpet area, laboratory and biometric setup photos.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 12,
    id: 'doc-12',
    docName: 'Placement & Training Track Record',
    docType: 'Past Experience & Track Record',
    allowedFormats: ['PDF', 'XLSX'],
    maxSizeMb: '10 MB',
    description: 'Past candidates trained and certified placement track records with employer details.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 13,
    id: 'doc-13',
    docName: 'NSDC Partnership Certificate',
    docType: 'Accreditation & Affiliation',
    allowedFormats: ['PDF', 'JPG', 'PNG'],
    maxSizeMb: '5 MB',
    description: 'Official NSDC partnership agreement or Sector Skill Council (SSC) affiliation certificate.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 14,
    id: 'doc-14',
    docName: 'EOI Document with Sign & Seal on each page',
    docType: 'Other / General Document',
    allowedFormats: ['PDF'],
    maxSizeMb: '25 MB',
    description: 'Complete downloaded Expression of Interest RFP with authorized signature and seal on each page.',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  }
]);

export const MOCK_ANNEXURE_MASTER_ITEMS: AnnexureMasterItem[] = resolveMock([
  {
    sNo: 1,
    id: 'annex-1',
    annexureName: 'Annexure-1: Covering Letter',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana',
      'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY)'
    ],
    status: 'Active'
  },
  {
    sNo: 2,
    id: 'annex-2',
    annexureName: 'Annexure-3: Audited Financial Statements Format for Last Three Consecutive Financial Years',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)'
    ],
    status: 'Active'
  },
  {
    sNo: 3,
    id: 'annex-3',
    annexureName: 'Annexure-4: Details of Active Skill Development Centre Format',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Sambal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 4,
    id: 'annex-4',
    annexureName: 'Annexure-5: Training and Placement Details Format',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 5,
    id: 'annex-5',
    annexureName: 'Annexure-6: Affidavit Format for Not Being Blacklisted by Govt. / PSU',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)',
      'Mukhyamantri Yuva Sambal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 6,
    id: 'annex-6',
    annexureName: 'Annexure-7: Self-Certificate / Declaration Format as per Annexure-7',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Swarojgar Yojana (2026)'
    ],
    status: 'Active'
  },
  {
    sNo: 7,
    id: 'annex-7',
    annexureName: 'Annexure-8: Details of Board of Directors Format',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 8,
    id: 'annex-8',
    annexureName: 'Annexure-9: Details of Placement Partnership / Industry Tie-ups Format',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Sambal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 9,
    id: 'annex-9',
    annexureName: 'Annexure-10: Details of Working Experience in Relevant Sector Format',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 10,
    id: 'annex-10',
    annexureName: 'Annexure-11: List of Divisions and Group of District',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 11,
    id: 'annex-11',
    annexureName: 'Annexure-12: Proposed Evaluation Matrix Template',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhya Mantri Yuva Kaushal Yojana'
    ],
    status: 'Active'
  },
  {
    sNo: 12,
    id: 'annex-12',
    annexureName: 'Annexure-13: Supporting Documents Checklist',
    schemes: [
      'Vishwakarma Yuva Udyami Protsahan Yojana',
      'Mukhyamantri Yuva Sambal Yojana'
    ],
    status: 'Active'
  }
]);

export const MOCK_TWO_STEP_VERIFICATION_ITEMS: TwoStepVerificationItem[] = resolveMock([
  {
    sNo: 1,
    id: '2fa-1',
    roleType: 'Super Admin',
    authTypes: ['OTP', 'PIN'],
    status: 'Active'
  },
  {
    sNo: 2,
    id: '2fa-2',
    roleType: 'Department Officer',
    authTypes: ['OTP'],
    status: 'Active'
  },
  {
    sNo: 3,
    id: '2fa-3',
    roleType: 'Scrutiny Officer',
    authTypes: ['OTP', 'PIN'],
    status: 'Active'
  },
  {
    sNo: 4,
    id: '2fa-4',
    roleType: 'Training Partner',
    authTypes: ['OTP'],
    status: 'Active'
  }
]);

export const MOCK_DYNAMIC_FORM_BUILDER_ITEMS: DynamicFormBuilderItem[] = resolveMock([
  {
    sNo: 1,
    id: 'form-company-reg',
    formType: 'Organisation Registration Form',
    isStepForm: true,
    status: 'Active',
    createdAt: '2026-10-13',
    steps: [
      {
        id: 'stp-cr-1',
        stepNumber: 1,
        title: 'Organisation Details',
        fields: [
          { id: 'crf-1', label: 'Organisation Name', type: 'text', mandatory: true },
          { id: 'crf-2', label: 'Nature of Entity', type: 'dropdown', mandatory: true, options: ['Private Limited Company', 'Public Limited Company', 'Partnership Firm', 'Limited Liability Partnership (LLP)', 'Sole Proprietorship', 'Society / Trust / NGO'], optionsText: 'Private Limited Company, Public Limited Company, Partnership Firm, Limited Liability Partnership (LLP), Sole Proprietorship, Society / Trust / NGO' },
          { id: 'crf-3', label: 'Registration No. (CIN / Reg. No.)', type: 'text', mandatory: true },
          { id: 'crf-4', label: 'Date of Registration', type: 'datepicker', mandatory: true },
          { id: 'crf-5', label: 'State / UT of Registration', type: 'dropdown', mandatory: true, options: ['Rajasthan', 'Delhi', 'Maharashtra', 'Gujarat', 'Uttar Pradesh', 'Karnataka', 'Haryana', 'Madhya Pradesh', 'Punjab', 'Tamil Nadu'], optionsText: 'Rajasthan, Delhi, Maharashtra, Gujarat, Uttar Pradesh, Karnataka, Haryana, Madhya Pradesh, Punjab, Tamil Nadu' },
          { id: 'crf-6', label: 'Certificate of Registration / Incorporation', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 3, maxSizeMb: 25 },
          { id: 'crf-7', label: 'Organisation PAN', type: 'text', mandatory: true },
          { id: 'crf-8', label: 'Organisation PAN Card', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 2, maxSizeMb: 25 },
          { id: 'crf-9', label: 'GST Registered', type: 'dropdown', mandatory: true, options: ['Yes', 'No'], optionsText: 'Yes, No' },
          { id: 'crf-10', label: 'MSME / Udyam Registered', type: 'dropdown', mandatory: true, options: ['Yes', 'No'], optionsText: 'Yes, No' },
          { id: 'crf-11', label: 'NSDC Partner', type: 'dropdown', mandatory: false, options: ['Not Applicable', 'Yes', 'No'], optionsText: 'Not Applicable, Yes, No' },
          { id: 'crf-12', label: 'Organisation Contact No.', type: 'number', mandatory: true },
          { id: 'crf-13', label: 'Organisation Email ID', type: 'text', mandatory: true },
          { id: 'crf-14', label: 'Website', type: 'text', mandatory: false },
          { id: 'crf-15', label: 'Registered Address', type: 'text', mandatory: true },
          { id: 'crf-16', label: 'State / UT', type: 'dropdown', mandatory: true, options: ['Rajasthan', 'Delhi', 'Maharashtra', 'Gujarat', 'Uttar Pradesh', 'Karnataka'], optionsText: 'Rajasthan, Delhi, Maharashtra, Gujarat, Uttar Pradesh, Karnataka' },
          { id: 'crf-17', label: 'District', type: 'dropdown', mandatory: true, options: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner'], optionsText: 'Jaipur, Jodhpur, Udaipur, Kota, Ajmer, Bikaner' },
          { id: 'crf-18', label: 'PIN Code', type: 'number', mandatory: true },
          { id: 'crf-19', label: 'Office Address', type: 'text', mandatory: true },
          { id: 'crf-20', label: 'Office State / UT', type: 'dropdown', mandatory: true, options: ['Rajasthan', 'Delhi', 'Maharashtra', 'Gujarat', 'Uttar Pradesh', 'Karnataka'], optionsText: 'Rajasthan, Delhi, Maharashtra, Gujarat, Uttar Pradesh, Karnataka' },
          { id: 'crf-21', label: 'Office District', type: 'dropdown', mandatory: true, options: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Ajmer', 'Bikaner'], optionsText: 'Jaipur, Jodhpur, Udaipur, Kota, Ajmer, Bikaner' },
          { id: 'crf-22', label: 'Office PIN Code', type: 'number', mandatory: true }
        ]
      },
      {
        id: 'stp-cr-2',
        stepNumber: 2,
        title: 'Authorized Person',
        fields: [
          { id: 'crf-201', label: 'Full Name', type: 'text', mandatory: true },
          { id: 'crf-202', label: 'Designation', type: 'dropdown', mandatory: false, options: ['Director', 'Managing Director', 'Partner', 'Proprietor', 'Authorized Signatory', 'CEO / President'], optionsText: 'Director, Managing Director, Partner, Proprietor, Authorized Signatory, CEO / President' },
          { id: 'crf-203', label: 'Date of Birth', type: 'datepicker', mandatory: true },
          { id: 'crf-204', label: 'Age', type: 'number', mandatory: false },
          { id: 'crf-205', label: 'PAN', type: 'text', mandatory: true },
          { id: 'crf-206', label: 'Mobile No.', type: 'number', mandatory: true },
          { id: 'crf-207', label: 'Email Address', type: 'text', mandatory: true },
          { id: 'crf-208', label: 'Aadhaar No. (Optional)', type: 'number', mandatory: false },
          { id: 'crf-209', label: 'Bhamashah No. (Optional)', type: 'text', mandatory: false },
          { id: 'crf-210', label: 'Voter ID No. (Optional)', type: 'text', mandatory: false },
          { id: 'crf-211', label: 'Passport No. (Optional)', type: 'text', mandatory: false },
          { id: 'crf-212', label: 'State', type: 'dropdown', mandatory: false, options: ['Rajasthan', 'Delhi', 'Maharashtra', 'Gujarat', 'Uttar Pradesh'], optionsText: 'Rajasthan, Delhi, Maharashtra, Gujarat, Uttar Pradesh' },
          { id: 'crf-213', label: 'Residential Address', type: 'text', mandatory: false },
          { id: 'crf-214', label: 'Authorization Letter / Board Resolution', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 3, maxSizeMb: 25 },
          { id: 'crf-215', label: 'Authorized Person Identity Proof', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 2, maxSizeMb: 25 }
        ]
      },
      {
        id: 'stp-cr-3',
        stepNumber: 3,
        title: 'Bank Details',
        fields: [
          { id: 'crf-301', label: 'Name of the Bank', type: 'dropdown', mandatory: true, options: ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Punjab National Bank', 'Bank of Baroda', 'Axis Bank', 'Canara Bank', 'Union Bank of India'], optionsText: 'State Bank of India, HDFC Bank, ICICI Bank, Punjab National Bank, Bank of Baroda, Axis Bank, Canara Bank, Union Bank of India' },
          { id: 'crf-302', label: 'Branch Name', type: 'text', mandatory: true },
          { id: 'crf-303', label: 'Transfer Mode', type: 'dropdown', mandatory: true, options: ['NEFT', 'RTGS', 'IMPS'], optionsText: 'NEFT, RTGS, IMPS' },
          { id: 'crf-304', label: 'Account Type', type: 'dropdown', mandatory: true, options: ['Current', 'Savings', 'Cash Credit', 'Overdraft'], optionsText: 'Current, Savings, Cash Credit, Overdraft' },
          { id: 'crf-305', label: 'Account Holder Name', type: 'text', mandatory: true },
          { id: 'crf-306', label: 'Account Number', type: 'number', mandatory: true },
          { id: 'crf-307', label: 'IFSC Code', type: 'text', mandatory: true },
          { id: 'crf-308', label: 'MICR Code (Optional)', type: 'number', mandatory: false },
          { id: 'crf-309', label: 'Branch Address', type: 'text', mandatory: true },
          { id: 'crf-310', label: 'Upload Cancelled Cheque / Bank Passbook', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 2, maxSizeMb: 25 }
        ]
      },
      {
        id: 'stp-cr-4',
        stepNumber: 4,
        title: 'Preview & Submit',
        fields: [
          { id: 'crf-401', label: 'Declaration & Verification', type: 'text', mandatory: true },
          { id: 'crf-402', label: 'Authorized Signatory Undertaking', type: 'dropdown', mandatory: true, options: ['I agree and declare all details are accurate', 'Details verified by Authorized Person'], optionsText: 'I agree and declare all details are accurate, Details verified by Authorized Person' },
          { id: 'crf-403', label: 'Signatory Signature / Stamp', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 2 }
        ]
      }
    ],
    fields: []
  },
  {
    sNo: 2,
    id: 'form-eoi-config',
    formType: 'EOI Configuration Form',
    isStepForm: false,
    status: 'Active',
    createdAt: '2026-10-13',
    fields: [
      { id: 'eoi-1', label: 'EOI Reference No.', type: 'text', mandatory: true },
      {
        id: 'eoi-2',
        label: 'Scheme',
        type: 'dropdown',
        mandatory: true,
        options: [
          'Vishwakarma Yuva Udyami Protsahan Yojana',
          'Mukhyamantri Yuva Swarojgar Yojana (2026)',
          'Mukhyamantri Yuva Sambal Yojana',
          'Mukhya Mantri Yuva Kaushal Yojana'
        ],
        optionsText: 'Vishwakarma Yuva Udyami Protsahan Yojana, Mukhyamantri Yuva Swarojgar Yojana (2026), Mukhyamantri Yuva Sambal Yojana, Mukhya Mantri Yuva Kaushal Yojana'
      },
      {
        id: 'eoi-3',
        label: 'Scheme Category',
        type: 'dropdown',
        mandatory: false,
        options: ['Rajvik', 'samarth', 'saksham', 'na', 'ALL'],
        optionsText: 'Rajvik, samarth, saksham, na, ALL'
      },
      { id: 'eoi-4', label: 'EOI Publication Date', type: 'datepicker', mandatory: true },
      { id: 'eoi-5', label: 'Last Date of EoI Submission', type: 'datepicker', mandatory: true },
      {
        id: 'eoi-6',
        label: 'EOI Category',
        type: 'dropdown',
        mandatory: true,
        options: ['General', 'Special'],
        optionsText: 'General, Special'
      },
      { id: 'eoi-7', label: 'EOI Description', type: 'text', mandatory: false },
      { id: 'eoi-8', label: 'EMD Fee', type: 'number', mandatory: true },
      { id: 'eoi-9', label: 'Process Fee', type: 'number', mandatory: true },
      {
        id: 'eoi-10',
        label: 'Attach File',
        type: 'photo',
        mandatory: true,
        minPhotos: 1,
        maxPhotos: 5,
        maxSizeMb: 25
      },
      {
        id: 'eoi-11',
        label: 'EOI Documents',
        type: 'dropdown',
        mandatory: true,
        options: [
          'Registration Certificate / Incorporation',
          'Audited Balance Sheet & Financial Statements',
          'PAN Card & GST Registration Certificate',
          'Past Experience & Work Order Copies',
          'Power of Attorney / Board Resolution',
          'Affidavit / Non-Blacklisting Declaration'
        ],
        optionsText: 'Registration Certificate / Incorporation, Audited Balance Sheet & Financial Statements, PAN Card & GST Registration Certificate, Past Experience & Work Order Copies, Power of Attorney / Board Resolution, Affidavit / Non-Blacklisting Declaration'
      }
    ]
  },
  {
    sNo: 3,
    id: 'form-apply-eoi',
    formType: 'Apply for EOI Form',
    isStepForm: true,
    status: 'Active',
    createdAt: '2026-10-13',
    steps: [
      {
        id: 'step-otr',
        stepNumber: 1,
        title: 'OTR Profile',
        fields: [
          { id: 'eoi-otr-1', label: 'NAME (SHORT NAME)', type: 'text', mandatory: true },
          { id: 'eoi-otr-2', label: 'FULL NAME OF ORGANIZATION', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-3',
            label: 'NATURE OF ENTITY',
            type: 'dropdown',
            mandatory: true,
            options: ['Private Limited', 'Public Limited', 'Partnership', 'Proprietorship', 'Society / Trust', 'LLP'],
            optionsText: 'Private Limited, Public Limited, Partnership, Proprietorship, Society / Trust, LLP'
          },
          { id: 'eoi-otr-4', label: 'REGISTRATION NUMBER (CIN)', type: 'text', mandatory: true },
          { id: 'eoi-otr-5', label: 'DATE OF REGISTRATION', type: 'datepicker', mandatory: true },
          {
            id: 'eoi-otr-6',
            label: 'STATE / UT OF REGISTRATION',
            type: 'dropdown',
            mandatory: true,
            options: ['Rajasthan', 'Delhi', 'Haryana', 'Uttar Pradesh', 'Gujarat', 'Maharashtra'],
            optionsText: 'Rajasthan, Delhi, Haryana, Uttar Pradesh, Gujarat, Maharashtra'
          },
          { id: 'eoi-otr-7', label: 'COMPANY PAN', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-8',
            label: 'GST REGISTERED',
            type: 'dropdown',
            mandatory: true,
            options: ['Yes', 'No'],
            optionsText: 'Yes, No'
          },
          { id: 'eoi-otr-9', label: 'GSTIN', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-10',
            label: 'MSME / UDYAM REGISTERED',
            type: 'dropdown',
            mandatory: true,
            options: ['Yes', 'No'],
            optionsText: 'Yes, No'
          },
          { id: 'eoi-otr-11', label: 'UDYAM REGISTRATION NO.', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-12',
            label: 'NSDC PARTNER STATUS',
            type: 'dropdown',
            mandatory: false,
            options: ['Approved', 'Applied', 'Not Applicable'],
            optionsText: 'Approved, Applied, Not Applicable'
          },
          { id: 'eoi-otr-13', label: 'COMPANY CONTACT NO.', type: 'text', mandatory: true },
          { id: 'eoi-otr-14', label: 'COMPANY EMAIL-ID', type: 'text', mandatory: true },
          { id: 'eoi-otr-15', label: 'WEBSITE', type: 'text', mandatory: false },
          { id: 'eoi-otr-16', label: 'REGISTERED ADDRESS', type: 'text', mandatory: true },
          { id: 'eoi-otr-17', label: 'OFFICE ADDRESS', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-18',
            label: 'ATTACHED REGISTRATION DOCUMENTS',
            type: 'photo',
            mandatory: true,
            minPhotos: 1,
            maxPhotos: 4,
            maxSizeMb: 25
          },
          { id: 'eoi-otr-19', label: 'FULL NAME', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-20',
            label: 'DESIGNATION',
            type: 'dropdown',
            mandatory: true,
            options: ['Authorized Representative', 'Director', 'Partner', 'Proprietor', 'Managing Trustee'],
            optionsText: 'Authorized Representative, Director, Partner, Proprietor, Managing Trustee'
          },
          { id: 'eoi-otr-21', label: 'DATE OF BIRTH / AGE', type: 'datepicker', mandatory: true },
          { id: 'eoi-otr-22', label: 'OFFICIAL MOBILE NO.', type: 'text', mandatory: true },
          { id: 'eoi-otr-23', label: 'OFFICIAL EMAIL-ID', type: 'text', mandatory: true },
          { id: 'eoi-otr-24', label: 'PAN', type: 'text', mandatory: true },
          { id: 'eoi-otr-25', label: 'AADHAAR NUMBER', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-26',
            label: 'STATE',
            type: 'dropdown',
            mandatory: true,
            options: ['Rajasthan', 'Delhi', 'Haryana', 'Uttar Pradesh', 'Gujarat'],
            optionsText: 'Rajasthan, Delhi, Haryana, Uttar Pradesh, Gujarat'
          },
          { id: 'eoi-otr-27', label: 'RESIDENCE ADDRESS', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-28',
            label: 'ATTACHED SIGNATORY DOCUMENTS',
            type: 'photo',
            mandatory: true,
            minPhotos: 1,
            maxPhotos: 2,
            maxSizeMb: 25
          },
          {
            id: 'eoi-otr-29',
            label: 'BANK NAME',
            type: 'dropdown',
            mandatory: true,
            options: ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Punjab National Bank', 'Bank of Baroda'],
            optionsText: 'State Bank of India, HDFC Bank, ICICI Bank, Punjab National Bank, Bank of Baroda'
          },
          { id: 'eoi-otr-30', label: 'BRANCH NAME', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-31',
            label: 'ACCOUNT TYPE',
            type: 'dropdown',
            mandatory: true,
            options: ['Current Account', 'Savings Account'],
            optionsText: 'Current Account, Savings Account'
          },
          { id: 'eoi-otr-32', label: 'ACCOUNT HOLDER NAME', type: 'text', mandatory: true },
          { id: 'eoi-otr-33', label: 'ACCOUNT NUMBER', type: 'text', mandatory: true },
          { id: 'eoi-otr-34', label: 'IFSC CODE', type: 'text', mandatory: true },
          {
            id: 'eoi-otr-35',
            label: 'TRANSFER MODE',
            type: 'dropdown',
            mandatory: true,
            options: ['NEFT', 'RTGS', 'IMPS'],
            optionsText: 'NEFT, RTGS, IMPS'
          },
          {
            id: 'eoi-otr-36',
            label: 'CANCELLED CHEQUE / PASSBOOK',
            type: 'photo',
            mandatory: true,
            minPhotos: 1,
            maxPhotos: 1,
            maxSizeMb: 10
          }
        ]
      },
      {
        id: 'step-upload-docs',
        stepNumber: 2,
        title: 'Upload Documents',
        fields: [
          { id: 'eoi-doc-1', label: 'Covering Letter (Annexure 1)', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-2', label: 'Audited Financial Statements (Annexure 3)', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-3', label: 'Anti-Blacklisting Notarized Affidavit (Annexure 6)', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-4', label: 'Statutory Compliance Self-Declaration (Annexure 7)', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-5', label: 'Signed & Sealed EOI Document', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-6', label: 'Debarment Undertaking Document', type: 'photo', mandatory: true, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-7', label: 'Training & Placement Track Record (Annexure 5)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-8', label: 'Active Skill Development Centres (Annexure 4)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-9', label: 'Board of Directors Details (Annexure 8)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-10', label: 'Industry Placement Tie-ups & MOUs (Annexure 9)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-11', label: 'Relevant Sector Experience Proof (Annexure 10)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-12', label: 'District Cluster Mobilization Plan (Annexure 11)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-13', label: 'Technical Evaluation Matrix (Annexure 12)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-14', label: 'Supporting Credentials & Accreditations (Annexure 13)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-15', label: 'NSDC Stake Partner Certificate', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 },
          { id: 'eoi-doc-16', label: 'CA Turnover Certificate with UDIN (Annexure 14)', type: 'photo', mandatory: false, minPhotos: 1, maxPhotos: 1, maxSizeMb: 25 }
        ]
      }
    ],
    fields: []
  },
  {
    sNo: 4,
    id: 'form-dept-user',
    formType: 'Department User Registration Form',
    isStepForm: false,
    status: 'Active',
    createdAt: '2026-10-13',
    fields: [
      { id: 'du-1', label: 'SSO ID', type: 'text', mandatory: true },
      {
        id: 'du-2',
        label: 'Role Type',
        type: 'dropdown',
        mandatory: true,
        options: ['Super Admin', 'Admin', 'Department User', 'Training Partner', 'Inspection Agency', 'Finance Officer'],
        optionsText: 'Super Admin, Admin, Department User, Training Partner, Inspection Agency, Finance Officer'
      },
      { id: 'du-3', label: 'First Name', type: 'text', mandatory: true },
      { id: 'du-4', label: 'Last Name', type: 'text', mandatory: true },
      { id: 'du-5', label: 'E-Mail', type: 'text', mandatory: true },
      { id: 'du-6', label: 'Mobile No.', type: 'number', mandatory: true },
      { id: 'du-7', label: 'Date Of Birth', type: 'datepicker', mandatory: false },
      { id: 'du-8', label: 'Aadhaar Id', type: 'number', mandatory: false },
      {
        id: 'du-9',
        label: 'Designation',
        type: 'dropdown',
        mandatory: false,
        options: ['Joint Director', 'Deputy Director', 'Assistant Director', 'Section Officer', 'Project Officer', 'Clerk'],
        optionsText: 'Joint Director, Deputy Director, Assistant Director, Section Officer, Project Officer, Clerk'
      },
      {
        id: 'du-10',
        label: 'Scheme Name',
        type: 'dropdown',
        mandatory: false,
        options: [
          'All Schemes (4 selected)',
          'Vishwakarma Yuva Udyami Protsahan Yojana',
          'Mukhyamantri Yuva Swarojgar Yojana (2026)',
          'Mukhyamantri Yuva Sambal Yojana',
          'Mukhya Mantri Yuva Kaushal Yojana'
        ],
        optionsText: 'All Schemes (4 selected), Vishwakarma Yuva Udyami Protsahan Yojana, Mukhyamantri Yuva Swarojgar Yojana (2026), Mukhyamantri Yuva Sambal Yojana, Mukhya Mantri Yuva Kaushal Yojana'
      },
      {
        id: 'du-11',
        label: 'District',
        type: 'dropdown',
        mandatory: false,
        options: ['Jaipur', 'Jodhpur', 'Udaipur', 'Kota', 'Bikaner', 'Ajmer', 'Alwar', 'Bharatpur', 'Bhilwara'],
        optionsText: 'Jaipur, Jodhpur, Udaipur, Kota, Bikaner, Ajmer, Alwar, Bharatpur, Bhilwara'
      },
      {
        id: 'du-12',
        label: 'Block Name',
        type: 'dropdown',
        mandatory: false,
        options: ['All Blocks', 'Amber', 'Bassi', 'Chaksu', 'Govindgarh', 'Jamwa Ramgarh', 'Jhotwara', 'Kotputli', 'Sanganer', 'Shahpura', 'Viratnagar'],
        optionsText: 'All Blocks, Amber, Bassi, Chaksu, Govindgarh, Jamwa Ramgarh, Jhotwara, Kotputli, Sanganer, Shahpura, Viratnagar'
      }
    ]
  }
]);

