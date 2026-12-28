import { REGEX_PATTERNS } from '../../../shared/utils/validators.util';

export interface FileDoc {
  fileName: string;
  fileSize: string;
  uploadDate: string;
  status: 'empty' | 'uploading' | 'uploaded';
  fileUrl?: string;
}

export interface FinancialYearEntry {
  year: string;         // e.g. '2025-26'
  totalTurnover: string; // in Lacs
  skillTurnover: string; // in Lacs
}

export interface Step1OrgDetails {
  shortName: string;
  fullName: string;
  natureOfEntity: string;
  registrationNumber: string;
  dateOfRegistration: string;
  stateOfLegalReg: string;
  registrationCertDoc: FileDoc | null;

  companyPan: string;
  panCardDoc: FileDoc | null;
  /** Empty when the backend has not answered it. */
  gstRegistered: 'Yes' | 'No' | '';
  gstin: string;
  gstCertDoc: FileDoc | null;
  /** Empty when the backend has not answered it. */
  msmeRegistered: 'Yes' | 'No' | '';
  udyamNumber: string;
  msmeCertDoc: FileDoc | null;

  turnOver: string;                  // legacy single-field, kept for compatibility
  financialYears: FinancialYearEntry[]; // NEW: dynamic financial year rows
  turnoverCertDoc: FileDoc | null;      // NEW: CA-certified turnover certificate
  /** Empty when the backend has not answered it. */
  blackListed: 'Yes' | 'No' | '';
  nsdcPartner: string;
  /** Sector the organisation prefers to train in (a Sector Master name). */
  preferredSector: string;
  contactNo: string;
  emailId: string;
  website: string;

  registeredAddress: string;
  registeredState: string;
  registeredDistrict: string;
  registeredPincode: string;
  sameAsRegistered: boolean;
  officeAddress: string;
  officeState: string;
  officeDistrict: string;
  officePincode: string;
}

export interface OfficerInCharge {
  id: string;
  name: string;
  designation: string;
  mobileNo: string;
  emailId: string;
  pan: string;
  aadhaarNo: string;
  bhamashahNo: string;
  voterIdNo: string;
  passportNo: string;
  appointmentLetterDoc: FileDoc | null;
  idProofDoc: FileDoc | null;
  isExpanded?: boolean;
}

export const IDENTITY_DOCUMENT_TYPES: string[] = [
  'Aadhaar Card',
  'PAN Card',
  'Voter ID Card',
  'Jan Aadhaar Card',
  'Passport'
];

export interface Step3AuthorizedPerson {
  firstName?: string;
  lastName?: string;
  name: string;
  designation: string;
  identityDocType?: string;
  identityDocNumber?: string;
  pan: string;
  emailId: string;
  mobileNo: string;
  aadhaarNo: string;
  bhamashahNo: string;
  voterIdNo: string;
  passportNo: string;
  state: string;
  residenceAddress: string;
  authorizationLetterDoc: FileDoc | null;
  idProofDoc: FileDoc | null;
  dob: string;
  age: string;
}

export interface Step4BankDetails {
  bankName: string;
  branchName: string;
  transferMode?: string;
  accountType?: string;
  accountHolderName: string;
  accountNo: string;
  ifscCode: string;
  micrCode: string;
  branchAddress?: string;
  cancelledChequeDoc: FileDoc | null;
}

export interface OtrFormData {
  step1: Step1OrgDetails;
  step2: OfficerInCharge[];
  step3: Step3AuthorizedPerson;
  step4: Step4BankDetails;
  step5DeclarationAgreed: boolean;
  status: 'Draft' | 'Submitted';
  registrationId?: string;
  submittedAt?: string;
}

export interface ToastInfo {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  stepNumber?: number;
}

/* ==========================================================================
   Master Constants & Dropdown Lookups
   ========================================================================== */

export const NATURE_OF_ENTITIES: string[] = [
  'SOCIETY',
  'PUBLIC LIMITED',
  'PRIVATE LIMITED',
  'GOVERNMENT ORGANIZATION',
  'TRUST',
  'NA'
];

export const DESIGNATIONS_MASTER: string[] = [
  'Managing Director (MD)',
  'Chief Executive Officer (CEO)',
  'Director / Partner',
  'President / Chairman',
  'Secretary / Trustee',
  'General Manager (GM)',
  'State Project Head',
  'Operations Head',
  'Authorized Representative',
  'Other'
];

