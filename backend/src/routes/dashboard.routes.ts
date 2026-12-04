import { Router, Response } from 'express';
import { DatabaseService } from '../services/database.service';
import { authMiddleware, AuthenticatedRequest, getReadCompanyScope } from '../middleware/auth.middleware';

export const dashboardRouter = Router();

dashboardRouter.get('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const stats = await DatabaseService.getDashboardStats(company);
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch dashboard metrics.' });
  }
});
