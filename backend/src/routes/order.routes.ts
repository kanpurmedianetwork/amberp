import { Router, Response } from 'express';
import { DatabaseService } from '../services/database.service';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
  getWriteCompanyEntity,
  assertCompanyAccess,
} from '../middleware/auth.middleware';
import { handleAdminEntityDelete } from './delete.helper';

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

orderRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'orders', 'ORDER')
);

orderRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'orders', 'ORDER')
);
