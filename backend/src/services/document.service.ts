import fs from 'fs';
import path from 'path';
import os from 'os';
import { config, resolveCompanyEntity, getCompanyProfile } from '../config';
import { Quotation, ProformaInvoice, DocumentItem, CompanyEntity } from '../types';
import { DatabaseService } from './database.service';
import { SequenceService } from './sequence.service';
import { renderHtmlToPdf } from './pdf.service';
import { R2Service } from './r2.service';

const outputBaseDir = (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
  ? path.join(os.tmpdir(), 'ambica-output')
  : path.resolve(__dirname, '../../output');

export const DEFAULT_COMMERCIAL_TERMS = {
  payment: '100% Advance along with Purchase Order',
  delivery: 'Ready Stock - Subject to prior sale',
  gst: '18% Extra',
  freight: 'To Pay Basis',
  insurance: 'Extra (On your scope)',
} as const;

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class DocumentService {
  private static getLogoBase64(): string {
    if (fs.existsSync(config.logoPath)) {
      const bitmap = fs.readFileSync(config.logoPath);
      return `data:image/png;base64,${bitmap.toString('base64')}`;
    }
    return '';
  }

  private static async uploadDocumentToR2AndCleanup(opts: {
    company: CompanyEntity;
    folder: 'quotations' | 'pi';
    safeDocName: string;
    pdfFileName: string;
    htmlFileName: string;
    docDir: string;
    pdfPath: string;
    htmlContent: string;
    fallbackUrl: string;
  }): Promise<{ pdfUrl: string; storageKey: string }> {
    let pdfUrl = opts.fallbackUrl;
    let storageKey = '';

    if (R2Service.isConfigured()) {
      if (fs.existsSync(opts.pdfPath)) {
        const r2PdfKey = `${opts.company.toLowerCase()}/${opts.folder}/${opts.safeDocName}/${opts.pdfFileName}`;
        const r2PdfUrl = await R2Service.uploadFile(opts.pdfPath, r2PdfKey, 'application/pdf');
        if (r2PdfUrl) {
          pdfUrl = r2PdfUrl;
          storageKey = r2PdfKey;
        }
      } else {
        const r2HtmlKey = `${opts.company.toLowerCase()}/${opts.folder}/${opts.safeDocName}/${opts.htmlFileName}`;
        const r2HtmlUrl = await R2Service.uploadBuffer(
          Buffer.from(opts.htmlContent, 'utf-8'),
          r2HtmlKey,
          'text/html; charset=utf-8'
        );
        if (r2HtmlUrl) {
          pdfUrl = r2HtmlUrl;
          storageKey = r2HtmlKey;
        }
      }

      if (storageKey) {
        try {
          fs.rmSync(opts.docDir, { recursive: true, force: true });
        } catch {}
      }
    }

    return { pdfUrl, storageKey };
  }

  public static getLogoBase64ForRender(): string {
    return this.getLogoBase64();
  }

  public static numberToIndianWords(num: number): string {
    const a = [
      '', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE',
      'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN',
      'SEVENTEEN', 'EIGHTEEN', 'NINETEEN',
    ];
    const b = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

    const inWords = (n: number): string => {
      if (n === 0) return '';
      if (n < 20) return a[n];
      if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
      if (n < 1000) return a[Math.floor(n / 100)] + ' HUNDRED' + (n % 100 !== 0 ? ' ' + inWords(n % 100) : '');
      if (n < 100000) return inWords(Math.floor(n / 1000)) + ' THOUSAND' + (n % 1000 !== 0 ? ' ' + inWords(n % 1000) : '');
      if (n < 10000000) return inWords(Math.floor(n / 100000)) + ' LAKH' + (n % 100000 !== 0 ? ' ' + inWords(n % 100000) : '');
      return inWords(Math.floor(n / 10000000)) + ' CRORE' + (n % 10000000 !== 0 ? ' ' + inWords(n % 10000000) : '');
    };

    const rounded = Math.round(num);
    if (rounded === 0) return 'INR ZERO ONLY';
    return `INR- ${inWords(rounded).trim().replace(/\s+/g, ' ')} ONLY`;
  }

  public static getSuggestedHsn(desc: string): string {
    const d = (desc || '').toLowerCase();

    // 1. Stainless Steel Press Plates / Moulds
    if (
      d.includes('press plate') ||
      d.includes('ss plate') ||
      d.includes('s.s plate') ||
      d.includes('s.s press plate') ||
      d.includes('stainless steel press plate') ||
      d.includes('mould') ||
      d.includes('texture plate')
    ) {
      return '73269099'; // Articles of stainless steel / press plates
    }

    // 2. Cushion Press Pads / Press Pads
    if (d.includes('cushion') || d.includes('press pad') || d.includes('cushion pad')) {
      return '84799090'; // Parts of press machinery / industrial pads
    }

    // 3. Hydraulic Pumps & Pump Components (SCY, YCY, A4VSO, PV2R, Vane, Cartridge, Gear pump, Vickers, Danfoss, etc.)
    if (
      d.includes('pump') ||
      d.includes('scy') ||
      d.includes('ycy') ||
      d.includes('mcy') ||
      d.includes('pv2r') ||
      d.includes('a4vso') ||
      d.includes('a10vso') ||
      d.includes('a2fo') ||
      d.includes('a7v') ||
      d.includes('a4vg') ||
      d.includes('danfoss') ||
      d.includes('vane') ||
      d.includes('cartridge kit') ||
      d.includes('gpa1') ||
      d.includes('gpa2') ||
      d.includes('cbn') ||
      d.includes('hy125') ||
      d.includes('hy80') ||
      d.includes('hy63') ||
      d.includes('hc80') ||
      d.includes('plunger') ||
      d.includes('cylinder block for') ||
      d.includes('pistons for') ||
      d.includes('retainer plate for') ||
      d.includes('valve plate for') ||
      d.includes('denison') ||
      d.includes('veljan') ||
      d.includes('eckerle') ||
      d.includes('etny')
    ) {
      return '84139190'; // Pumps & components
    }

    // 4. Valves (Solenoid, Check, Directional, Poppet, Relief, Prefill, Cartridge valves)
    if (
      d.includes('valve') ||
      d.includes('poppet') ||
      d.includes('cock') ||
      d.includes('solenoid') ||
      d.includes('4we') ||
      d.includes('23qdf') ||
      d.includes('dg4v') ||
      d.includes('z2fs') ||
      d.includes('m3sed') ||
      d.includes('prefill') ||
      d.includes('relief') ||
      d.includes('cvi') ||
      d.includes('cvu') ||
      d.includes('lsv6') ||
      d.includes('logic cartridge') ||
      d.includes('throttle') ||
      d.includes('unloader') ||
      d.includes('check') ||
      d.includes('11rce')
    ) {
      return '84818090'; // Valves & taps for hydraulics/pipes
    }

    // 5. Gearboxes, Motors, Drives, Speed Reducers
    if (
      d.includes('gear box') ||
      d.includes('gearbox') ||
      d.includes('motor') ||
      d.includes('zlyj') ||
      d.includes('racker roller') ||
      d.includes('pinion') ||
      d.includes('reducer')
    ) {
      return '84834000'; // Gears, gearboxes, and speed changers
    }

    // 6. Manometers, Pressure Gauges, Pressure Switches, Sensors
    if (
      d.includes('manometer') ||
      d.includes('gauge') ||
      d.includes('sensor') ||
      d.includes('transducer') ||
      d.includes('transmitter') ||
      d.includes('pressure switch') ||
      d.includes('jcs') ||
      d.includes('acs')
    ) {
      return '90262000'; // Instruments for measuring/checking pressure
    }

    // 7. Hydraulic Cylinders & Actuators
    if (d.includes('cylinder') || d.includes('actuator') || d.includes('hydro') || d.includes('ram')) {
      return '84122100'; // Hydraulic cylinders and linear actuators
    }

    // 8. Filters & Purifying Elements
    if (
      d.includes('filter') ||
      d.includes('element') ||
      d.includes('strainer') ||
      d.includes('hydac') ||
      d.includes('internormen')
    ) {
      return '84212900'; // Filtering machinery and liquid filters
    }

    // 9. Asbestos & Insulation Mill Boards
    if (d.includes('asbestos') || d.includes('mill board') || d.includes('insulation')) {
      return '68129990'; // Fabricated asbestos fibres / insulation boards
    }

    // 10. Rubber Parts, Vacuum Cups, Seals, O-Rings
    if (
      d.includes('seal') ||
      d.includes('o-ring') ||
      d.includes('oring') ||
      d.includes('gasket') ||
      d.includes('vaccum cup') ||
      d.includes('vacuum cup')
    ) {
      return '40169320'; // Gaskets, washers, rubber articles
    }

    // 11. Lubricants & Oils
    if (d.includes('oil') || d.includes('lubricant') || d.includes('grease')) {
      return '27101990'; // Petroleum oils / lubricating oils
    }

    // 12. Complete Press Machines & Powerpacks
    if (d.includes('press machine') || d.includes('powerpack') || d.includes('powepack') || d.includes('plant') || d.includes('machine')) {
      return '84798999'; // Industrial machinery having individual functions
    }

    return '84799090'; // General machinery parts & accessories
  }

  public static resolveHsn(hsn?: string, desc?: string): string {
    const suggested = DocumentService.getSuggestedHsn(desc || '');
    const h = (hsn || '').trim();
    if (!h || h.length < 6 || h === '8479' || (h === '84799090' && suggested !== '84799090')) {
      return suggested;
    }
    return h;
  }

  public static async enrichItemsWithCalculations(
    items: DocumentItem[],
    company?: CompanyEntity,
    rawPackingForwarding = 0
  ): Promise<{
    items: DocumentItem[];
    totals: {
      subTotal: number;
      packingForwarding: number;
      gstAmount: number;
      roundOff: number;
      totalAmount: number;
      totalInWords: string;
    };
  }> {
    const products = await DatabaseService.getProducts(undefined, false, company);
    const cleanStr = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    const enriched: DocumentItem[] = (items || []).map((it) => {
      let unitPrice = it.unitPrice || 0;
      const hsn = DocumentService.resolveHsn(it.hsn, it.description);

      if (!unitPrice || unitPrice === 0) {
        const itemClean = cleanStr(it.description);
        if (itemClean) {
          // 1. Exact match
          let matched = products.find((p) => cleanStr(p.description) === itemClean);
          // 2. Substring match
          if (!matched) {
            matched = products.find((p) => {
              const pClean = cleanStr(p.description);
              return pClean.includes(itemClean) || itemClean.includes(pClean);
            });
          }
          if (matched) {
            unitPrice = matched.defaultPrice || matched.oldPrice || 0;
          }
        }
      }

      const qty = typeof it.qty === 'number' && it.qty > 0 ? it.qty : 1;
      const amount = unitPrice * qty;

      return {
        ...it,
        qty,
        unitPrice,
        amount,
        hsn,
      };
    });

    const subTotal = enriched.reduce((sum, it) => sum + (it.amount || 0), 0);
    const parsedPF = Number(rawPackingForwarding);
    const packingForwarding =
      Number.isFinite(parsedPF) && parsedPF > 0 ? Math.round(parsedPF * 100) / 100 : 0;
    const taxableTotal = subTotal + packingForwarding;
    const gstAmount = Math.round(taxableTotal * 0.18 * 100) / 100;
    const rawTotal = taxableTotal + gstAmount;
    const totalAmount = Math.round(rawTotal);
    const roundOff = Math.round((totalAmount - rawTotal) * 100) / 100;
    const totalInWords = this.numberToIndianWords(totalAmount);

    return {
      items: enriched,
      totals: {
        subTotal,
        packingForwarding,
        gstAmount,
        roundOff,
        totalAmount,
        totalInWords,
      },
    };
  }

  // ==========================================
  // QUOTATION GENERATOR (HTML & PDF ONLY)
  // ==========================================
  public static async generateQuotation(enquiryId: string): Promise<{
    docNo: string;
    pdfPath: string;
    pdfUrl: string;
  }> {
    await DatabaseService.init();
    const enquiry = await DatabaseService.getEnquiryById(enquiryId);
    if (!enquiry) throw new Error(`Enquiry ${enquiryId} not found.`);

    const company: CompanyEntity = enquiry.company || resolveCompanyEntity(enquiry.id);

    // Check if quotation already exists for this active enquiry (skip stale orphaned logs from deleted enquiries)
    const [quotations, docLogs] = await Promise.all([
      DatabaseService.getQuotations(undefined, company),
      DatabaseService.getDocLog(undefined, 'QUOTATION', company),
    ]);
    const existingQuotation = quotations.find(
      (q) => q.sourceEnquiryId.toLowerCase() === enquiryId.toLowerCase()
    );
    const existingLog = docLogs.find(
      (l) => l.type === 'QUOTATION' && l.sourceDocument.toLowerCase() === enquiryId.toLowerCase()
    );

    const canReuseExisting =
      Boolean(existingQuotation) &&
      (enquiry.status !== 'Open' ||
        String(existingQuotation?.customer || '').toLowerCase() === enquiry.customer.toLowerCase());

    let docNo = canReuseExisting
      ? existingQuotation?.id || existingLog?.documentNo || ''
      : '';
    if (!docNo) {
      let maxQuo = 0;
      quotations.forEach((q) => {
        if (company === 'AMBICA_PANELS') {
          const m = q.id.match(/APIPL\/26-27\/(\d+)$/i);
          if (m) maxQuo = Math.max(maxQuo, parseInt(m[1], 10));
        } else {
          const m = q.id.match(/AELPL\/26-27\/(\d+)$/i);
          if (m) maxQuo = Math.max(maxQuo, parseInt(m[1], 10));
        }
      });
      docLogs.forEach((l) => {
        if (company === 'AMBICA_PANELS') {
          const m = l.documentNo.match(/APIPL\/26-27\/(\d+)$/i);
          if (m) maxQuo = Math.max(maxQuo, parseInt(m[1], 10));
        } else {
          const m = l.documentNo.match(/AELPL\/26-27\/(\d+)$/i);
          if (m) maxQuo = Math.max(maxQuo, parseInt(m[1], 10));
        }
      });
      docNo = await SequenceService.getNextQuotationNumber(maxQuo, company);
    }

    const safeDocName = docNo.replace(/[\/\\:]/g, '_');
    const safeCustName = enquiry.customer.replace(/[\/\\:?*"<>|]/g, '-').trim();
    const docDir = path.join(outputBaseDir, company, 'Quotations', safeDocName);
    fs.mkdirSync(docDir, { recursive: true });

    const pdfFileName = `Quotation - ${safeDocName} - ${safeCustName}.pdf`;
    const htmlFileName = `Quotation - ${safeDocName} - ${safeCustName}.html`;

    const pdfPath = path.join(docDir, pdfFileName);
    const htmlPath = path.join(docDir, htmlFileName);
    const todayDateStr = new Date().toLocaleDateString('en-GB');
    const packingForwarding =
      typeof enquiry.packingForwarding === 'number' && enquiry.packingForwarding > 0
        ? enquiry.packingForwarding
        : 0;
    const paymentTerms = enquiry.paymentTerms || DEFAULT_COMMERCIAL_TERMS.payment;
    const deliveryTerms = enquiry.deliveryTerms || DEFAULT_COMMERCIAL_TERMS.delivery;
    const freightTerms = enquiry.freightTerms || '';
    const calc = await this.enrichItemsWithCalculations(enquiry.items, company, packingForwarding);

    // 1. Generate High-Fidelity HTML & PDF
    const logoDataUrl = this.getLogoBase64();
    const customerRecord = await DatabaseService.getCustomerById(enquiry.customer, company).catch(() => null);
    const htmlContent = this.generateQuotationHtml({
      docNo,
      date: todayDateStr,
      customer: enquiry.customer,
      customerGstin: customerRecord?.gstin || '',
      city: enquiry.city || '',
      state: enquiry.state || '',
      contactPerson: enquiry.contactPerson || '',
      phone: enquiry.phone || '',
      email: enquiry.email || '',
      items: calc.items,
      totals: calc.totals,
      paymentTerms,
      deliveryTerms,
      freightTerms,
      logoDataUrl,
      company,
    });

    fs.writeFileSync(htmlPath, htmlContent, 'utf-8');
    try {
      await renderHtmlToPdf(htmlPath, pdfPath);
    } catch (pdfErr: any) {
      console.warn('[DocumentService] PDF generation notice (serverless fallback to HTML):', pdfErr.message);
    }

    // 2. Upload to Cloudflare R2 (PDF if rendered, else HTML) and purge temp files immediately
    const dynamicViewUrl = `/api/documents/view?type=quotation&id=${encodeURIComponent(docNo)}`;
    const uploaded = await this.uploadDocumentToR2AndCleanup({
      company,
      folder: 'quotations',
      safeDocName,
      pdfFileName,
      htmlFileName,
      docDir,
      pdfPath,
      htmlContent,
      fallbackUrl: dynamicViewUrl,
    });
    const pdfUrl = uploaded.pdfUrl;
    const fileId = uploaded.storageKey;

    // 3. Persist Quotation & Document Log in company Firestore DB
    const qtnRecord: Quotation = {
      id: docNo,
      date: todayDateStr,
      customer: enquiry.customer,
      sourceEnquiryId: enquiryId,
      assignedPerson: enquiry.assignedPerson,
      city: enquiry.city,
      state: enquiry.state,
      contactPerson: enquiry.contactPerson,
      phone: enquiry.phone,
      email: enquiry.email,
      status: 'GENERATED',
      remarks: enquiry.remarks,
      packingForwarding: calc.totals.packingForwarding,
      paymentTerms,
      deliveryTerms,
      freightTerms: freightTerms || undefined,
      items: calc.items,
      storageKey: fileId,
      pdfUrl,
      company,
    };

    await DatabaseService.saveQuotationRecord(qtnRecord);
    await DatabaseService.updateEnquiryStatus(enquiryId, 'Quotation Generated', company).catch(() => {});
    await DatabaseService.appendDocLog({
      timestamp: new Date().toISOString(),
      type: 'QUOTATION',
      documentNo: docNo,
      sourceDocument: enquiryId,
      customer: enquiry.customer,
      storageKey: fileId,
      pdfUrl,
      company,
    });

    return {
      docNo,
      pdfPath,
      pdfUrl,
    };
  }

  // ==========================================
  // PROFORMA INVOICE (PI) GENERATOR (HTML & PDF ONLY)
  // ==========================================
  public static async generatePI(orderId: string): Promise<{
    docNo: string;
    pdfPath: string;
    pdfUrl: string;
  }> {
    await DatabaseService.init();
    const orders = await DatabaseService.getOrders();
    const order = orders.find((o) => o.id.toLowerCase() === orderId.toLowerCase());
    if (!order) throw new Error(`Order ${orderId} not found.`);

    const company: CompanyEntity = order.company || resolveCompanyEntity(order.id);

    // Check if PI already exists for this order in company docLogs
    const docLogs = await DatabaseService.getDocLog(undefined, 'PI', company);
    const existingLog = docLogs.find(
      (l) => l.type === 'PI' && l.sourceDocument.toLowerCase() === orderId.toLowerCase()
    );

    let docNo = existingLog ? existingLog.documentNo : '';
    if (!docNo) {
      const pis = await DatabaseService.getPIs(undefined, company);
      let maxPI = 0;
      pis.forEach((p) => {
        if (company === 'AMBICA_PANELS') {
          const m = p.id.match(/APIPL\/26-27\/(\d+)$/i);
          if (m) maxPI = Math.max(maxPI, parseInt(m[1], 10));
        } else {
          const m = p.id.match(/AELPL\/26-27\/(\d+)$/i);
          if (m) maxPI = Math.max(maxPI, parseInt(m[1], 10));
        }
      });
      docLogs.forEach((l) => {
        if (company === 'AMBICA_PANELS') {
          const m = l.documentNo.match(/APIPL\/26-27\/(\d+)$/i);
          if (m) maxPI = Math.max(maxPI, parseInt(m[1], 10));
        } else {
          const m = l.documentNo.match(/AELPL\/26-27\/(\d+)$/i);
          if (m) maxPI = Math.max(maxPI, parseInt(m[1], 10));
        }
      });
      docNo = await SequenceService.getNextPINumber(maxPI, company);
    }

    const safeDocName = docNo.replace(/[\/\\:]/g, '_');
    const safeCustName = order.customer.replace(/[\/\\:?*"<>|]/g, '-').trim();
    const docDir = path.join(outputBaseDir, company, 'PI', safeDocName);
    fs.mkdirSync(docDir, { recursive: true });

    const pdfFileName = `PI - ${safeDocName} - ${safeCustName}.pdf`;
    const htmlFileName = `PI - ${safeDocName} - ${safeCustName}.html`;

    const pdfPath = path.join(docDir, pdfFileName);
    const htmlPath = path.join(docDir, htmlFileName);
    const todayDateStr = new Date().toLocaleDateString('en-GB');
    let sourceEnquiry: any = null;
    if (order.sourceEnquiryId && order.packingForwarding === undefined) {
      sourceEnquiry = await DatabaseService.getEnquiryById(order.sourceEnquiryId, company).catch(() => null);
    }
    const rawPF =
      typeof order.packingForwarding === 'number'
        ? order.packingForwarding
        : typeof sourceEnquiry?.packingForwarding === 'number'
        ? sourceEnquiry.packingForwarding
        : 0;
    const paymentTerms = order.paymentTerms || sourceEnquiry?.paymentTerms || DEFAULT_COMMERCIAL_TERMS.payment;
    const deliveryTerms = order.deliveryTerms || sourceEnquiry?.deliveryTerms || DEFAULT_COMMERCIAL_TERMS.delivery;
    const freightTerms = order.freightTerms || sourceEnquiry?.freightTerms || '';
    const calc = await this.enrichItemsWithCalculations(order.items, company, rawPF);

    // 1. Generate High-Fidelity HTML & PDF
    const logoDataUrl = this.getLogoBase64();
    const customerRecord = await DatabaseService.getCustomerById(order.customer, company).catch(() => null);
    const htmlContent = this.generatePIHtml({
      docNo,
      date: todayDateStr,
      purchaseOrder: order.reference || 'Verbal',
      orderDate: order.date || todayDateStr,
      customer: order.customer,
      customerGstin: customerRecord?.gstin || '',
      city: order.city || '',
      state: order.state || '',
      contactPerson: order.contactPerson || '',
      phone: order.phone || '',
      email: order.email || '',
      items: calc.items,
      totals: calc.totals,
      paymentTerms,
      deliveryTerms,
      freightTerms,
      logoDataUrl,
      company,
    });

    fs.writeFileSync(htmlPath, htmlContent, 'utf-8');
    try {
      await renderHtmlToPdf(htmlPath, pdfPath);
    } catch (pdfErr: any) {
      console.warn('[DocumentService] PDF generation notice (serverless fallback to HTML):', pdfErr.message);
    }

    // 2. Upload to Cloudflare R2 (PDF if rendered, else HTML) and purge temp files immediately
    const dynamicViewUrl = `/api/documents/view?type=pi&id=${encodeURIComponent(docNo)}`;
    const uploaded = await this.uploadDocumentToR2AndCleanup({
      company,
      folder: 'pi',
      safeDocName,
      pdfFileName,
      htmlFileName,
      docDir,
      pdfPath,
      htmlContent,
      fallbackUrl: dynamicViewUrl,
    });
    const pdfUrl = uploaded.pdfUrl;
    const fileId = uploaded.storageKey;

    // 3. Persist PI & Document Log in company Firestore DB
    const piRecord: ProformaInvoice = {
      id: docNo,
      date: todayDateStr,
      customer: order.customer,
      sourceOrderId: orderId,
      assignedPerson: order.assignedPerson,
      city: order.city,
      state: order.state,
      contactPerson: order.contactPerson,
      phone: order.phone,
      email: order.email,
      status: 'GENERATED',
      purchaseOrder: order.reference || 'Verbal',
      orderDate: order.date || todayDateStr,
      remarks: order.remarks,
      packingForwarding: calc.totals.packingForwarding,
      paymentTerms,
      deliveryTerms,
      freightTerms: freightTerms || undefined,
      items: calc.items,
      storageKey: fileId,
      pdfUrl,
      company,
    };

    await DatabaseService.savePIRecord(piRecord);
    await DatabaseService.appendDocLog({
      timestamp: new Date().toISOString(),
      type: 'PI',
      documentNo: docNo,
      sourceDocument: orderId,
      customer: order.customer,
      storageKey: fileId,
      pdfUrl,
      company,
    });

    return {
      docNo,
      pdfPath,
      pdfUrl,
    };
  }

  // ==========================================
  // DYNAMIC HTML VIEWERS
  // ==========================================
  public static async getQuotationHtmlById(docNo: string): Promise<string | null> {
    await DatabaseService.init();
    const company: CompanyEntity = resolveCompanyEntity(docNo);
    const quotations = await DatabaseService.getQuotations(undefined, company);
    const qtn = quotations.find((q) => q.id.toLowerCase() === docNo.toLowerCase());
    if (!qtn) return null;

    const [calc, customerRecord] = await Promise.all([
      this.enrichItemsWithCalculations(qtn.items || [], company, qtn.packingForwarding || 0),
      DatabaseService.getCustomerById(qtn.customer, company).catch(() => null),
    ]);
    const logoDataUrl = this.getLogoBase64();
    return this.generateQuotationHtml({
      docNo: qtn.id,
      date: qtn.date,
      customer: qtn.customer,
      customerGstin: customerRecord?.gstin || '',
      city: qtn.city || '',
      state: qtn.state || '',
      contactPerson: qtn.contactPerson || '',
      phone: qtn.phone || '',
      email: qtn.email || '',
      items: calc.items,
      totals: calc.totals,
      paymentTerms: qtn.paymentTerms,
      deliveryTerms: qtn.deliveryTerms,
      freightTerms: qtn.freightTerms,
      logoDataUrl,
      company,
      version: qtn.version,
      revisionDate: qtn.lastModifiedAt,
    });
  }

  public static async getPIHtmlById(docNo: string): Promise<string | null> {
    await DatabaseService.init();
    const company: CompanyEntity = resolveCompanyEntity(docNo);
    const pis = await DatabaseService.getPIs(undefined, company);
    const pi = pis.find((p) => p.id.toLowerCase() === docNo.toLowerCase());
    if (!pi) return null;

    const [calc, customerRecord] = await Promise.all([
      this.enrichItemsWithCalculations(pi.items || [], company, pi.packingForwarding || 0),
      DatabaseService.getCustomerById(pi.customer, company).catch(() => null),
    ]);
    const logoDataUrl = this.getLogoBase64();
    return this.generatePIHtml({
      docNo: pi.id,
      date: pi.date,
      purchaseOrder: pi.purchaseOrder || 'Verbal',
      orderDate: pi.orderDate || pi.date,
      customer: pi.customer,
      customerGstin: customerRecord?.gstin || '',
      city: pi.city || '',
      state: pi.state || '',
      contactPerson: pi.contactPerson || '',
      phone: pi.phone || '',
      email: pi.email || '',
      items: calc.items,
      totals: calc.totals,
      paymentTerms: pi.paymentTerms,
      deliveryTerms: pi.deliveryTerms,
      freightTerms: pi.freightTerms,
      logoDataUrl,
      company,
      version: pi.version,
      revisionDate: pi.lastModifiedAt,
    });
  }

  public static async refreshDocumentArtifact(type: 'QUOTATION' | 'PI', docNo: string): Promise<string | null> {
    if (!R2Service.isConfigured()) return null;
    try {
      const company = resolveCompanyEntity(docNo);
      const html = type === 'QUOTATION' ? await this.getQuotationHtmlById(docNo) : await this.getPIHtmlById(docNo);
      if (!html) return null;

      const records =
        type === 'QUOTATION'
          ? await DatabaseService.getQuotations(undefined, company)
          : await DatabaseService.getPIs(undefined, company);
      const record = records.find((r) => r.id.toLowerCase() === docNo.toLowerCase());
      if (!record) return null;

      const safeDocName = docNo.replace(/[\/\\:]/g, '_');
      const safeCustName = record.customer.replace(/[\/\\:?*"<>|]/g, '-').trim();
      const folder = type === 'QUOTATION' ? 'quotations' : 'pi';
      const prefix = type === 'QUOTATION' ? 'Quotation' : 'PI';
      const r2HtmlKey = `${company.toLowerCase()}/${folder}/${safeDocName}/${prefix} - ${safeDocName} - ${safeCustName}.html`;
      return await R2Service.uploadBuffer(Buffer.from(html, 'utf-8'), r2HtmlKey, 'text/html; charset=utf-8');
    } catch {
      return null;
    }
  }

  // ==========================================
  // HTML TEMPLATE RENDERERS
  // ==========================================
  private static generateQuotationHtml(data: {
    docNo: string;
    date: string;
    customer: string;
    customerGstin?: string;
    city: string;
    state: string;
    contactPerson: string;
    phone: string;
    email: string;
    items: DocumentItem[];
    totals?: {
      subTotal: number;
      packingForwarding: number;
      gstAmount: number;
      roundOff: number;
      totalAmount: number;
      totalInWords: string;
    };
    paymentTerms?: string;
    deliveryTerms?: string;
    freightTerms?: string;
    logoDataUrl: string;
    company?: CompanyEntity;
    version?: number;
    revisionDate?: string;
  }): string {
    const entity: CompanyEntity = data.company || resolveCompanyEntity(data.docNo);
    const profile = getCompanyProfile(entity);
    const isPanels = entity === 'AMBICA_PANELS';
    const primaryColor = isPanels ? '#4f46e5' : '#ea580c';
    const primaryBg = isPanels ? '#eef2ff' : '#fff5eb';
    const primaryBorder = isPanels ? '#c7d2fe' : '#fed7aa';

    const subTotal = data.totals ? data.totals.subTotal : data.items.reduce((s, it) => s + (it.amount || ((it.qty || 1) * (it.unitPrice || 0))), 0);
    const packingForwarding = data.totals ? data.totals.packingForwarding : 0;
    const gstAmount = data.totals ? data.totals.gstAmount : Math.round((subTotal + packingForwarding) * 0.18 * 100) / 100;
    const totalAmount = data.totals ? data.totals.totalAmount : Math.round(subTotal + packingForwarding + gstAmount);
    const roundOff = data.totals ? data.totals.roundOff : Math.round((totalAmount - (subTotal + packingForwarding + gstAmount)) * 100) / 100;
    const totalInWords = data.totals ? data.totals.totalInWords : this.numberToIndianWords(totalAmount);
    const paymentDisplay = escapeHtml(data.paymentTerms?.trim() || DEFAULT_COMMERCIAL_TERMS.payment);
    const deliveryDisplay = escapeHtml(data.deliveryTerms?.trim() || DEFAULT_COMMERCIAL_TERMS.delivery);
    const freightDisplay = escapeHtml(
      data.freightTerms?.trim() ||
        (packingForwarding > 0
          ? `Packing & Forwarding ₹ ${packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : DEFAULT_COMMERCIAL_TERMS.freight)
    );

    const rowsHtml = data.items
      .slice(0, 7)
      .map(
        (it, idx) => `
        <tr style="height: 28px; background-color: ${idx % 2 === 0 ? primaryBg : '#ffffff'};">
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; font-weight: 500;">${idx + 1}. ${it.description}</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: center; font-family: monospace; font-size: 10px; font-weight: 600;">${DocumentService.resolveHsn(it.hsn, it.description)}</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: center; font-weight: 600;">${it.qty} Pcs</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: right; font-weight: 600; font-family: monospace;">${it.unitPrice ? '₹ ' + it.unitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: right; font-weight: 700; color: #0f172a; font-family: monospace;">${it.amount ? '₹ ' + it.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
        </tr>
      `
      )
      .join('');

    let emptyRowsHtml = '';
    for (let i = data.items.length; i < 7; i++) {
      emptyRowsHtml += `
        <tr style="height: 28px; background-color: ${i % 2 === 0 ? primaryBg : '#ffffff'};">
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
        </tr>
      `;
    }

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Quotation - ${data.docNo}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 15mm 15mm 15mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; font-size: 11px; line-height: 1.4; margin: 0; padding: 0; background: #fff; }
    table { width: 100%; border-collapse: collapse; }
    .header-logo { width: 190px; height: auto; }
    .title { font-size: 16px; font-weight: 800; text-align: center; letter-spacing: 1px; text-decoration: underline; margin-bottom: 12px; }
    .section-title { font-weight: 700; color: ${primaryColor}; font-size: 11px; margin-bottom: 4px; }
    .label { color: #64748b; font-size: 10px; }
    .val { font-weight: 600; color: #0f172a; }
    @media print {
      .no-print { display: none !important; }
      body { padding: 0 !important; }
    }
  </style>
</head>
<body>
  <!-- Print / Save PDF Floating Action Bar -->
  <div class="no-print" style="position:fixed;top:16px;right:24px;display:flex;gap:10px;z-index:99999;box-shadow:0 4px 14px rgba(0,0,0,0.15);border-radius:8px;padding:8px 12px;background:rgba(255,255,255,0.96);border:1px solid ${primaryBorder};">
    <button onclick="window.print()" style="background:${primaryColor};color:#ffffff;border:none;padding:8px 16px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:6px;">
      🖨️ Print / Save as PDF
    </button>
  </div>
  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
    <div>
      ${data.logoDataUrl && !isPanels
        ? `<img src="${data.logoDataUrl}" class="header-logo" alt="Ambica Engineers">`
        : `<div style="display:flex;align-items:center;gap:10px;">
             <div style="width:40px;height:40px;border-radius:8px;background:${primaryColor};color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;letter-spacing:1px;">${profile.monogram}</div>
             <div>
               <div style="font-size: 20px; font-weight: 900; color: ${primaryColor}; letter-spacing: 0.5px;">${profile.brandTitle.toUpperCase()}</div>
               <div style="font-size: 9px; color: #64748b; font-weight: 600;">${profile.tagLine}</div>
             </div>
           </div>`
      }
    </div>
    <div style="text-align: right;">
      <table style="width: auto; margin-left: auto;">
        <tr><td class="label" style="text-align: right; padding-right: 12px;">Quotation</td><td class="val">${data.docNo}${data.version && data.version > 1 ? ` <span style="background: #e2e8f0; color: #334155; font-size: 9px; padding: 1px 5px; border-radius: 4px; font-weight: 700;">Rev v${data.version}</span>` : ''}</td></tr>
        <tr><td class="label" style="text-align: right; padding-right: 12px;">Quotation Date</td><td class="val">${data.date}</td></tr>
        ${data.revisionDate ? `<tr><td class="label" style="text-align: right; padding-right: 12px;">Revised On</td><td class="val" style="color: #64748b; font-size: 10px;">${new Date(data.revisionDate).toLocaleDateString('en-GB')}</td></tr>` : ''}
      </table>
    </div>
  </div>

  <div class="title">QUOTATION</div>

  <!-- Buyer and Seller Block -->
  <table style="margin-bottom: 16px;">
    <tr>
      <td style="width: 50%; vertical-align: top; padding-right: 15px;">
        <div class="section-title">Seller</div>
        <div style="font-weight: 700; font-size: 11px;">${profile.fullName}</div>
        <div>5th Floor, Sovereign Corporate Tower, Plot No.: A-143</div>
        <div>Sector - 136, Noida - 201304, Uttar Pradesh, India</div>
        ${profile.cin ? `<div style="margin-top: 2px;"><span class="label">CIN:</span> <span class="val">${profile.cin}</span></div>` : ''}
        <div style="margin-top: 4px;"><span class="label">GSTIN:</span> <span class="val">${profile.gstin}</span></div>
        <div><span class="label">Contact Person:</span> <span class="val">${profile.contactPerson}</span> &nbsp;|&nbsp; <span class="label">Mob:</span> <span class="val">${profile.phone}</span></div>
        <div><span class="label">Email:</span> <span class="val">${profile.email}</span></div>
      </td>
      <td style="width: 50%; vertical-align: top; padding-left: 15px;">
        <div class="section-title">Buyer</div>
        <div style="font-weight: 700; font-size: 12px; color: #0f172a;">${data.customer}</div>
        <div>${data.city ? data.city + ', ' : ''}${data.state || ''}</div>
        ${data.customerGstin ? `<div style="margin-top: 2px;"><span class="label">GSTIN:</span> <span class="val" style="font-family: monospace;">${data.customerGstin}</span></div>` : ''}
        <div style="margin-top: 4px;"><span class="label">Kind Attn:</span> <span class="val">${data.contactPerson || '-'}</span> &nbsp;|&nbsp; <span class="label">Mob:</span> <span class="val">${data.phone || '-'}</span></div>
        <div><span class="label">Email:</span> <span class="val">${data.email || '-'}</span></div>
      </td>
    </tr>
  </table>

  <!-- Item Table -->
  <table style="margin-bottom: 20px;">
    <thead>
      <tr style="background-color: ${primaryColor}; color: #ffffff; text-align: left; height: 30px;">
        <th style="padding: 6px 12px; width: 44%; font-size: 11px;">Item description</th>
        <th style="padding: 6px 12px; width: 14%; text-align: center; font-size: 11px;">HSN Code</th>
        <th style="padding: 6px 12px; width: 12%; text-align: center; font-size: 11px;">Quantity</th>
        <th style="padding: 6px 12px; width: 15%; text-align: right; font-size: 11px;">Price (₹)</th>
        <th style="padding: 6px 12px; width: 15%; text-align: right; font-size: 11px;">Amount (₹)</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      ${emptyRowsHtml}
    </tbody>
  </table>

  <!-- Terms and Totals -->
  <table style="margin-bottom: 20px;">
    <tr>
      <td style="width: 55%; vertical-align: top; padding-right: 20px;">
        <div style="font-weight: 700; color: ${primaryColor}; margin-bottom: 4px;">Terms and Conditions</div>
        <div style="font-size: 10px; color: #475569; margin-bottom: 8px;">
          1. Please quote invoice number when remitting funds.<br>
          2. Guarantee / Warranty: Any manufacturing defects.
        </div>
        <div style="font-weight: 700; color: ${primaryColor}; margin-bottom: 4px;">Additional Notes</div>
        <table style="font-size: 10px; width: 100%;">
          <tr><td style="width: 25%; color: #64748b;">Payment</td><td>${paymentDisplay}</td></tr>
          <tr><td style="color: #64748b;">Delivery</td><td>${deliveryDisplay}</td></tr>
          <tr><td style="color: #64748b;">GST</td><td>${DEFAULT_COMMERCIAL_TERMS.gst}</td></tr>
          <tr><td style="color: #64748b;">Freight</td><td>${freightDisplay}</td></tr>
          <tr><td style="color: #64748b;">Insurance</td><td>${DEFAULT_COMMERCIAL_TERMS.insurance}</td></tr>
        </table>
      </td>
      <td style="width: 45%; vertical-align: top; text-align: right;">
        <table style="font-size: 11px; width: 100%;">
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">Sub Total</td>
            <td style="text-align: right; width: 120px; font-weight: 600; color: #0f172a; font-family: monospace;">₹ ${subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">Packing & Forwarding</td>
            <td style="text-align: right; color: #0f172a; font-family: monospace;">${packingForwarding > 0 ? '₹ ' + packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Nil'}</td>
          </tr>
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">GST @ 18%</td>
            <td style="text-align: right; font-weight: 600; color: #0f172a; font-family: monospace;">₹ ${gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">Round off</td>
            <td style="text-align: right; color: #64748b; font-family: monospace;">${roundOff >= 0 ? '+' : ''}${roundOff.toFixed(2)}</td>
          </tr>
          <tr style="border-top: 2px solid ${primaryColor}; border-bottom: 2px solid ${primaryColor}; font-weight: 800; font-size: 12px; color: ${primaryColor};">
            <td style="text-align: right; padding: 6px 8px;">Total</td>
            <td style="text-align: right; font-family: monospace;">₹ ${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        </table>
        <div style="margin-top: 8px; font-size: 9px; font-weight: 700; color: ${primaryColor}; background: ${primaryBg}; padding: 6px 10px; border-radius: 4px; border: 1px solid ${primaryBorder}; text-align: right;">
          ${totalInWords}
        </div>
      </td>
    </tr>
  </table>

  <!-- Signature Block -->
  <div style="margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end;">
    <div style="font-size: 10px; color: #64748b;">
      For any enquiries, email us at <b style="color: #0f172a;">${profile.email}</b><br>
      Call us at <b style="color: #0f172a;">${profile.phone}</b>
    </div>
    <div style="text-align: center; width: 280px;">
      <div style="font-size: 10px; font-weight: 700; margin-bottom: 30px;">For, ${profile.fullName}</div>
      <div style="font-family: 'Brush Script MT', cursive, sans-serif; font-size: 20px; color: #1e293b;">${profile.contactPerson}</div>
      <div style="border-top: 1px solid #94a3b8; font-size: 10px; margin-top: 4px; padding-top: 2px;">Authorised Signatory</div>
    </div>
  </div>
</body>
</html>`;
  }

  private static generatePIHtml(data: {
    docNo: string;
    date: string;
    purchaseOrder: string;
    orderDate: string;
    customer: string;
    customerGstin?: string;
    city: string;
    state: string;
    contactPerson: string;
    phone: string;
    email: string;
    items: DocumentItem[];
    totals?: {
      subTotal: number;
      packingForwarding: number;
      gstAmount: number;
      roundOff: number;
      totalAmount: number;
      totalInWords: string;
    };
    paymentTerms?: string;
    deliveryTerms?: string;
    freightTerms?: string;
    logoDataUrl: string;
    company?: CompanyEntity;
    version?: number;
    revisionDate?: string;
  }): string {
    const entity: CompanyEntity = data.company || resolveCompanyEntity(data.docNo);
    const profile = getCompanyProfile(entity);
    const isPanels = entity === 'AMBICA_PANELS';
    const primaryColor = isPanels ? '#4f46e5' : '#ea580c';
    const primaryBg = isPanels ? '#eef2ff' : '#fff5eb';
    const primaryBorder = isPanels ? '#c7d2fe' : '#fed7aa';

    const subTotal = data.totals ? data.totals.subTotal : data.items.reduce((s, it) => s + (it.amount || ((it.qty || 1) * (it.unitPrice || 0))), 0);
    const packingForwarding = data.totals ? data.totals.packingForwarding : 0;
    const gstAmount = data.totals ? data.totals.gstAmount : Math.round((subTotal + packingForwarding) * 0.18 * 100) / 100;
    const totalAmount = data.totals ? data.totals.totalAmount : Math.round(subTotal + packingForwarding + gstAmount);
    const roundOff = data.totals ? data.totals.roundOff : Math.round((totalAmount - (subTotal + packingForwarding + gstAmount)) * 100) / 100;
    const totalInWords = data.totals ? data.totals.totalInWords : this.numberToIndianWords(totalAmount);
    const paymentDisplay = escapeHtml(data.paymentTerms?.trim() || DEFAULT_COMMERCIAL_TERMS.payment);
    const deliveryDisplay = escapeHtml(data.deliveryTerms?.trim() || DEFAULT_COMMERCIAL_TERMS.delivery);
    const freightDisplay = escapeHtml(
      data.freightTerms?.trim() ||
        (packingForwarding > 0
          ? `Packing & Forwarding ₹ ${packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
          : DEFAULT_COMMERCIAL_TERMS.freight)
    );

    const rowsHtml = data.items
      .slice(0, 5)
      .map(
        (it, idx) => `
        <tr style="height: 32px; background-color: ${idx % 2 === 0 ? primaryBg : '#ffffff'};">
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; font-weight: 500;">${idx + 1}. ${it.description}</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: center; font-family: monospace; font-size: 10px; font-weight: 600;">${DocumentService.resolveHsn(it.hsn, it.description)}</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: center; font-weight: 600;">${it.qty} Pcs</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: right; font-weight: 600; font-family: monospace;">${it.unitPrice ? '₹ ' + it.unitPrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder}; text-align: right; font-weight: 700; color: #0f172a; font-family: monospace;">${it.amount ? '₹ ' + it.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-'}</td>
        </tr>
      `
      )
      .join('');

    let emptyRowsHtml = '';
    for (let i = data.items.length; i < 5; i++) {
      emptyRowsHtml += `
        <tr style="height: 32px; background-color: ${i % 2 === 0 ? primaryBg : '#ffffff'};">
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
          <td style="padding: 6px 12px; border: 1px solid ${primaryBorder};">&nbsp;</td>
        </tr>
      `;
    }

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Proforma Invoice - ${data.docNo}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm 15mm 15mm 15mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; font-size: 11px; line-height: 1.4; margin: 0; padding: 0; background: #fff; }
    table { width: 100%; border-collapse: collapse; }
    .header-logo { width: 190px; height: auto; }
    .title { font-size: 16px; font-weight: 800; text-align: center; letter-spacing: 1px; text-decoration: underline; margin-bottom: 12px; }
    .section-title { font-weight: 700; color: ${primaryColor}; font-size: 11px; margin-bottom: 4px; }
    .label { color: #64748b; font-size: 10px; }
    .val { font-weight: 600; color: #0f172a; }
    @media print {
      .no-print { display: none !important; }
      body { padding: 0 !important; }
    }
  </style>
</head>
<body>
  <!-- Print / Save PDF Floating Action Bar -->
  <div class="no-print" style="position:fixed;top:16px;right:24px;display:flex;gap:10px;z-index:99999;box-shadow:0 4px 14px rgba(0,0,0,0.15);border-radius:8px;padding:8px 12px;background:rgba(255,255,255,0.96);border:1px solid ${primaryBorder};">
    <button onclick="window.print()" style="background:${primaryColor};color:#ffffff;border:none;padding:8px 16px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;display:flex;align-items:center;gap:6px;">
      🖨️ Print / Save as PDF
    </button>
  </div>
  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px;">
    <div>
      ${data.logoDataUrl && !isPanels
        ? `<img src="${data.logoDataUrl}" class="header-logo" alt="Ambica Engineers">`
        : `<div style="display:flex;align-items:center;gap:10px;">
             <div style="width:40px;height:40px;border-radius:8px;background:${primaryColor};color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;letter-spacing:1px;">${profile.monogram}</div>
             <div>
               <div style="font-size: 20px; font-weight: 900; color: ${primaryColor}; letter-spacing: 0.5px;">${profile.brandTitle.toUpperCase()}</div>
               <div style="font-size: 9px; color: #64748b; font-weight: 600;">${profile.tagLine}</div>
             </div>
           </div>`
      }
    </div>
    <div style="text-align: right;">
      <table style="width: auto; margin-left: auto;">
        <tr><td class="label" style="text-align: right; padding-right: 12px;">Proforma Invoice</td><td class="val">${data.docNo}${data.version && data.version > 1 ? ` <span style="background: #e2e8f0; color: #334155; font-size: 9px; padding: 1px 5px; border-radius: 4px; font-weight: 700;">Rev v${data.version}</span>` : ''}</td></tr>
        <tr><td class="label" style="text-align: right; padding-right: 12px;">Proforma Date</td><td class="val">${data.date}</td></tr>
        ${data.revisionDate ? `<tr><td class="label" style="text-align: right; padding-right: 12px;">Revised On</td><td class="val" style="color: #64748b; font-size: 10px;">${new Date(data.revisionDate).toLocaleDateString('en-GB')}</td></tr>` : ''}
        <tr><td class="label" style="text-align: right; padding-right: 12px;">Purchase Order</td><td class="val">${data.purchaseOrder}</td></tr>
        <tr><td class="label" style="text-align: right; padding-right: 12px;">Order Date</td><td class="val">${data.orderDate}</td></tr>
      </table>
    </div>
  </div>

  <div class="title">PROFORMA INVOICE</div>

  <!-- Buyer and Seller Block -->
  <table style="margin-bottom: 16px;">
    <tr>
      <td style="width: 50%; vertical-align: top; padding-right: 15px;">
        <div class="section-title">Seller</div>
        <div style="font-weight: 700; font-size: 11px;">${profile.fullName}</div>
        <div>5th Floor, Sovereign Corporate Tower, Plot No.: A-143</div>
        <div>Sector - 136, Noida - 201304, Uttar Pradesh, India</div>
        ${profile.cin ? `<div style="margin-top: 2px;"><span class="label">CIN:</span> <span class="val">${profile.cin}</span></div>` : ''}
        <div style="margin-top: 4px;"><span class="label">GSTIN:</span> <span class="val">${profile.gstin}</span></div>
        <div><span class="label">Contact Person:</span> <span class="val">${profile.contactPerson}</span> &nbsp;|&nbsp; <span class="label">Mob:</span> <span class="val">${profile.phone}</span></div>
        <div><span class="label">Email:</span> <span class="val">${profile.email}</span></div>
      </td>
      <td style="width: 50%; vertical-align: top; padding-left: 15px;">
        <div class="section-title">Buyer</div>
        <div style="font-weight: 700; font-size: 12px; color: #0f172a;">${data.customer}</div>
        <div>${data.city ? data.city + ', ' : ''}${data.state || ''}</div>
        ${data.customerGstin ? `<div style="margin-top: 2px;"><span class="label">GSTIN:</span> <span class="val" style="font-family: monospace;">${data.customerGstin}</span></div>` : ''}
        <div style="margin-top: 4px;"><span class="label">Kind Attn:</span> <span class="val">${data.contactPerson || '-'}</span> &nbsp;|&nbsp; <span class="label">Mob:</span> <span class="val">${data.phone || '-'}</span></div>
        <div><span class="label">Email:</span> <span class="val">${data.email || '-'}</span></div>
      </td>
    </tr>
  </table>

  <!-- Item Table -->
  <table style="margin-bottom: 20px;">
    <thead>
      <tr style="background-color: ${primaryColor}; color: #ffffff; text-align: left; height: 30px;">
        <th style="padding: 6px 12px; width: 46%; font-size: 11px;">ITEM DESCRIPTION</th>
        <th style="padding: 6px 12px; width: 14%; text-align: center; font-size: 11px;">HSN CODE</th>
        <th style="padding: 6px 12px; width: 12%; text-align: center; font-size: 11px;">QTY</th>
        <th style="padding: 6px 12px; width: 14%; text-align: right; font-size: 11px;">PRICE</th>
        <th style="padding: 6px 12px; width: 14%; text-align: right; font-size: 11px;">AMOUNT</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      ${emptyRowsHtml}
    </tbody>
  </table>

  <!-- Terms and Totals -->
  <table style="margin-bottom: 20px;">
    <tr>
      <td style="width: 55%; vertical-align: top; padding-right: 20px;">
        <div style="font-weight: 700; color: ${primaryColor}; margin-bottom: 4px;">Terms and Conditions</div>
        <div style="font-size: 10px; color: #475569; margin-bottom: 12px;">
          1. Payment: ${paymentDisplay}<br>
          2. Delivery: ${deliveryDisplay}<br>
          3. GST: ${DEFAULT_COMMERCIAL_TERMS.gst}<br>
          4. Freight: ${freightDisplay}<br>
          5. Insurance: ${DEFAULT_COMMERCIAL_TERMS.insurance}<br>
          6. Guarantee / Warranty: Any manufacturing defects.
        </div>
        <div style="font-weight: 700; color: ${primaryColor}; margin-bottom: 4px;">Bank Details</div>
        <table style="font-size: 10px; width: 100%;">
          <tr><td style="width: 28%; color: #64748b;">Bank</td><td style="font-weight: 600;">${profile.bankDetails.bank}</td></tr>
          <tr><td style="color: #64748b;">Account No</td><td style="font-weight: 600;">${profile.bankDetails.accountNo}</td></tr>
          <tr><td style="color: #64748b;">IFSC Code</td><td style="font-weight: 600;">${profile.bankDetails.ifsc}</td></tr>
          <tr><td style="color: #64748b;">Branch</td><td style="font-weight: 600;">${profile.bankDetails.branch}</td></tr>
        </table>
      </td>
      <td style="width: 45%; vertical-align: top; text-align: right;">
        <table style="font-size: 11px; width: 100%;">
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">Sub Total</td>
            <td style="text-align: right; width: 120px; font-weight: 600; color: #0f172a; font-family: monospace;">₹ ${subTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">Packing & Forwarding</td>
            <td style="text-align: right; color: #0f172a; font-family: monospace;">${packingForwarding > 0 ? '₹ ' + packingForwarding.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : 'Nil'}</td>
          </tr>
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">GST @ 18%</td>
            <td style="text-align: right; font-weight: 600; color: #0f172a; font-family: monospace;">₹ ${gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          <tr>
            <td style="text-align: right; padding: 4px 8px; color: #64748b;">Round Off</td>
            <td style="text-align: right; color: #64748b; font-family: monospace;">${roundOff >= 0 ? '+' : ''}${roundOff.toFixed(2)}</td>
          </tr>
          <tr style="border-top: 2px solid ${primaryColor}; border-bottom: 2px solid ${primaryColor}; font-weight: 800; font-size: 12px; color: ${primaryColor};">
            <td style="text-align: right; padding: 6px 8px;">Total</td>
            <td style="text-align: right; font-family: monospace;">₹ ${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
        </table>
        <div style="margin-top: 8px; font-size: 9px; font-weight: 700; color: ${primaryColor}; background: ${primaryBg}; padding: 6px 10px; border-radius: 4px; border: 1px solid ${primaryBorder}; text-align: right;">
          ${totalInWords}
        </div>
      </td>
    </tr>
  </table>

  <!-- Signature Block -->
  <div style="margin-top: 30px; display: flex; justify-content: space-between; align-items: flex-end;">
    <div style="font-size: 10px; color: #64748b;">
      For any enquiries, email us at <b style="color: #0f172a;">${profile.email}</b><br>
      Call us at <b style="color: #0f172a;">${profile.phone}</b>
    </div>
    <div style="text-align: center; width: 280px;">
      <div style="font-size: 10px; font-weight: 700; margin-bottom: 25px;">For, ${profile.fullName}</div>
      <div style="font-family: 'Brush Script MT', cursive, sans-serif; font-size: 20px; color: #1e293b;">${profile.contactPerson}</div>
      <div style="border-top: 1px solid #94a3b8; font-size: 10px; margin-top: 4px; padding-top: 2px;">Authorised Signatory</div>
    </div>
  </div>
</body>
</html>`;
  }
}
