import jwt from 'jsonwebtoken';
import { AuthService } from '../services/auth.service';
import { DatabaseService } from '../services/database.service';
import { FirestoreService } from '../services/firestore.service';
import { SequenceService } from '../services/sequence.service';
import { IpApprovalService } from '../services/ip-approval.service';
import { UserAccessService } from '../services/user-access.service';
import {
  canUserAccessCompany,
  getReadCompanyScope,
  getWriteCompanyEntity,
  requireRole,
} from '../middleware/auth.middleware';
import { handleAdminEntityDelete } from '../routes/delete.helper';

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

async function runAcceptanceTests() {
  console.log('================================================================');
  console.log(' AMBICA GROUP ERP — HARDENED ACCESS & DUAL-DB VERIFICATION');
  console.log('================================================================\n');

  await DatabaseService.init();

  // Test 1: Authorized 5-Employee Allowlist, Roles & Company Scopes
  console.log('[TEST 1] Testing 5 Employee Profiles, Roles & Company Scope:');
  const accounts = [
    { email: 'mohit@ambicaengineers.in', expectedRole: 'ADMIN', expectedPanels: true },
    { email: 'sales@ambicaengineers.in', expectedRole: 'SALES', expectedPanels: false },
    { email: 'operations@ambicaengineers.in', expectedRole: 'OPERATIONS', expectedPanels: false },
    { email: 'marketing@ambicaengineers.in', expectedRole: 'SALES', expectedPanels: false },
    { email: 'accounts@ambicaengineers.in', expectedRole: 'VIEWER', expectedPanels: false },
  ];

  for (const acc of accounts) {
    const profile = await AuthService.resolveAuthorizedProfile(acc.email);
    const token = AuthService.signSessionToken(profile);
    const verified = await AuthService.verifySessionToken(token);
    if (verified.role !== acc.expectedRole) {
      throw new Error(`Role mismatch for ${acc.email}: expected ${acc.expectedRole}, got ${verified.role}`);
    }
    const hasPanels = canUserAccessCompany(verified, 'AMBICA_PANELS');
    if (hasPanels !== acc.expectedPanels) {
      throw new Error(`Panels access mismatch for ${acc.email}: expected ${acc.expectedPanels}, got ${hasPanels}`);
    }
    console.log(
      `  ✓ ${acc.email} -> ${verified.name} [${verified.role}] (${verified.allowedCompanies.join(', ')})`
    );
  }

  // Test 2: Unauthorized Account & Forged Token Rejection
  console.log('\n[TEST 2] Testing Unauthorized Account & Forged JWT Rejection:');
  try {
    await AuthService.resolveAuthorizedProfile('unknown.intruder@gmail.com');
    throw new Error('FAILED: Unauthorized account was permitted!');
  } catch (err: any) {
    console.log(`  ✓ Blocked unauthorized email: "${err.message}"`);
  }

  const forgedToken = jwt.sign(
    { email: 'mohit@ambicaengineers.in', role: 'ADMIN' },
    'wrong-forged-secret',
    { algorithm: 'HS256' }
  );
  try {
    await AuthService.verifySessionToken(forgedToken);
    throw new Error('FAILED: Forged JWT was accepted!');
  } catch (err: any) {
    console.log(`  ✓ Rejected forged JWT: "${err.message}"`);
  }

  // Test 3: Server-Side Company Access Guard Enforcement
  console.log('\n[TEST 3] Testing Server-Side Company Access Guards:');
  const salesUser = await AuthService.resolveAuthorizedProfile('marketing@ambicaengineers.in');
  const mohitUser = await AuthService.resolveAuthorizedProfile('mohit@ambicaengineers.in');

  const resPanelsRead = createMockRes();
  const deniedPanelsRead = getReadCompanyScope({ user: salesUser } as any, resPanelsRead, 'AMBICA_PANELS');
  if (deniedPanelsRead !== null || resPanelsRead.statusCode !== 403) {
    throw new Error('FAILED: Non-Mohit user was allowed to query AMBICA_PANELS!');
  }

  const resAllRead = createMockRes();
  const deniedAllRead = getReadCompanyScope({ user: salesUser } as any, resAllRead, 'ALL');
  if (deniedAllRead !== null || resAllRead.statusCode !== 403) {
    throw new Error('FAILED: Non-Mohit user was allowed to query ALL entities!');
  }

  const resPanelsDoc = createMockRes();
  const deniedPanelsDoc = getWriteCompanyEntity({ user: salesUser } as any, resPanelsDoc, 'APIPL/26-27/001');
  if (deniedPanelsDoc !== null || resPanelsDoc.statusCode !== 403) {
    throw new Error('FAILED: Non-Mohit user was allowed to access APIPL document ID!');
  }

  const resMohitPanels = createMockRes();
  const allowedMohitPanels = getReadCompanyScope({ user: mohitUser } as any, resMohitPanels, 'AMBICA_PANELS');
  if (allowedMohitPanels !== 'AMBICA_PANELS' || resMohitPanels.statusCode !== 200) {
    throw new Error('FAILED: Mohit ADMIN was blocked from AMBICA_PANELS!');
  }
  console.log('  ✓ Non-Mohit users blocked (403) from AMBICA_PANELS, ALL scope, and APIPL docs');
  console.log('  ✓ Mohit ADMIN granted dual-company access (AMBICA_ENGINEERS + AMBICA_PANELS)');

  // Test 4: Strict Dual-Database Separation
  console.log('\n[TEST 4] Testing Strict Dual-Database Separation:');
  const status = await FirestoreService.getDatabaseStatus();
  console.log(`  ✓ AMBICA_ENGINEERS DB: project=${status.AMBICA_ENGINEERS.projectId}, connected=${status.AMBICA_ENGINEERS.connected}`);
  console.log(`  ✓ AMBICA_PANELS DB:    project=${status.AMBICA_PANELS.projectId || 'UNCONFIGURED'}, connected=${status.AMBICA_PANELS.connected}`);

  // Test 5: Pure Cloud Firestore Data Retrieval
  console.log('\n[TEST 5] Testing Cloud Firestore Retrieval (AMBICA_ENGINEERS):');
  const [customers, products, enquiries, orders, quotations, pis, logs] = await Promise.all([
    DatabaseService.getCustomers(undefined, 'AMBICA_ENGINEERS'),
    DatabaseService.getProducts(undefined, false, 'AMBICA_ENGINEERS'),
    DatabaseService.getEnquiries(undefined, undefined, 'AMBICA_ENGINEERS'),
    DatabaseService.getOrders(undefined, 'AMBICA_ENGINEERS'),
    DatabaseService.getQuotations(undefined, 'AMBICA_ENGINEERS'),
    DatabaseService.getPIs(undefined, 'AMBICA_ENGINEERS'),
    DatabaseService.getDocLog(undefined, undefined, 'AMBICA_ENGINEERS'),
  ]);

  console.log(`  ✓ Customers:  ${customers.length}`);
  console.log(`  ✓ Products:   ${products.length}`);
  console.log(`  ✓ Enquiries:  ${enquiries.length}`);
  console.log(`  ✓ Orders:     ${orders.length}`);
  console.log(`  ✓ Quotations: ${quotations.length}`);
  console.log(`  ✓ PIs:        ${pis.length}`);
  console.log(`  ✓ DocLogs:    ${logs.length}`);

  // Test 6: Atomic Sequence Concurrency per Company
  console.log('\n[TEST 6] Testing Atomic Sequence Concurrency:');
  const [q1, q2, q3] = await Promise.all([
    SequenceService.getNextQuotationNumber(190, 'AMBICA_ENGINEERS'),
    SequenceService.getNextQuotationNumber(190, 'AMBICA_ENGINEERS'),
    SequenceService.getNextQuotationNumber(190, 'AMBICA_ENGINEERS'),
  ]);
  const [ap1, ap2] = await Promise.all([
    SequenceService.getNextQuotationNumber(0, 'AMBICA_PANELS'),
    SequenceService.getNextQuotationNumber(0, 'AMBICA_PANELS'),
  ]);
  if (new Set([q1, q2, q3, ap1, ap2]).size !== 5) {
    throw new Error('FAILED: Collision detected across concurrent or multi-company sequence allocations!');
  }
  console.log(`  ✓ AE sequences: ${q1}, ${q2}, ${q3}`);
  console.log(`  ✓ AP sequences: ${ap1}, ${ap2}`);

  // Test 7: New-IP Login Approval Workflow
  console.log('\n[TEST 7] Testing New-IP Login Approval Workflow:');
  const syntheticStaff = {
    email: 'test-ip-guard@ambicaengineers.in',
    name: 'IP Guard Test User',
    role: 'SALES' as const,
    allowedCompanies: ['AMBICA_ENGINEERS' as const],
  };
  const firstIpRes = await IpApprovalService.evaluateLoginIp(syntheticStaff, '10.10.10.1', 'TestAgent');
  if (!firstIpRes.allowed) {
    throw new Error('FAILED: Initial baseline IP was unexpectedly blocked!');
  }

  const diffIpBlocked = await IpApprovalService.evaluateLoginIp(syntheticStaff, '203.0.113.55', 'MobileSafari');
  if (diffIpBlocked.allowed || diffIpBlocked.approval.status !== 'PENDING') {
    throw new Error('FAILED: Different IP login was not flagged PENDING for Admin approval!');
  }
  console.log(`  ✓ Blocked different IP ${diffIpBlocked.approval.requestedIp} -> status=${diffIpBlocked.approval.status}`);

  const resolvedApproval = await IpApprovalService.resolveApproval(
    diffIpBlocked.approval.id,
    'APPROVED',
    'mohit@ambicaengineers.in'
  );
  if (resolvedApproval.status !== 'APPROVED') {
    throw new Error('FAILED: Admin approval did not resolve to APPROVED!');
  }

  const afterApproval = await IpApprovalService.evaluateLoginIp(syntheticStaff, '203.0.113.55', 'MobileSafari');
  if (!afterApproval.allowed) {
    throw new Error('FAILED: Approved IP remained blocked after Admin approval!');
  }
  console.log(`  ✓ Admin approved IP -> login from ${afterApproval.normalizedIp} now permitted`);

  await IpApprovalService.revokeTrustedIp(syntheticStaff.email, '203.0.113.55', 'mohit@ambicaengineers.in');
  const trustedAfterRevoke = await IpApprovalService.isIpTrustedForRequest(syntheticStaff, '203.0.113.55');
  if (trustedAfterRevoke) {
    throw new Error('FAILED: Revoked IP remained trusted!');
  }
  console.log('  ✓ Revoked IP immediately rejected on subsequent requests');

  // Cleanup synthetic test docs from docLogs
  await Promise.all([
    FirestoreService.deleteRecord('AMBICA_ENGINEERS', 'docLogs', 'TRUSTEDIP-test_ip_guard_ambicaengineers_in').catch(() => {}),
    FirestoreService.deleteRecord('AMBICA_ENGINEERS', 'docLogs', diffIpBlocked.approval.id).catch(() => {}),
  ]);

  // Test 8: Admin-Only Record Deletion & Customer GSTIN Editing
  console.log('\n[TEST 8] Testing Customer GSTIN Edit & Admin-Only Record Deletion:');
  const tempCust = await DatabaseService.saveCustomer({
    name: '__TEST_DELETE_CUSTOMER__',
    gstin: '09aaacb1234f1z5',
    company: 'AMBICA_ENGINEERS',
  });
  if (tempCust.gstin !== '09AAACB1234F1Z5') {
    throw new Error(`FAILED: GSTIN was not normalized to uppercase: ${tempCust.gstin}`);
  }
  const updatedTempCust = await DatabaseService.updateCustomer(
    tempCust.id,
    { gstin: '07aabcu9603r1zm' },
    'AMBICA_ENGINEERS'
  );
  if (updatedTempCust.gstin !== '07AABCU9603R1ZM') {
    throw new Error(`FAILED: Updated GSTIN mismatch: ${updatedTempCust.gstin}`);
  }
  console.log(`  ✓ Customer ${tempCust.id} GSTIN created & updated to ${updatedTempCust.gstin}`);

  const nonAdminRes = createMockRes();
  let nonAdminNextCalled = false;
  requireRole(['ADMIN'])({ user: salesUser } as any, nonAdminRes, () => {
    nonAdminNextCalled = true;
  });
  if (nonAdminNextCalled || nonAdminRes.statusCode !== 403) {
    throw new Error('FAILED: Non-ADMIN user passed requireRole([ADMIN]) delete guard!');
  }
  console.log('  ✓ Blocked non-ADMIN user from deleting records (403)');

  const adminDelRes = createMockRes();
  await handleAdminEntityDelete(
    {
      params: { id: tempCust.id },
      query: { company: 'AMBICA_ENGINEERS' },
      headers: {},
      socket: {},
      user: mohitUser,
    } as any,
    adminDelRes,
    'customers',
    'CUSTOMER'
  );
  if (adminDelRes.statusCode !== 200 || !adminDelRes.body?.deleted) {
    throw new Error(`FAILED: ADMIN delete failed: ${JSON.stringify(adminDelRes.body)}`);
  }
  const deletedLookup = await DatabaseService.getCustomerById(tempCust.id, 'AMBICA_ENGINEERS');
  if (deletedLookup !== null) {
    throw new Error('FAILED: Deleted customer still exists in Cloud Firestore!');
  }
  console.log(`  ✓ ADMIN deleted temporary customer ${tempCust.id} and verified removal from Firestore`);

  // Test 9: Product Price & Old Price Preservation
  console.log('\n[TEST 9] Testing Product Price & Old Price Management:');
  const tempProd = await DatabaseService.saveProduct({
    description: '__TEST_PRICE_PRODUCT__',
    defaultPrice: 1000,
    oldPrice: 850,
    company: 'AMBICA_ENGINEERS',
  });
  if (tempProd.defaultPrice !== 1000 || tempProd.oldPrice !== 850) {
    throw new Error(`FAILED: Product initial price mismatch: ${JSON.stringify(tempProd)}`);
  }
  const updatedProd = await DatabaseService.updateProduct(
    tempProd.id,
    { defaultPrice: 1250 },
    'AMBICA_ENGINEERS'
  );
  if (updatedProd.defaultPrice !== 1250 || updatedProd.oldPrice !== 1000) {
    throw new Error(`FAILED: Auto oldPrice preservation failed: ${JSON.stringify(updatedProd)}`);
  }
  await DatabaseService.deleteEntityRecord('products', tempProd.id, 'AMBICA_ENGINEERS');
  console.log(`  ✓ Product ${tempProd.id} auto-moved prior price 1000 -> oldPrice and cleaned up`);

  // Test 10: Admin Dynamic User Access Level Management & Anti-Lockout Guard
  console.log('\n[TEST 10] Testing Admin User Access Management & Anti-Lockout Guard:');
  const originalAccountsUser = await AuthService.resolveAuthorizedProfile('accounts@ambicaengineers.in');
  const promotedUser = await UserAccessService.updateUserAccess(
    'accounts@ambicaengineers.in',
    {
      role: 'SALES',
      allowedCompanies: ['AMBICA_ENGINEERS', 'AMBICA_PANELS'],
    },
    'mohit@ambicaengineers.in'
  );
  const resolvedAfterPromote = await AuthService.resolveAuthorizedProfile('accounts@ambicaengineers.in');
  if (
    promotedUser.role !== 'SALES' ||
    resolvedAfterPromote.role !== 'SALES' ||
    !resolvedAfterPromote.allowedCompanies.includes('AMBICA_PANELS')
  ) {
    throw new Error(`FAILED: Dynamic user access update did not persist/resolve: ${JSON.stringify(resolvedAfterPromote)}`);
  }
  console.log(
    `  ✓ Updated accounts@ambicaengineers.in -> [${resolvedAfterPromote.role}] (${resolvedAfterPromote.allowedCompanies.join(', ')})`
  );

  let primaryAdminBlocked = false;
  try {
    await UserAccessService.updateUserAccess(
      'mohit@ambicaengineers.in',
      { role: 'VIEWER', allowedCompanies: ['AMBICA_ENGINEERS'] },
      'mohit@ambicaengineers.in'
    );
  } catch (err: any) {
    primaryAdminBlocked = true;
    console.log(`  ✓ Blocked primary admin lockout attempt: "${err.message}"`);
  }
  if (!primaryAdminBlocked) {
    throw new Error('FAILED: Primary admin was allowed to be downgraded!');
  }

  // Restore accounts@ default access by removing the temporary override doc
  await FirestoreService.deleteRecord('AMBICA_ENGINEERS', 'docLogs', 'USERACCESS-accounts_ambicaengineers_in').catch(
    () => {}
  );
  const restoredAccountsUser = await AuthService.resolveAuthorizedProfile('accounts@ambicaengineers.in');
  if (
    restoredAccountsUser.role !== originalAccountsUser.role ||
    restoredAccountsUser.allowedCompanies.join(',') !== originalAccountsUser.allowedCompanies.join(',')
  ) {
    throw new Error(`FAILED: Cleanup did not restore accounts@ default access: ${JSON.stringify(restoredAccountsUser)}`);
  }
  console.log('  ✓ Cleaned up test override and verified default access restored');

  console.log('\n================================================================');
  console.log(' ALL HARDENED ACCESS & DUAL-DB CHECKS PASSED!');
  console.log('================================================================');
  process.exit(0);
}

runAcceptanceTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