export const BANKS_MASTER: string[] = [
  'State Bank of India',
  'Punjab National Bank',
  'Bank of Baroda',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Canara Bank',
  'Union Bank of India',
  'Kotak Mahindra Bank',
  'IndusInd Bank',
  'Rajasthan Marudhara Gramin Bank',
  'Baroda Rajasthan Kshetriya Gramin Bank',
  'Other'
];

export const NSDC_PARTNER_TYPES: string[] = [
  'Not Applicable',
  'Non-Funded Partner',
  'Loan Funded Partner',
  'Equity Share Partner'
];

export const ACCOUNT_TYPES: string[] = ['Savings', 'Current', 'Overdraft', 'Cash Credit'];

export const TRANSFER_MODES: string[] = ['NEFT', 'RTGS', 'IMPS', 'PFMS'];

export const STATES_MASTER: string[] = [
  'Rajasthan', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
  'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
];

export const DISTRICTS_BY_STATE: Record<string, string[]> = {
  Rajasthan: [
    'Ajmer', 'Alwar', 'Banswara', 'Baran', 'Barmer', 'Bharatpur', 'Bhilwara',
    'Bikaner', 'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Dholpur', 'Dungarpur',
    'Hanumangarh', 'Jaipur', 'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu',
    'Jodhpur', 'Karauli', 'Kota', 'Nagaur', 'Pali', 'Pratapgarh', 'Rajsamand',
    'Sawai Madhopur', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'
  ]
};

/* ==========================================================================
   Statutory Validation Regular Expressions
   ========================================================================== */

// Shared patterns come from shared/utils/validators.util. Only registration-specific
// rules (UDYAM, MICR, URL, and the looser 12-digit AADHAAR / case-insensitive PASSPORT
// this form has always accepted) are defined locally.
export const REGEX = {
  PAN: REGEX_PATTERNS.PAN,
  GSTIN: REGEX_PATTERNS.GSTIN,
  UDYAM: /^UDYAM-[A-Z]{2}-[0-9]{2}-[0-9]{7}$/i,
  INDIAN_MOBILE: REGEX_PATTERNS.MOBILE,
  INDIAN_PIN: REGEX_PATTERNS.PINCODE,
  AADHAAR: /^\d{12}$/,
  VOTER_ID: REGEX_PATTERNS.VOTER_ID,
  PASSPORT: /^[A-Z]\d{7}$/i,
  IFSC: REGEX_PATTERNS.IFSC,
  MICR: /^\d{9}$/,
  BANK_ACCOUNT: REGEX_PATTERNS.BANK_ACCOUNT,
  EMAIL: REGEX_PATTERNS.EMAIL,
  URL: /^(https?:\/\/)?(www\.)?([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+(com|org|in|net|gov|edu|biz|info|co|io|tech|ai|me|app|dev|online|site|store|global|co\.in|org\.in|net\.in|gov\.in|nic\.in|ac\.in|edu\.in|gen\.in|res\.in)(\/[^\s]*)?$/i
};

export function createInitialOtrFormData(): OtrFormData {
  return {
    step1: {
      shortName: '',
      fullName: '',
      natureOfEntity: '',
      registrationNumber: '',
      dateOfRegistration: '',
      stateOfLegalReg: '',
      registrationCertDoc: null,
      companyPan: '',
      panCardDoc: null,
      gstRegistered: '',
      gstin: '',
      gstCertDoc: null,
      msmeRegistered: '',
      udyamNumber: '',
      msmeCertDoc: null,
      turnOver: '',
      financialYears: [],
      turnoverCertDoc: null,
      blackListed: '',
      nsdcPartner: '',
      preferredSector: '',
      contactNo: '',
      emailId: '',
      website: '',
      registeredAddress: '',
      registeredState: '',
      registeredDistrict: '',
      registeredPincode: '',
      sameAsRegistered: false,
      officeAddress: '',
      officeState: '',
      officeDistrict: '',
      officePincode: ''
    },
    step2: [],
    step3: {
      firstName: '',
      lastName: '',
      name: '',
      designation: '',
      identityDocType: '',
      identityDocNumber: '',
      pan: '',
      emailId: '',
      mobileNo: '',
      aadhaarNo: '',
      bhamashahNo: '',
      voterIdNo: '',
      passportNo: '',
      state: '',
      residenceAddress: '',
      authorizationLetterDoc: null,
      idProofDoc: null,
      dob: '',
      age: ''
    },
    step4: {
      bankName: '',
      branchName: '',
      transferMode: '',
      accountType: '',
      accountHolderName: '',
      accountNo: '',
      ifscCode: '',
      micrCode: '',
      branchAddress: '',
      cancelledChequeDoc: null
    },
    step5DeclarationAgreed: false,
    status: 'Draft'
  };
}


