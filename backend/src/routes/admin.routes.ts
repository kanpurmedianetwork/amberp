import { Router, Response } from 'express';
import {
  authMiddleware,
  requireRole,
  AuthenticatedRequest,
  getReadCompanyScope,
} from '../middleware/auth.middleware';
import { DatabaseService } from '../services/database.service';
import { AuditService } from '../services/audit.service';
import { IpApprovalService } from '../services/ip-approval.service';
import { LoginSecurityService } from '../services/login-security.service';
import { UserAccessService } from '../services/user-access.service';
import { R2Service } from '../services/r2.service';
import { CompanyEntity } from '../types';

export const adminRouter = Router();

// Protect ALL admin routes: Must be authenticated and have ADMIN role
adminRouter.use(authMiddleware);
adminRouter.use(requireRole(['ADMIN']));

// ==========================================
// 1. DOWNLOAD ALL DATA (FULL JSON DATABASE DUMP)
// ==========================================
adminRouter.get('/export/all-json', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await DatabaseService.init();
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const isPanels = company === 'AMBICA_PANELS';
    const isEngineers = company === 'AMBICA_ENGINEERS';

    const [customers, products, enquiries, orders, quotations, pis, docLogs, stats] = await Promise.all([
      DatabaseService.getCustomers(undefined, company),
      DatabaseService.getProducts(undefined, false, company),
      DatabaseService.getEnquiries(undefined, undefined, company),
      DatabaseService.getOrders(undefined, company),
      DatabaseService.getQuotations(undefined, company),
      DatabaseService.getPIs(undefined, company),
      DatabaseService.getDocLog(undefined, undefined, company),
      DatabaseService.getDashboardStats(company),
    ]);

    const exportLogs = await AuditService.getExportLogs(company);
    const loginLogs = await AuditService.getLoginLogs(company);
    const editLogs = await AuditService.getEditLogs(undefined, undefined, company);

    const fullDump = {
      meta: {
        exportedAt: new Date().toISOString(),
        exportedBy: req.user,
        system: isPanels
          ? 'Ambica Panels (India) Pvt. Ltd. ERP'
          : isEngineers
          ? 'Ambica Engineers & Lubricants Ltd. ERP'
          : 'Ambica Group Consolidated ERP',
        scope: company || 'ALL',
        version: '1.0.0',
      },
      stats,
      data: {
        customers,
        products,
        enquiries,
        orders,
        quotations,
        proformaInvoices: pis,
        documentLogs: docLogs,
      },
      audit: {
        exportHistory: exportLogs,
        loginHistory: loginLogs,
        editHistory: editLogs,
      },
    };

    const jsonStr = JSON.stringify(fullDump, null, 2);
    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    const totalRecords =
      customers.length + products.length + enquiries.length + orders.length + quotations.length + pis.length;
    const fileSizeStr = `${(Buffer.byteLength(jsonStr, 'utf-8') / 1024).toFixed(1)} KB`;

    await AuditService.recordExport({
      user: req.user!,
      ip,
      exportType: isPanels ? 'PANELS_JSON_BACKUP' : isEngineers ? 'ENGINEERS_JSON_BACKUP' : 'FULL_JSON_BACKUP',
      format: 'JSON',
      recordsCount: totalRecords,
      fileSize: fileSizeStr,
      userAgent,
      company: company && company !== 'ALL' ? company : undefined,
    });

    const prefix = isPanels ? 'Ambica_Panels' : isEngineers ? 'Ambica_Engineers' : 'Ambica_Consolidated';
    const filename = `${prefix}_ERP_FULL_DATABASE_DUMP_${new Date().toISOString().split('T')[0]}.json`;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(jsonStr);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to export full JSON backup.' });
  }
});

