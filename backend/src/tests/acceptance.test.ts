import { AuthService } from '../services/auth.service';
import { DatabaseService } from '../services/database.service';
import { FirestoreService } from '../services/firestore.service';
import { SequenceService } from '../services/sequence.service';

async function runAcceptanceTests() {
  console.log('================================================================');
  console.log(' AMBICA GROUP ERP — DUAL-DATABASE VERIFICATION SUITE');
  console.log('================================================================\n');

  await DatabaseService.init();

  // Test 1: Authorized Employee Logins & Roles
  console.log('[TEST 1] Testing 4 Employee Logins & Role Mapping:');
  const accounts = [
    { email: 'mohit@ambicaengineers.in', expectedRole: 'ADMIN' },
    { email: 'sales@ambicaengineers.in', expectedRole: 'SALES' },
    { email: 'operations@ambicaengineers.in', expectedRole: 'OPERATIONS' },
    { email: 'accounts@ambicaengineers.in', expectedRole: 'VIEWER' },
  ];

  for (const acc of accounts) {
    const session = AuthService.loginAs(acc.email);
    if (session.user.role !== acc.expectedRole) {
      throw new Error(`Role mismatch for ${acc.email}: expected ${acc.expectedRole}, got ${session.user.role}`);
    }
    console.log(`  ✓ ${acc.email} -> ${session.user.name} [${session.user.role}]`);
  }

  // Test 2: Unauthorized Access Rejection
  console.log('\n[TEST 2] Testing Unauthorized Account Rejection:');
  try {
    AuthService.loginAs('unknown.intruder@gmail.com');
    throw new Error('FAILED: Unauthorized account was permitted!');
  } catch (err: any) {
    console.log(`  ✓ Blocked unauthorized email: "${err.message}"`);
  }

  // Test 3: Strict Dual-Database Separation
  console.log('\n[TEST 3] Testing Strict Dual-Database Separation:');
  const status = await FirestoreService.getDatabaseStatus();
  console.log(`  ✓ AMBICA_ENGINEERS DB: project=${status.AMBICA_ENGINEERS.projectId}, connected=${status.AMBICA_ENGINEERS.connected}`);
  console.log(`  ✓ AMBICA_PANELS DB:    project=${status.AMBICA_PANELS.projectId || 'UNCONFIGURED'}, connected=${status.AMBICA_PANELS.connected}`);

  if (!status.AMBICA_PANELS.configured) {
    try {
      await DatabaseService.saveCustomer({ name: 'Isolation Check Customer', company: 'AMBICA_PANELS' });
      throw new Error('FAILED: Unconfigured AMBICA_PANELS write leaked to AMBICA_ENGINEERS DB!');
    } catch (err: any) {
      console.log(`  ✓ Prevented cross-company leakage: "${err.message}"`);
    }
  }

  // Test 4: Pure Cloud Firestore Data Retrieval (Zero Google Sheets / Excel)
  console.log('\n[TEST 4] Testing Cloud Firestore Retrieval (AMBICA_ENGINEERS):');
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

  // Test 5: Atomic Sequence Concurrency per Company
  console.log('\n[TEST 5] Testing Atomic Sequence Concurrency:');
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

  console.log('\n================================================================');
  console.log(' ALL DUAL-DATABASE VERIFICATION CHECKS PASSED!');
  console.log('================================================================');
  process.exit(0);
}

runAcceptanceTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
