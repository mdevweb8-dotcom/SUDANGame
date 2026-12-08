export type BankTransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'transfer_out'
  | 'transfer_in'
  | 'salary_deposit'
  | 'initial_deposit';

export interface BankTransactionRecord {
  id: string;
  type: BankTransactionType;
  amountSdg: number;
  balanceAfterSdg: number;
  dayNumber: number;
  gameTimeMinutes: number;
  timestamp: string;
  descriptionAr: string;
  counterpartyAccount?: string;
  counterpartyName?: string;
}

export interface BankAccountData {
  accountNumber: string; // Unique HSB-XXXXXXXXXX
  ownerPlayerId: string;
  ownerNationalId: string; // SDN-XXXXXXXXX
  ownerDisplayName: string;
  balanceSdg: number;
  openedAtDay: number;
  openedAtTimestamp: string;
  status: 'active' | 'frozen';
  transactions: BankTransactionRecord[];
}

export interface BankBranchApplicationForm {
  fullName: string;
  nationalId: string;
  jobTitle: string;
  residence: string;
  initialDepositSdg: number;
  agreedToTerms: boolean;
}

export interface KnownBankDirectoryEntry {
  accountNumber: string;
  holderNameAr: string;
  categoryAr: string;
  descriptionAr: string;
}

export const KNOWN_BANK_ACCOUNTS: KnownBankDirectoryEntry[] = [
  {
    accountNumber: 'HSB-1002003001',
    holderNameAr: 'بقالة وبرادات الحاج بابكر',
    categoryAr: 'تجارة وموردين',
    descriptionAr: 'حساب توريد وتسويات الدكان في السوق الشعبي',
  },
  {
    accountNumber: 'HSB-1002003002',
    holderNameAr: 'شركة النيل للوقود والخدمات',
    categoryAr: 'محطات الخدمة',
    descriptionAr: 'حساب مشتريات الوقود وزيوت السيارات',
  },
  {
    accountNumber: 'HSB-1002003003',
    holderNameAr: 'ورشة الخرطوم للصيانة وقطع الغيار',
    categoryAr: 'صيانة مركبات',
    descriptionAr: 'حساب خدمات إصلاح الركشات والسيارات',
  },
  {
    accountNumber: 'HSB-1002003004',
    holderNameAr: 'صندوق التكافل الاجتماعي بالخرطوم',
    categoryAr: 'خدمات مجتمعية',
    descriptionAr: 'تبرعات ومساعدات الأسر والحي',
  },
];