// ==========================================
// 2. EXPORT INDIVIDUAL CSV TABLES
// ==========================================
adminRouter.get('/export/csv/:entity', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await DatabaseService.init();
    const entity = (req.params.entity || '').toLowerCase().trim();
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const isPanels = company === 'AMBICA_PANELS';
    const isEngineers = company === 'AMBICA_ENGINEERS';

    let csvData = '';
    let recordCount = 0;
    let exportType = '';

    const escapeCsv = (val: any) => {
      if (val === null || val === undefined) return '""';
      let str = String(val);
      // Guard against Excel/Sheets CSV formula injection (CWE-1236)
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };

    if (entity === 'customers') {
      exportType = isPanels ? 'PANELS_CUSTOMERS_CSV' : isEngineers ? 'ENGINEERS_CUSTOMERS_CSV' : 'CUSTOMERS_CSV';
      const data = await DatabaseService.getCustomers(undefined, company);
      recordCount = data.length;
      csvData = 'Customer ID,Name,Contact Person,Phone,Email,City,State,Entity\n';
      csvData += data
        .map((c) =>
          [c.id, c.name, c.contactPerson || '', c.phone || '', c.email || '', c.city || '', c.state || '', c.company || '']
            .map(escapeCsv)
            .join(',')
        )
        .join('\n');
    } else if (entity === 'products') {
      exportType = isPanels ? 'PANELS_PRODUCTS_CSV' : isEngineers ? 'ENGINEERS_PRODUCTS_CSV' : 'PRODUCTS_CSV';
      const data = await DatabaseService.getProducts(undefined, false, company);
      recordCount = data.length;
      csvData = 'Product ID,Description,Price,Old Price,Active,Entity\n';
      csvData += data
        .map((p) =>
          [p.id, p.description, p.defaultPrice || 0, p.oldPrice || 0, p.active ? 'Yes' : 'No', p.company || '']
            .map(escapeCsv)
            .join(',')
        )
        .join('\n');
    } else if (entity === 'enquiries') {
      exportType = isPanels ? 'PANELS_ENQUIRIES_CSV' : isEngineers ? 'ENGINEERS_ENQUIRIES_CSV' : 'ENQUIRIES_CSV';
      const data = await DatabaseService.getEnquiries(undefined, undefined, company);
      recordCount = data.length;
      csvData = 'Enquiry ID,Date,Customer,Assigned,City,State,Phone,Status,Summary,Entity\n';
      csvData += data
        .map((e) =>
          [
            e.id,
            e.date,
            e.customer,
            e.assignedPerson || '',
            e.city || '',
            e.state || '',
            e.phone || '',
            e.status,
            e.allSummary || '',
            e.company || '',
          ]
            .map(escapeCsv)
            .join(',')
        )
        .join('\n');
    } else if (entity === 'orders') {
      exportType = isPanels ? 'PANELS_ORDERS_CSV' : isEngineers ? 'ENGINEERS_ORDERS_CSV' : 'ORDERS_CSV';
      const data = await DatabaseService.getOrders(undefined, company);
      recordCount = data.length;
      csvData = 'Order ID,Date,Customer,Reference,City,Status,Items,Entity\n';
      csvData += data
        .map((o) =>
          [o.id, o.date, o.customer, o.reference || '', o.city || '', o.status, o.allSummary || '', o.company || '']
            .map(escapeCsv)
            .join(',')
        )
        .join('\n');
    } else if (entity === 'quotations') {
      exportType = isPanels ? 'PANELS_QUOTATIONS_CSV' : isEngineers ? 'ENGINEERS_QUOTATIONS_CSV' : 'QUOTATIONS_CSV';
      const data = await DatabaseService.getQuotations(undefined, company);
      recordCount = data.length;
      csvData = 'Quotation ID,Date,Customer,City,Status,Items,Entity\n';
      csvData += data
        .map((q) => [q.id, q.date, q.customer, q.city || '', q.status, q.allSummary || '', q.company || ''].map(escapeCsv).join(','))
        .join('\n');
    } else if (entity === 'pi') {
      exportType = isPanels ? 'PANELS_PI_CSV' : isEngineers ? 'ENGINEERS_PI_CSV' : 'PI_CSV';
      const data = await DatabaseService.getPIs(undefined, company);
      recordCount = data.length;
      csvData = 'PI ID,Date,Customer,PO Number,City,Status,Items,Entity\n';
      csvData += data
        .map((p) =>
          [p.id, p.date, p.customer, p.purchaseOrder || '', p.city || '', p.status, p.allSummary || '', p.company || '']
            .map(escapeCsv)
            .join(',')
        )
        .join('\n');
    } else {
      return res.status(400).json({
        error: `Unknown export entity: ${entity}. Use customers, products, enquiries, orders, quotations, or pi.`,
      });
    }

    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    const fileSizeStr = `${(Buffer.byteLength(csvData, 'utf-8') / 1024).toFixed(1)} KB`;

    await AuditService.recordExport({
      user: req.user!,
      ip,
      exportType,
      format: 'CSV',
      recordsCount: recordCount,
      fileSize: fileSizeStr,
      userAgent,
      company: company && company !== 'ALL' ? company : undefined,
    });

    const prefix = isPanels ? 'Ambica_Panels' : isEngineers ? 'Ambica_Engineers' : 'Ambica_Consolidated';
    const filename = `${prefix}_${entity.toUpperCase()}_EXPORT_${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvData);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to export CSV.' });
  }
});

// ==========================================
// 4. AUDIT QUERY ENDPOINTS
// ==========================================
adminRouter.get('/audit/exports', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const logs = await AuditService.getExportLogs(company);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch export audit logs.' });
  }
});

adminRouter.get('/audit/logins', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const logs = await AuditService.getLoginLogs(company);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch login audit logs.' });
  }
});

adminRouter.get('/audit/edits', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string;
    const entityType = req.query.entityType as string;
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const logs = await AuditService.getEditLogs(search, entityType, company);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch edit audit logs.' });
  }
});

adminRouter.get('/audit/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = getReadCompanyScope(req, res, req.query.company);
    if (!company) return;
    const stats = await AuditService.getAuditStats(company);
    res.json({ stats });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch audit stats.' });
  }
});

// ==========================================
// 5. LOGIN IP APPROVAL WORKFLOW (ADMIN ONLY)
// ==========================================
adminRouter.get('/ip-approvals', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await IpApprovalService.listApprovals();
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch IP approval requests.' });
  }
});

adminRouter.post('/ip-approvals/:id/decision', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = decodeURIComponent(req.params.id);
    const decision = String(req.body?.decision || '').toUpperCase();
    if (decision !== 'APPROVED' && decision !== 'REJECTED') {
      return res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
    }
    const updated = await IpApprovalService.resolveApproval(
      id,
      decision as 'APPROVED' | 'REJECTED',
      req.user!.email
    );
    res.json({
      approval: updated,
      message:
        decision === 'APPROVED'
          ? `Approved IP ${updated.requestedIp} for ${updated.email}.`
          : `Rejected IP ${updated.requestedIp} for ${updated.email}.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to resolve IP approval.' });
  }
});

