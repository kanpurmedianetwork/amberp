import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { DatabaseService } from '../services/database.service';
import { DocumentService } from '../services/document.service';
import { AuditService } from '../services/audit.service';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
  getWriteCompanyEntity,
  assertCompanyAccess,
  canUserAccessCompany,
} from '../middleware/auth.middleware';

export const documentRouter = Router();

function resolveAuthorizedDocumentFile(
  req: AuthenticatedRequest,
  res: Response,
  rawFilePath: string
): string | null {
  if (!rawFilePath || !fs.existsSync(rawFilePath)) {
    res.status(404).json({ error: 'File not found.' });
    return null;
  }

  const resolved = path.resolve(rawFilePath);
  const allowedDirs = [
    path.resolve(__dirname, '../../output'),
    path.resolve(os.tmpdir(), 'ambica-output'),
  ];
  const isInsideOutputDir = allowedDirs.some((dir) => resolved.startsWith(dir + path.sep));
  if (!isInsideOutputDir) {
    res.status(403).json({ error: 'Access forbidden.' });
    return null;
  }

  if (!canUserAccessCompany(req.user, 'AMBICA_PANELS') && /APIPL|ENR-AP|AMBICA_PANELS|\bAP[_-]/i.test(resolved)) {
    res.status(403).json({ error: 'Access Denied: Your account cannot access Ambica Panels documents.' });
    return null;
  }

  return resolved;
}

documentRouter.get('/history', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string | undefined;
    const type = req.query.type as string | undefined;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const entries = await DatabaseService.getDocLog(search, type, company);
    res.json({ documents: entries });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch document history.' });
  }
});

documentRouter.delete('/history', authMiddleware, requireRole(['ADMIN']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const type = String(req.query.type || req.body?.type || '').trim();
    const documentNo = String(req.query.documentNo || req.body?.documentNo || '').trim();
    if (!type || !documentNo) {
      return res.status(400).json({ error: 'Both type and documentNo are required.' });
    }
    const company = getWriteCompanyEntity(req, res, req.query.company || req.body?.company || documentNo);
    if (!company) return;

    const result = await DatabaseService.deleteDocLogEntry(type, documentNo, company);
    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    const entityType = type.toUpperCase() === 'ORDER' ? 'ORDER' : type.toUpperCase() === 'PI' ? 'PI' : 'QUOTATION';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'DELETE',
      entityType,
      entityId: result.documentNo,
      details: `Admin deleted Document Log (${type.toUpperCase()}) ${result.documentNo} [${result.company}]`,
      userAgent,
      company: result.company,
    }).catch(() => {});

    res.json({ deleted: true, ...result, message: `Document log ${result.documentNo} deleted.` });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to delete document log entry.' });
  }
});

documentRouter.get('/download', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  try {
    const filePath = req.query.file as string;
    const resolved = resolveAuthorizedDocumentFile(req, res, filePath);
    if (!resolved) return;

    const fileName = path.basename(resolved);
    res.download(resolved, fileName);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to download file.' });
  }
});

// Dynamic View / Print Route (Authenticated & Company-Scoped)
documentRouter.get('/view', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const type = ((req.query.type as string) || '').toLowerCase();
    const id = (req.query.id as string) || '';
    const filePath = (req.query.file as string) || '';

    if ((type === 'quotation' || type === 'pi') && id) {
      if (!assertCompanyAccess(req, res, id)) return;
      const html =
        type === 'quotation'
          ? await DocumentService.getQuotationHtmlById(id)
          : await DocumentService.getPIHtmlById(id);
      if (!html) {
        return res.status(404).send(type === 'quotation' ? 'Quotation not found.' : 'Proforma Invoice not found.');
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(html);
    }

    if (filePath) {
      const resolved = resolveAuthorizedDocumentFile(req, res, filePath);
      if (!resolved) return;
      const content = fs.readFileSync(resolved, 'utf-8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(content);
    }

    res.status(404).send('Document not found.');
  } catch (err: any) {
    res.status(500).send('Error rendering document.');
  }
});
