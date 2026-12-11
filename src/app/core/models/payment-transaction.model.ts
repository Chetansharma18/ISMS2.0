export type PaymentTransactionStatus =
  | 'Initiated'
  | 'Pending'
  | 'Success'
  | 'Completed'
  | 'Failed'
  | 'Cancelled'
  | 'Refunded'
  | 'PartiallyRefunded'
  | 'NotAvailable';

export interface PaymentRefundSummaryItem {
  id?: number;
  prn?: string;
  subOrderId: string;
  rppRefundId?: string;
  refundAmount: number;
  remainingAmount?: number | null;
  statusText: string;
  refundStatus?: string;
  refundAcknowledgementNumber?: string;
  remarks?: string;
  statusMessage?: string;
  createdAt?: string;
}

export interface RppReportTransactionItem {
  RPPTXNID?: string;
  PRN?: string;
  REQTIMESTAMP?: string;
  AMOUNT?: string;
  PAYMENTTIMESTAMP?: string;
  PAYMENTAMOUNT?: string;
  STATUS?: string;
  PAYMENTMODE?: string;
  PAYMENTMODEBID?: string;
  UDF1?: string;
  UDF2?: string;
  UDF3?: string;
  USERNAME?: string;
  USERMOBILE?: string;
  REFUND_STATUS?: string;
}

export interface RppReportResponse {
  status?: string;
  message?: string;
  data?: RppReportTransactionItem[];
}

export interface PaymentTransaction {
  id: string;
  paymentRef: string;          // Payment Reference No (PRN / GRN / UTR)
  rppTxnId?: string;           // RPP Gateway transaction ID
  description: string;         // Description / Purpose
  category: 'Processing Fee' | 'EMD Guarantee' | 'PSD Security' | 'Portal Fee' | 'Other';
  amount: number;              // Numeric amount
  amountFormatted: string;     // Formatted currency string e.g. "₹ 2,000.00"
  paymentMode: string;         // Mode of payment, e.g. "UPI", "Credit Card", "Debit Card", "Net Banking"
  date: string;                // Formatted timestamp e.g. "08-Sep-2026, 11:30 AM"
<<<<<<< Updated upstream
  sortTimestamp?: number;      // Epoch ms for sorting
  status: PaymentTransactionStatus;
=======
  /** Backend `PaymentStatus` name (Initiated, Pending, Success, Failed, Cancelled, Refunded, PartiallyRefunded). */
  status: 'Initiated' | 'Success' | 'Completed' | 'Pending' | 'Failed' | 'Cancelled' | 'Refunded' | 'PartiallyRefunded';
>>>>>>> Stashed changes
  receiptName: string;         // Receipt document name
  appRef?: string;             // Associated Application Ref (UDF1)
  referenceDetail?: string;    // Associated detail (UDF3)
  purposeCode?: string;        // Purpose code (UDF2)
  payerName?: string;
  payerMobile?: string;
  payerEmail?: string;
  bankReference?: string;
  responseCode?: string;
  responseMessage?: string;
  officeCode?: string;
  revenueHead?: string;
  createdAt?: string;
  completedAt?: string;
  lastVerifiedAt?: string;
  refunds?: PaymentRefundSummaryItem[];
}
