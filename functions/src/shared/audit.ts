import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { AuditAction } from './validate.js';

export interface AuditLogInput {
  adminUid: string;
  adminEmail: string;
  action: AuditAction;
  targetCollection: string;
  targetId: string;
}

/** Appends an immutable admin audit log entry to auditLogs. */
export async function writeAuditLog(db: Firestore, input: AuditLogInput): Promise<string> {
  const ref = db.collection('auditLogs').doc();
  await ref.set({
    adminUid: input.adminUid,
    adminEmail: input.adminEmail,
    action: input.action,
    targetCollection: input.targetCollection,
    targetId: input.targetId,
    timestamp: FieldValue.serverTimestamp(),
  });
  return ref.id;
}
