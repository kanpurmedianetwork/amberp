import { Router, Response } from 'express';
import { SheetsService } from '../services/sheets.service';
import { DocumentService } from '../services/document.service';
import { AuditService } from '../services/audit.service';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';

export const piRouter = Router();

piRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const company = req.query.company as any;
    const pis = await SheetsService.getPIs(search, company);
    res.json({ pis });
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
    const { items, remarks, changeNote } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Valid items array with at least one item is required.' });
    }

    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    const updated = await SheetsService.updatePI(
      id,
      { items, remarks, changeNote },
      { name: req.user!.name, email: req.user!.email, role: req.user!.role },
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
      pi: updated,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update Proforma Invoice.' });
  }
});

piRouter.get('/:id/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = decodeURIComponent(req.params.id);
    const pis = await SheetsService.getPIs();
    const pi = pis.find((p) => p.id.toLowerCase() === id.toLowerCase());
    if (!pi) {
      return res.status(404).json({ error: 'Proforma Invoice not found.' });
    }
    res.json({
      id: pi.id,
      version: pi.version || 1,
      currentItems: pi.items,
      lastModified: {
        by: pi.lastModifiedByName,
        email: pi.lastModifiedByEmail,
        role: pi.lastModifiedByRole,
        ip: pi.lastModifiedByIp,
        at: pi.lastModifiedAt,
        note: pi.lastChangeNote,
      },
      versionHistory: pi.versionHistory || [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch Proforma Invoice history.' });
  }
});
