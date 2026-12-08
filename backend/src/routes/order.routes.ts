import { Router, Response } from 'express';
import { z } from 'zod';
import { DatabaseService } from '../services/database.service';
import { AuditService } from '../services/audit.service';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
  getWriteCompanyEntity,
  assertCompanyAccess,
} from '../middleware/auth.middleware';
import { handleAdminEntityDelete } from './delete.helper';

const dispatchUpdateSchema = z.object({
  id: z.string().min(1).max(100).optional(),
  company: z.string().max(40).optional(),
  dispatchStatus: z.enum(['PENDING', 'READY_TO_DISPATCH', 'DISPATCHED', 'IN_TRANSIT', 'DELIVERED']),
  modeOfDispatch: z.string().max(120).optional(),
  transporterName: z.string().max(160).optional(),
  docketNumber: z.string().max(120).optional(),
  vehicleNumber: z.string().max(60).optional(),
  trackingUrl: z.string().max(500).optional(),
  dispatchDate: z.string().max(30).optional(),
  expectedDeliveryDate: z.string().max(30).optional(),
  deliveredDate: z.string().max(30).optional(),
  dispatchRemarks: z.string().max(600).optional(),
});

export const orderRouter = Router();

orderRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const orders = await DatabaseService.getOrders(search, company);
    res.json({ orders });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch orders.' });
  }
});

orderRouter.post('/convert', authMiddleware, requireRole(['ADMIN', 'OPERATIONS']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { enquiryId, modeOfDispatch, docketNumber } = req.body;
    if (!enquiryId) {
      return res.status(400).json({ error: 'Source enquiryId is required.' });
    }
    if (!assertCompanyAccess(req, res, enquiryId)) return;
    const company = getWriteCompanyEntity(req, res, req.body?.company || enquiryId);
    if (!company) return;
    const order = await DatabaseService.convertEnquiryToOrder(enquiryId, { modeOfDispatch, docketNumber, company });
    res.status(201).json({ order, message: `Enquiry converted into Order ${order.id}.` });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to convert enquiry to order.' });
  }
});

async function handleDispatchUpdate(req: AuthenticatedRequest, res: Response) {
  try {
    const parsed = dispatchUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid dispatch payload.' });
    }

    const orderId = String(req.params.id || req.query.id || parsed.data.id || '').trim();
    if (!orderId) {
      return res.status(400).json({ error: 'Order ID is required.' });
    }

    if (!assertCompanyAccess(req, res, orderId)) return;
    const company = getWriteCompanyEntity(req, res, parsed.data.company || req.query.company || orderId);
    if (!company) return;

    const updated = await DatabaseService.updateOrderDispatch(
      orderId,
      {
        dispatchStatus: parsed.data.dispatchStatus,
        modeOfDispatch: parsed.data.modeOfDispatch,
        transporterName: parsed.data.transporterName,
        docketNumber: parsed.data.docketNumber,
        vehicleNumber: parsed.data.vehicleNumber,
        trackingUrl: parsed.data.trackingUrl,
        dispatchDate: parsed.data.dispatchDate,
        expectedDeliveryDate: parsed.data.expectedDeliveryDate,
        deliveredDate: parsed.data.deliveredDate,
        dispatchRemarks: parsed.data.dispatchRemarks,
      },
      company,
      req.user?.email
    );

    await AuditService.recordEdit({
      user: req.user!,
      ip: AuditService.getClientIp(req),
      action: 'STATUS_CHANGE',
      entityType: 'ORDER',
      entityId: updated.id,
      details: `Dispatch stage -> ${updated.dispatchStatus}${updated.docketNumber ? ` | Docket: ${updated.docketNumber}` : ''}${updated.transporterName ? ` | Transporter: ${updated.transporterName}` : ''}`,
      userAgent: req.headers['user-agent'] || 'Unknown Device',
      company,
    }).catch(() => {});

    res.json({
      order: updated,
      message: `Dispatch tracking updated for ${updated.id} (${updated.status}).`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update dispatch tracking.' });
  }
}

orderRouter.put('/dispatch', authMiddleware, requireRole(['ADMIN', 'OPERATIONS']), handleDispatchUpdate);

orderRouter.put('/:id/dispatch', authMiddleware, requireRole(['ADMIN', 'OPERATIONS']), handleDispatchUpdate);

orderRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'orders', 'ORDER')
);

orderRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'orders', 'ORDER')
);
