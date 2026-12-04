import { Router, Response } from 'express';
import { DatabaseService } from '../services/database.service';
import { AuditService } from '../services/audit.service';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
  getWriteCompanyEntity,
} from '../middleware/auth.middleware';
import { handleAdminEntityDelete } from './delete.helper';

export const customerRouter = Router();

customerRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const q = req.query.q as string | undefined;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const customers = await DatabaseService.getCustomers(q, company);
    res.json({ customers });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch customers.' });
  }
});

customerRouter.get('/:id', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getWriteCompanyEntity(req, res, req.query.company);
    if (!company) return;
    const customer = await DatabaseService.getCustomerById(req.params.id, company);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    res.json({ customer });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch customer.' });
  }
});

customerRouter.post('/', authMiddleware, requireRole(['ADMIN', 'SALES']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { name, contactPerson, designation, phone, email, city, state, gstin, notes } = req.body;
    const company = getWriteCompanyEntity(req, res, req.body?.company);
    if (!company) return;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }
    const customer = await DatabaseService.saveCustomer({
      name,
      contactPerson,
      designation,
      phone,
      email,
      city,
      state,
      gstin,
      notes,
      company,
    });

    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'CREATE',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      details: `Created customer record for ${customer.name} (${customer.city || ''}) [${customer.company || 'AMBICA_ENGINEERS'}]`,
      userAgent,
      company: customer.company,
    }).catch(() => {});

    res.status(201).json({ customer, message: 'Customer created successfully.' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to save customer.' });
  }
});

customerRouter.put('/:id', authMiddleware, requireRole(['ADMIN', 'SALES']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getWriteCompanyEntity(req, res, req.body?.company || req.query.company);
    if (!company) return;
    const customer = await DatabaseService.updateCustomer(req.params.id, req.body, company);

    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'UPDATE',
      entityType: 'CUSTOMER',
      entityId: customer.id,
      details: `Updated customer ${customer.name}${customer.gstin ? ` (GSTIN: ${customer.gstin})` : ''} [${customer.company || 'AMBICA_ENGINEERS'}]`,
      userAgent,
      company: customer.company,
    }).catch(() => {});

    res.json({ customer, message: 'Customer updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update customer.' });
  }
});

customerRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'customers', 'CUSTOMER')
);

customerRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'customers', 'CUSTOMER')
);
