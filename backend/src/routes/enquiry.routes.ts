import { Router, Response } from 'express';
import { DatabaseService } from '../services/database.service';
import { AuditService } from '../services/audit.service';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
  getWriteCompanyEntity,
  assertCompanyAccess,
  canUserAccessCompany,
  sanitizeRecordForViewer,
} from '../middleware/auth.middleware';
import { handleAdminEntityDelete } from './delete.helper';

export const enquiryRouter = Router();

enquiryRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const status = req.query.status as string | undefined;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const enquiries = await DatabaseService.getEnquiries(search, status, company);
    res.json({ enquiries: enquiries.map((e) => sanitizeRecordForViewer(e, req.user)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch enquiries.' });
  }
});

enquiryRouter.get('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!assertCompanyAccess(req, res, req.params.id)) return;
    const enquiry = await DatabaseService.getEnquiryById(req.params.id);
    if (!enquiry) {
      return res.status(404).json({ error: 'Enquiry not found.' });
    }
    if (enquiry.company && !canUserAccessCompany(req.user, enquiry.company)) {
      return res.status(403).json({ error: 'Access Denied: You do not have permission for this company.' });
    }
    res.json({ enquiry: sanitizeRecordForViewer(enquiry, req.user) });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch enquiry.' });
  }
});

enquiryRouter.post('/', authMiddleware, requireRole(['ADMIN', 'SALES']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      customer,
      contactPerson,
      assignedPerson,
      city,
      state,
      phone,
      email,
      reference,
      status,
      remarks,
      packingForwarding,
      paymentTerms,
      deliveryTerms,
      freightTerms,
      items,
    } = req.body;
    const company = getWriteCompanyEntity(req, res, req.body?.company);
    if (!company) return;
    if (!customer) {
      return res.status(400).json({ error: 'Customer is required.' });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'At least one item is required.' });
    }

    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';

    const enquiry = await DatabaseService.saveEnquiry({
      customer,
      contactPerson,
      assignedPerson: assignedPerson || req.user?.name,
      city,
      state,
      phone,
      email,
      reference,
      status: status || 'Open',
      remarks,
      packingForwarding,
      paymentTerms,
      deliveryTerms,
      freightTerms,
      items,
      company,
      user: req.user!,
      ip,
    });

    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'CREATE',
      entityType: 'ENQUIRY',
      entityId: enquiry.id,
      details: `Created Enquiry for ${enquiry.customer} with ${enquiry.items.length} item(s)`,
      userAgent,
      company: enquiry.company,
    }).catch(() => {});

    res.status(201).json({
      enquiry: sanitizeRecordForViewer(enquiry, req.user),
      message: `Enquiry ${enquiry.id} created successfully.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to save enquiry.' });
  }
});

enquiryRouter.put('/:id', authMiddleware, requireRole(['ADMIN', 'SALES']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!assertCompanyAccess(req, res, req.params.id)) return;
    if (req.body?.company && !assertCompanyAccess(req, res, req.body.company)) return;
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';

    const enquiry = await DatabaseService.updateEnquiry(
      req.params.id,
      req.body,
      req.user!,
      ip,
      userAgent
    );

    res.json({
      enquiry: sanitizeRecordForViewer(enquiry, req.user),
      message: `Enquiry ${enquiry.id} updated successfully to v${enquiry.version || 2}.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update enquiry.' });
  }
});

enquiryRouter.get('/:id/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!assertCompanyAccess(req, res, req.params.id)) return;
    const enquiry = await DatabaseService.getEnquiryById(req.params.id);
    if (!enquiry) {
      return res.status(404).json({ error: 'Enquiry not found.' });
    }
    if (enquiry.company && !canUserAccessCompany(req.user, enquiry.company)) {
      return res.status(403).json({ error: 'Access Denied: You do not have permission for this company.' });
    }
    const isAdminUser = req.user?.role === 'ADMIN';
    const sanitized = sanitizeRecordForViewer(enquiry, req.user);
    res.json({
      id: enquiry.id,
      currentVersion: enquiry.version || 1,
      createdBy: {
        name: enquiry.createdByName || enquiry.assignedPerson || 'Sales Executive',
        email: enquiry.createdByEmail || '',
        role: enquiry.createdByRole || 'SALES',
        ...(isAdminUser ? { ip: enquiry.createdByIp || 'Recorded' } : {}),
        at: enquiry.createdAt || enquiry.date,
      },
      lastModified: {
        name: enquiry.lastModifiedByName,
        email: enquiry.lastModifiedByEmail,
        role: enquiry.lastModifiedByRole,
        ...(isAdminUser ? { ip: enquiry.lastModifiedByIp } : {}),
        at: enquiry.lastModifiedAt,
        note: enquiry.lastChangeNote,
      },
      versionHistory: sanitized.versionHistory || [],
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch enquiry version history.' });
  }
});

enquiryRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'enquiries', 'ENQUIRY')
);

enquiryRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'enquiries', 'ENQUIRY')
);
