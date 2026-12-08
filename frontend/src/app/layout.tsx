import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '../lib/auth-context';
import { CompanyProvider } from '../lib/company-context';
import { AppShell } from '../components/layout/AppShell';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Ambica ERP — Operations, Sales & Document Portal',
  description: 'Sales, Enquiries, Quotations, Orders & Proforma Invoices for Ambica Group',
  icons: {
    icon: [
      { url: '/favicon.gif', type: 'image/gif' },
      { url: '/favicon.png', type: 'image/png' },
    ],
    shortcut: '/favicon.png',
    apple: '/favicon.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans bg-[#F8F9FB] text-slate-900 min-h-screen antialiased selection:bg-orange-100 selection:text-orange-900">
        <AuthProvider>
          <CompanyProvider>
            <AppShell>{children}</AppShell>
          </CompanyProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