adminRouter.post('/trusted-ips/revoke', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { email, ip } = req.body || {};
    if (!email || !ip) {
      return res.status(400).json({ error: 'Both email and ip are required.' });
    }
    const updated = await IpApprovalService.revokeTrustedIp(email, ip, req.user!.email);
    res.json({
      trustedRecord: updated,
      message: `Revoked IP ${ip} for ${email}.`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to revoke trusted IP.' });
  }
});

// ==========================================
// 5B. LOGIN ATTACK LIMITS & LOCKOUT MANAGEMENT (ADMIN ONLY)
// ==========================================
adminRouter.get('/security/limits', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await LoginSecurityService.listSecurityLimits();
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch login security limits.' });
  }
});

adminRouter.post('/security/unlock', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.body || {};
    if (!id || typeof id !== 'string') {
      return res.status(400).json({ error: 'Security limit record id is required.' });
    }
    await LoginSecurityService.unlockLimit(id);

    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: id,
      details: `Cleared login security lockout record ${id}`,
      userAgent,
    }).catch(() => {});

    res.json({ ok: true, message: 'Login lockout / rate limit cleared.' });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to clear security lockout.' });
  }
});

// ==========================================
// 6. USER ACCESS LEVEL MANAGEMENT (ADMIN ONLY)
// ==========================================
adminRouter.get('/users', async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const users = await UserAccessService.listUsers();
    res.json({ users });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to load user access directory.' });
  }
});

adminRouter.put('/users/access', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { email, role, allowedCompanies, name } = req.body || {};
    if (!email) {
      return res.status(400).json({ error: 'Employee email is required.' });
    }

    const updated = await UserAccessService.updateUserAccess(
      email,
      { role, allowedCompanies, name },
      req.user!.email
    );

    const ip = AuditService.getClientIp(req);
    const userAgent = (req.headers['user-agent'] as string) || 'Unknown Device';
    AuditService.recordEdit({
      user: req.user!,
      ip,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: updated.email,
      details: `Updated access for ${updated.name} -> Role: ${updated.role}, Companies: ${updated.allowedCompanies.join(', ')}`,
      userAgent,
    }).catch(() => {});

    res.json({
      user: updated,
      message: `Updated access for ${updated.name} (${updated.role}).`,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Failed to update user access level.' });
  }
});

// ==========================================
// 7. CLOUDFLARE R2 DOCUMENT UPLOAD (ADMIN ONLY)
// ==========================================
adminRouter.post('/r2/upload-document', async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!R2Service.isConfigured()) {
      return res.status(503).json({ error: 'Cloudflare R2 storage is not configured.' });
    }
    const { key, base64, contentType } = req.body || {};
    const cleanKey = String(key || '').trim().replace(/^\/+/, '');
    if (
      !cleanKey ||
      cleanKey.includes('..') ||
      !/^(ambica_engineers|ambica_panels)\/(quotations|pi)\/[A-Za-z0-9_ .-]+\/[^/\\?#]+\.(pdf|html)$/i.test(
        cleanKey
      )
    ) {
      return res.status(400).json({ error: 'Invalid R2 destination key.' });
    }
    if (!base64 || typeof base64 !== 'string') {
      return res.status(400).json({ error: 'Document base64 payload is required.' });
    }

    const buffer = Buffer.from(base64, 'base64');
    if (buffer.length === 0 || buffer.length > 8 * 1024 * 1024) {
      return res.status(400).json({ error: 'Document size must be between 1 byte and 8 MB.' });
    }

    const mime =
      contentType === 'text/html' || contentType === 'text/html; charset=utf-8'
        ? 'text/html; charset=utf-8'
        : 'application/pdf';

    const url = await R2Service.uploadBuffer(buffer, cleanKey, mime);
    if (!url) {
      return res.status(502).json({ error: R2Service.lastError || 'Failed to upload document to Cloudflare R2.' });
    }

    res.json({ ok: true, key: cleanKey, url });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'R2 upload failed.' });
  }
});
