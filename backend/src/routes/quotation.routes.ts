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

export const quotationRouter = Router();

quotationRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const quotations = await DatabaseService.getQuotations(search, company);
    res.json({ quotations: quotations.map((q) => sanitizeRecordForViewer(q, req.user)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch quotations.' });
  }
});

quotationRouter.post('/generate', authMiddleware, requireRole(['ADMIN', 'SALES']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { enquiryId } = req.body;
    if (!enquiryId) {
      return res.status(400).json({ error: 'Source enquiryId is required.' });
    }
    if (!assertCompanyAccess(req, res, enquiryId)) return;
    const result = await DocumentService.generateQuotation(enquiryId);
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'GENERATE',
      entityType: 'QUOTATION',
      entityId: result.docNo,
      details: `Generated Quotation ${result.docNo} from enquiry ${enquiryId}`,
      userAgent,
      company: resolveCompanyEntity(result.docNo),
    }).catch(() => {});
    res.status(201).json({
      message: `Quotation ${result.docNo} generated successfully.`,
      ...result,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to generate quotation.' });
  }
});

quotationRouter.put('/:id', authMiddleware, requireRole(['ADMIN', 'SALES', 'OPERATIONS']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = decodeURIComponent(req.params.id);
    if (!assertCompanyAccess(req, res, id)) return;
    const { items, remarks, changeNote, packingForwarding, paymentTerms, deliveryTerms, freightTerms } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Valid items array with at least one item is required.' });
    }

    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    const updated = await DatabaseService.updateQuotation(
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
      entityType: 'QUOTATION',
      entityId: id,
      details: `Updated Quotation to v${updated.version || 2}: ${changeNote || 'Price update & item changes'} (${updated.items.length} items)`,
      userAgent,
      company: updated.company,
    }).catch(() => {});

    res.json({
      message: `Quotation ${id} updated successfully (v${updated.version || 2}).`,
      quotation: sanitizeRecordForViewer(updated, req.user),
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update quotation.' });
  }
});

quotationRouter.get('/:id/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = decodeURIComponent(req.params.id);
    if (!assertCompanyAccess(req, res, id)) return;
    const quotations = await DatabaseService.getQuotations(undefined, resolveCompanyEntity(id));
    const qtn = quotations.find((q) => q.id.toLowerCase() === id.toLowerCase());
    if (!qtn) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }
    const isAdminUser = req.user?.role === 'ADMIN';
    const sanitized = sanitizeRecordForViewer(qtn, req.user);
    res.json({
      id: qtn.id,
      version: qtn.version || 1,
      currentItems: qtn.items,
      lastModified: {
        by: qtn.lastModifiedByName,
        email: qtn.lastModifiedByEmail,
        role: qtn.lastModifiedByRole,
        ...(isAdminUser ? { ip: qtn.lastModifiedByIp } : {}),
        at: qtn.lastModifiedAt,
        note: qtn.lastChangeNote,
      },
      versionHistory: sanitized.versionHistory || [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch quotation history.' });
  }
});

quotationRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'quotations', 'QUOTATION')
);

quotationRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'quotations', 'QUOTATION')
);
