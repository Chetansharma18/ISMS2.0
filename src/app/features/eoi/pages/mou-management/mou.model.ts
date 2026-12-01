export interface MouDocument {
  id: string;
  title: string;
  fileName: string;
  fileSize: string;
  uploadedOn: string;
  uploadedBy: string;
}

export const INITIAL_MOU_DOCUMENTS: MouDocument[] = [
  {
    id: 'mou-doc-1',
    title: 'Mukhya Mantri Kaushalya Vikas Yojana (MMKVY) - Executed MoU',
    fileName: 'Signed_MoU_MMKVY_2026.pdf',
    fileSize: '2.4 MB',
    uploadedOn: '14-Oct-2026 04:30 PM',
    uploadedBy: 'Department User'
  }
];
