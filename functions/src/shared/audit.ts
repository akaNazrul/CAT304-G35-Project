import { Timestamp, type Firestore } from 'firebase-admin/firestore';

export type AuditAction =
  | 'APPROVE_SUBMISSION'
  | 'REJECT_SUBMISSION'
  | 'SCRAPE_IMPORT'
  | 'IG_AI_IMPORT'
  | 'PUBLISH'
  | 'ARCHIVE'
  | 'DELETE';

export interface AuditEntryInput {
  adminUid: string;
  adminEmail: string;
  action: AuditAction;
  targetCollection: string;
  targetId: string;
}

/** Appends an immutable admin audit log entry to auditLogs. */
export async function recordAuditLog(db: Firestore, entry: AuditEntryInput): Promise<string> {
  const ref = await db.collection('auditLogs').add({
    adminUid: entry.adminUid,
    adminEmail: entry.adminEmail,
    action: entry.action,
    targetCollection: entry.targetCollection,
    targetId: entry.targetId,
    timestamp: Timestamp.now(),
  });
  return ref.id;
}
