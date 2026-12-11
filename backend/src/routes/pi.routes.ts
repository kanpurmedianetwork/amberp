import { Router, Response } from 'express';
import { DatabaseService } from '../services/database.service';
import { DocumentService } from '../services/document.service';
import { AuditService } from '../services/audit.service';
import { resolveCompanyEntity } from '../config';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
  assertCompanyAccess,
  sanitizeRecordForViewer,
} from '../middleware/auth.middleware';
import { handleAdminEntityDelete } from './delete.helper';

export const piRouter = Router();

piRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const pis = await DatabaseService.getPIs(search, company);
    res.json({ pis: pis.map((p) => sanitizeRecordForViewer(p, req.user)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch Proforma Invoices.' });
  }
});

piRouter.post('/generate', authMiddleware, requireRole(['ADMIN', 'OPERATIONS']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { orderId } = req.body;
    if (!orderId) {
      return res.status(400).json({ error: 'Source orderId is required.' });
    }
    if (!assertCompanyAccess(req, res, orderId)) return;
    const result = await DocumentService.generatePI(orderId);
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'GENERATE',
      entityType: 'PI',
      entityId: result.docNo,
      details: `Generated Proforma Invoice ${result.docNo} from order/quotation ${orderId}`,
      userAgent,
      company: resolveCompanyEntity(result.docNo),
    }).catch(() => {});
    res.status(201).json({
      message: `Proforma Invoice ${result.docNo} generated successfully.`,
      ...result,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to generate Proforma Invoice.' });
  }
});

piRouter.put('/:id', authMiddleware, requireRole(['ADMIN', 'OPERATIONS', 'SALES']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = decodeURIComponent(req.params.id);
    if (!assertCompanyAccess(req, res, id)) return;
    const { items, remarks, changeNote, packingForwarding, paymentTerms, deliveryTerms, freightTerms } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Valid items array with at least one item is required.' });
    }

    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    const updated = await DatabaseService.updatePI(
      id,
      { items, remarks, changeNote, packingForwarding, paymentTerms, deliveryTerms, freightTerms },
      req.user!,
      ip,
      userAgent
    );

    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'UPDATE',
      entityType: 'PI',
      entityId: id,
      details: `Updated Proforma Invoice to v${updated.version || 2}: ${changeNote || 'Price update & item changes'} (${updated.items.length} items)`,
      userAgent,
      company: updated.company,
    }).catch(() => {});

    res.json({
      message: `Proforma Invoice ${id} updated successfully (v${updated.version || 2}).`,
      pi: sanitizeRecordForViewer(updated, req.user),
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update Proforma Invoice.' });
  }
});

piRouter.get('/:id/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = decodeURIComponent(req.params.id);
    if (!assertCompanyAccess(req, res, id)) return;
    const pis = await DatabaseService.getPIs(undefined, resolveCompanyEntity(id));
    const pi = pis.find((p) => p.id.toLowerCase() === id.toLowerCase());
    if (!pi) {
      return res.status(404).json({ error: 'Proforma Invoice not found.' });
    }
    const isAdminUser = req.user?.role === 'ADMIN';
    const sanitized = sanitizeRecordForViewer(pi, req.user);
    res.json({
      id: pi.id,
      version: pi.version || 1,
      currentItems: pi.items,
      lastModified: {
        by: pi.lastModifiedByName,
        email: pi.lastModifiedByEmail,
        role: pi.lastModifiedByRole,
        ...(isAdminUser ? { ip: pi.lastModifiedByIp } : {}),
        at: pi.lastModifiedAt,
        note: pi.lastChangeNote,
      },
      versionHistory: sanitized.versionHistory || [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch Proforma Invoice history.' });
  }
});

piRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'proformaInvoices', 'PI')
);

piRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'proformaInvoices', 'PI')
);
