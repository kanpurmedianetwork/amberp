import { Response } from 'express';
import { DatabaseService } from '../services/database.service';
import { AuditService } from '../services/audit.service';
import { AuthenticatedRequest, getWriteCompanyEntity } from '../middleware/auth.middleware';

export type DeletableCollection =
  | 'customers'
  | 'products'
  | 'enquiries'
  | 'orders'
  | 'quotations'
  | 'proformaInvoices';

export type AuditableEntityType =
  | 'CUSTOMER'
  | 'PRODUCT'
  | 'ENQUIRY'
  | 'ORDER'
  | 'QUOTATION'
  | 'PI';

export async function handleAdminEntityDelete(
  req: AuthenticatedRequest,
  res: Response,
  collectionName: DeletableCollection,
  entityType: AuditableEntityType
): Promise<void> {
  try {
    const rawId = req.params.id
      ? decodeURIComponent(req.params.id)
      : String(req.query.id || req.body?.id || '').trim();

    if (!rawId) {
      res.status(400).json({ error: `${entityType} ID is required for deletion.` });
      return;
    }

    const companyHint = req.query.company || req.body?.company || rawId;
    const company = getWriteCompanyEntity(req, res, companyHint);
    if (!company) return;

    const result = await DatabaseService.deleteEntityRecord(collectionName, rawId, company);

    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'DELETE',
      entityType,
      entityId: result.id,
      details: `Admin deleted ${entityType} "${result.deletedSummary}" [${result.company}]`,
      userAgent,
      company: result.company,
    }).catch(() => {});

    res.json({
      deleted: true,
      id: result.id,
      company: result.company,
      message: `${entityType} ${result.id} permanently deleted.`,
    });
  } catch (err: any) {
    const msg = err.message || `Failed to delete ${entityType}.`;
    const status = msg.toLowerCase().includes('not found') ? 404 : 400;
    res.status(status).json({ error: msg });
  }
}
