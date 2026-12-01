import fs from 'fs';
import path from 'path';
import { FirestoreService } from '../services/firestore.service';

async function main() {
  console.log('===============================================================');
  console.log(' Ambica Panels — Separate Firebase Project Seed Migration');
  console.log('===============================================================');

  if (!FirestoreService.isConfigured('AMBICA_PANELS')) {
    console.error(
      '\nERROR: Ambica Panels separate Firebase project is NOT configured.\n' +
        'Please set PANELS_FIREBASE_PROJECT_ID, PANELS_FIREBASE_API_KEY, PANELS_FIREBASE_AUTH_DOMAIN\n' +
        '(and PANELS_FIREBASE_AUTH_EMAIL / PANELS_FIREBASE_AUTH_PASSWORD or PANELS_FIREBASE_SERVICE_ACCOUNT_JSON)\n' +
        'inside backend/.env, then run this script again.'
    );
    process.exit(1);
  }

  const handle = await FirestoreService.init('AMBICA_PANELS');
  if (!handle) {
    console.error('Failed to connect to Ambica Panels Firebase database.');
    process.exit(1);
  }

  const seedPath = path.resolve(__dirname, '../../data/panels_seed.json');
  if (!fs.existsSync(seedPath)) {
    console.error(`Seed file not found at: ${seedPath}`);
    process.exit(1);
  }

  const seed = JSON.parse(fs.readFileSync(seedPath, 'utf-8'));

  const collections: Array<{ name: string; items: any[]; getId: (it: any) => string }> = [
    { name: 'customers', items: seed.customers || [], getId: (c) => c.id },
    { name: 'products', items: seed.products || [], getId: (p) => p.id },
    { name: 'enquiries', items: seed.enquiries || [], getId: (e) => e.id },
    { name: 'orders', items: seed.orders || [], getId: (o) => o.id },
    { name: 'quotations', items: seed.quotations || [], getId: (q) => q.id },
    { name: 'proformaInvoices', items: seed.proformaInvoices || [], getId: (p) => p.id },
    { name: 'docLogs', items: seed.docLogs || [], getId: (l) => `${l.type}_${l.documentNo}` },
  ];

  for (const col of collections) {
    if (col.items.length === 0) continue;
    console.log(`Migrating ${col.items.length} records -> ${col.name}...`);
    for (const item of col.items) {
      await FirestoreService.syncRecord('AMBICA_PANELS', col.name, col.getId(item), {
        ...item,
        company: 'AMBICA_PANELS',
      });
    }
    console.log(`✓ Synced ${col.items.length} ${col.name}`);
  }

  console.log('\n🎉 Migration to Ambica Panels separate Firebase database complete!');
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal migration error:', err);
  process.exit(1);
});
