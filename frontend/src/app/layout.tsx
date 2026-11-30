import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import { CompanyProvider } from '../lib/company-context';
import { AppShell } from '../components/layout/AppShell';

export const metadata: Metadata = {
  title: 'Ambica Group ERP — Ambica Engineers & Ambica Panels',
  description: 'Enterprise Sales, Document & Operational ERP for Ambica Engineers and Ambica Panels',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 min-h-screen">
        <AuthProvider>
          <CompanyProvider>
            <AppShell>{children}</AppShell>
          </CompanyProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
