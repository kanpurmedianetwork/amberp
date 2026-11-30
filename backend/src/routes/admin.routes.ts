import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';
import { SheetsService } from '../services/sheets.service';
import { AuditService } from '../services/audit.service';
import { CompanyEntity } from '../types';
import { config } from '../config';

export const adminRouter = Router();

// Protect ALL admin routes: Must be authenticated and have ADMIN role
adminRouter.use(authMiddleware);
adminRouter.use(requireRole(['ADMIN']));

// ==========================================
// 1. DOWNLOAD ALL DATA (MASTER EXCEL WORKBOOK)
// ==========================================
adminRouter.get('/export/all-excel', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await SheetsService.init();
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
    const isPanels = company === 'AMBICA_PANELS';
    const isEngineers = company === 'AMBICA_ENGINEERS';

    const [customers, products, enquiries, orders, quotations, pis, docLogs] = await Promise.all([
      SheetsService.getCustomers(undefined, company),
      SheetsService.getProducts(undefined, false, company),
      SheetsService.getEnquiries(undefined, undefined, company),
      SheetsService.getOrders(undefined, company),
      SheetsService.getQuotations(undefined, company),
      SheetsService.getPIs(undefined, company),
      SheetsService.getDocLog(undefined, undefined, company),
    ]);

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Ambica ERP Data Engine';
    wb.lastModifiedBy = req.user?.name || 'Administrator';
    wb.created = new Date();
    wb.modified = new Date();

    // Add scoped sheets
    const shCust = wb.addWorksheet('Customers');
    shCust.addRow(['Customer ID', 'Name', 'Contact Person', 'Phone', 'Email', 'City', 'State', 'Entity']);
    customers.forEach((c) =>
      shCust.addRow([c.id, c.name, c.contactPerson || '', c.phone || '', c.email || '', c.city || '', c.state || '', c.company || ''])
    );

    const shProd = wb.addWorksheet('Products');
    shProd.addRow(['Product ID', 'Description', 'Price', 'Active', 'Entity']);
    products.forEach((p) =>
      shProd.addRow([p.id, p.description, p.defaultPrice || 0, p.active ? 'Yes' : 'No', p.company || ''])
    );

    const shEnq = wb.addWorksheet('Enquiries');
    shEnq.addRow(['Enquiry ID', 'Date', 'Customer', 'City', 'Status', 'Summary', 'Entity']);
    enquiries.forEach((e) =>
      shEnq.addRow([e.id, e.date, e.customer, e.city || '', e.status, e.allSummary || '', e.company || ''])
    );

    const shQuo = wb.addWorksheet('Quotations');
    shQuo.addRow(['Quotation ID', 'Date', 'Customer', 'Source Enquiry', 'Summary', 'Entity']);
    quotations.forEach((q) =>
      shQuo.addRow([q.id, q.date, q.customer, q.sourceEnquiryId || '', q.allSummary || '', q.company || ''])
    );

    const shOrd = wb.addWorksheet('Orders');
    shOrd.addRow(['Order ID', 'Date', 'Customer', 'Source Enquiry', 'Status', 'Summary', 'Entity']);
    orders.forEach((o) =>
      shOrd.addRow([o.id, o.date, o.customer, o.sourceEnquiryId || '', o.status, o.allSummary || '', o.company || ''])
    );

    const shPI = wb.addWorksheet('Proforma Invoices');
    shPI.addRow(['PI ID', 'Date', 'Customer', 'Source Order', 'Status', 'Summary', 'Entity']);
    pis.forEach((p) =>
      shPI.addRow([p.id, p.date, p.customer, p.sourceOrderId || '', p.status, p.allSummary || '', p.company || ''])
    );

    const shLog = wb.addWorksheet('Document Log');
    shLog.addRow(['Timestamp', 'Type', 'Document No', 'Source Ref', 'Customer', 'Entity']);
    docLogs.forEach((l) =>
      shLog.addRow([l.timestamp, l.type, l.documentNo, l.sourceDocument || '', l.customer, l.company || ''])
    );

    const ip = AuditService.getClientIp(req);
    const userAgent = req.headers['user-agent'] || 'Unknown Device';
    const buffer = await wb.xlsx.writeBuffer();
    const fileSizeStr = `${(buffer.byteLength / (1024 * 1024)).toFixed(2)} MB`;
    const totalRecs =
      customers.length + products.length + enquiries.length + orders.length + quotations.length + pis.length;

    await AuditService.recordExport({
      user: req.user!,
      ip,
      exportType: isPanels ? 'PANELS_EXCEL_WORKBOOK' : isEngineers ? 'ENGINEERS_EXCEL_WORKBOOK' : 'FULL_EXCEL_WORKBOOK',
      format: 'XLSX',
      recordsCount: totalRecs,
      fileSize: fileSizeStr,
      userAgent,
      company: company && company !== 'ALL' ? company : undefined,
    });

    const prefix = isPanels ? 'Ambica_Panels' : isEngineers ? 'Ambica_Engineers' : 'Ambica_Consolidated';
    const filename = `${prefix}_ERP_MASTER_${new Date().toISOString().split('T')[0]}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(Buffer.from(buffer));
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to export master workbook.' });
  }
});

// ==========================================
// 2. DOWNLOAD ALL DATA (FULL JSON DATABASE DUMP)
// ==========================================
adminRouter.get('/export/all-json', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await SheetsService.init();
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
    const isPanels = company === 'AMBICA_PANELS';
    const isEngineers = company === 'AMBICA_ENGINEERS';

    const [customers, products, enquiries, orders, quotations, pis, docLogs, stats] = await Promise.all([
      SheetsService.getCustomers(undefined, company),
      SheetsService.getProducts(undefined, false, company),
      SheetsService.getEnquiries(undefined, undefined, company),
      SheetsService.getOrders(undefined, company),
      SheetsService.getQuotations(undefined, company),
      SheetsService.getPIs(undefined, company),
      SheetsService.getDocLog(undefined, undefined, company),
      SheetsService.getDashboardStats(company),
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
// 3. EXPORT INDIVIDUAL CSV TABLES
// ==========================================
adminRouter.get('/export/csv/:entity', async (req: AuthenticatedRequest, res: Response) => {
  try {
    await SheetsService.init();
    const entity = (req.params.entity || '').toLowerCase().trim();
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
    const isPanels = company === 'AMBICA_PANELS';
    const isEngineers = company === 'AMBICA_ENGINEERS';

    let csvData = '';
    let recordCount = 0;
    let exportType = '';

    const escapeCsv = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    if (entity === 'customers') {
      exportType = isPanels ? 'PANELS_CUSTOMERS_CSV' : isEngineers ? 'ENGINEERS_CUSTOMERS_CSV' : 'CUSTOMERS_CSV';
      const data = await SheetsService.getCustomers(undefined, company);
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
      const data = await SheetsService.getProducts(undefined, false, company);
      recordCount = data.length;
      csvData = 'Product ID,Description,Price,Active,Entity\n';
      csvData += data
        .map((p) => [p.id, p.description, p.defaultPrice || 0, p.active ? 'Yes' : 'No', p.company || ''].map(escapeCsv).join(','))
        .join('\n');
    } else if (entity === 'enquiries') {
      exportType = isPanels ? 'PANELS_ENQUIRIES_CSV' : isEngineers ? 'ENGINEERS_ENQUIRIES_CSV' : 'ENQUIRIES_CSV';
      const data = await SheetsService.getEnquiries(undefined, undefined, company);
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
      const data = await SheetsService.getOrders(undefined, company);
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
      const data = await SheetsService.getQuotations(undefined, company);
      recordCount = data.length;
      csvData = 'Quotation ID,Date,Customer,City,Status,Items,Entity\n';
      csvData += data
        .map((q) => [q.id, q.date, q.customer, q.city || '', q.status, q.allSummary || '', q.company || ''].map(escapeCsv).join(','))
        .join('\n');
    } else if (entity === 'pi') {
      exportType = isPanels ? 'PANELS_PI_CSV' : isEngineers ? 'ENGINEERS_PI_CSV' : 'PI_CSV';
      const data = await SheetsService.getPIs(undefined, company);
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
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
    const logs = await AuditService.getExportLogs(company);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch export audit logs.' });
  }
});

adminRouter.get('/audit/logins', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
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
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
    const logs = await AuditService.getEditLogs(search, entityType, company);
    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch edit audit logs.' });
  }
});

adminRouter.get('/audit/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const company = req.query.company as CompanyEntity | 'ALL' | undefined;
    const stats = await AuditService.getAuditStats(company);
    res.json({ stats });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Failed to fetch audit stats.' });
  }
});
