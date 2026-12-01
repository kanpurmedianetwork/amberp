import { Router, Response } from 'express';
import { DatabaseService } from '../services/database.service';
import { AuditService } from '../services/audit.service';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';

export const productRouter = Router();

productRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const q = req.query.q as string | undefined;
    const activeOnly = req.query.active === 'true';
    const company = req.query.company as any;
    const products = await DatabaseService.getProducts(q, activeOnly, company);
    res.json({ products });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch products.' });
  }
});

productRouter.post('/', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { description, notes, active, company } = req.body;
    if (!description || !description.trim()) {
      return res.status(400).json({ error: 'Product description is required.' });
    }
    const product = await DatabaseService.saveProduct({ description, notes, active, company });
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
    const company = (req.body?.company || req.query.company) as any;
    const product = await DatabaseService.updateProduct(req.params.id, req.body, company);
    res.json({ product, message: 'Product updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update product.' });
  }
});
