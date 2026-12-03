/**
 * 申請レコードおよび検証状態に関するTypeScript型定義。
 */
export type KuroStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'completed';

export interface KuroRequestRecord {
  id: string;
  uid: string;
  banDate: string;
  status: KuroStatus;
  lookupHash: string;
  igProofHash: string;
  igProofMeta: string;
  contactEmail?: string;
  createdAt: string | null;
  updatedAt: string | null;
  expiresAt: string;
}

export interface KuroProgressStep {
  percent: number;
  label: string;
}

export interface KuroTraceResult {
  requestId: string;
  uid?: string;
  status: KuroStatus;
  createdAt: string | null;
  updatedAt: string | null;
  expiresAt: string | null;
}

export interface IgLocalVerification {
  verified: boolean;
  width: number;
  height: number;
  format: string;
  proofHash: string;
  proofMeta: string;
  previewUrl: string;
  fileName: string;
  matchedBrand?: boolean;
  matchedFollowing?: boolean;
}

export interface IntegrityCheckState {
  checked: boolean;
  valid: boolean;
  reason?: string;
  checkedAt?: string;
  restoredAt?: string | null;
}

export const KURO_STATUS_LABELS: Record<KuroStatus, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  approved: 'Approved',
  rejected: 'Rejected',
  completed: 'Completed',
};

export const KURO_STATUS_SUMMARIES: Record<KuroStatus, string> = {
  pending: 'Queued in our 18-day tracking window and awaiting review.',
  under_review: 'Currently active in the manual review queue.',
  approved: 'Request details verified inside our tracking window.',
  rejected: 'Request did not satisfy current review criteria.',
  completed: 'Review cycle completed.',
};
