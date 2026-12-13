import { AuditLog } from '../models/AuditLog';
import { User } from '../models/User';
import { effectiveOwnerId, type AuthRequest } from '../middleware/auth';

interface AuditInput {
  action: string;
  entity: string;
  entityId?: string;
  propertyId?: string;
  details: string;
}

/** Fire-and-forget audit trail — a logging failure never breaks the main action. */
export async function logAudit(req: AuthRequest, input: AuditInput): Promise<void> {
  try {
    if (!req.user) return;
    const actor = await User.findById(req.user.sub).select('name');
    await AuditLog.create({
      ownerId: effectiveOwnerId(req),
      propertyId: input.propertyId,
      actorId: req.user.sub,
      actorName: actor?.name ?? 'Team',
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      details: input.details,
    });
  } catch (error) {
    console.error('Audit log failed', error);
  }
}
