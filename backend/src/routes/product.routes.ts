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

export const productRouter = Router();

productRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const q = req.query.q as string | undefined;
    const activeOnly = req.query.active === 'true';
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const products = await DatabaseService.getProducts(q, activeOnly, company);
    res.json({ products });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch products.' });
  }
});

productRouter.post('/', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { description, notes, active, defaultPrice, oldPrice } = req.body;
    const company = getWriteCompanyEntity(req, res, req.body?.company);
    if (!company) return;
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Product description is required.' });
    }
    const product = await DatabaseService.saveProduct({
      description,
      notes,
      active,
      defaultPrice,
      oldPrice,
      company,
    });
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'CREATE',
      entityType: 'PRODUCT',
      entityId: product.id,
      details: `Created product "${product.description}" [${product.company || 'AMBICA_ENGINEERS'}]`,
      userAgent,
      company: product.company,
    }).catch(() => {});
    res.status(201).json({ product, message: 'Product created successfully.' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to create product.' });
  }
});

productRouter.put('/:id', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getWriteCompanyEntity(req, res, req.body?.company || req.query.company);
    if (!company) return;
    const product = await DatabaseService.updateProduct(req.params.id, req.body, company);
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'UPDATE',
      entityType: 'PRODUCT',
      entityId: product.id,
      details: `Updated product "${product.description}" (Price: ₹${product.defaultPrice || 0}, Old Price: ₹${product.oldPrice || 0}) [${product.company || 'AMBICA_ENGINEERS'}]`,
      userAgent,
      company: product.company,
    }).catch(() => {});
    res.json({ product, message: 'Product updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update product.' });
  }
});

productRouter.delete('/', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'products', 'PRODUCT')
);

productRouter.delete('/:id', authMiddleware, requireRole(['ADMIN']), (req: AuthenticatedRequest, res: Response) =>
  handleAdminEntityDelete(req, res, 'products', 'PRODUCT')
);
