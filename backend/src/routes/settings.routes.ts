import { Router, Request, Response } from 'express';
import { FirestoreService } from '../services/firestore.service';
import { R2Service } from '../services/r2.service';
import { config } from '../config';

export const settingsRouter = Router();

settingsRouter.get('/status', async (_req: Request, res: Response) => {
  try {
    const databases = await FirestoreService.getDatabaseStatus();
    res.json({
      storageMode: 'DUAL_FIREBASE_FIRESTORE',
      googleSheetsEnabled: false,
      excelExportsEnabled: false,
      documentFormat: 'PDF_AND_HTML',
      databases,
      r2Configured: R2Service.isConfigured(),
      r2BucketName: config.r2BucketName || null,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to inspect database status.' });
  }
});
