# Ambica Group ERP (Sales, Enquiries, Quotations, Orders & Proforma Invoices)

A multi-company ERP platform for **Ambica Engineers (India) Pvt. Ltd.** and **Ambica Panels (India) Pvt. Ltd.** built with **Next.js 14**, **Express / TypeScript**, and **dual isolated Google Cloud Firestore databases**—with zero dependency on Google Sheets, Google Drive, or `.xlsx` generation.

## Architecture Overview

- **Frontend (`frontend/`)**: Next.js 14 App Router + Tailwind CSS + Lucide icons, deployed on Vercel (`https://frontend-indol-five-32.vercel.app`).
- **Backend (`backend/`)**: Node.js + Express + TypeScript REST API (`PORT=5000` locally, Serverless API handler on Vercel).
- **Dual-Database Multi-Tenancy**:
  - `AMBICA_ENGINEERS` (`AELPL`) → Firebase Firestore project **`erp0120`**
  - `AMBICA_PANELS` (`APIPL`) → Firebase Firestore project **`erp-ambica`**
  - Company routing and isolation are enforced in [`firebase-db.service.ts`](backend/src/services/firebase-db.service.ts) and [`database.service.ts`](backend/src/services/database.service.ts).
- **Document & Export Architecture (Zero Excel / Zero Sheets)**:
  - **Quotations & Proforma Invoices**: Rendered as print-ready HTML/PDF documents via Puppeteer / PDFKit and dynamic `/api/documents/view` endpoints.
  - **Object Storage**: Optional Cloudflare R2 S3-compatible PDF archiving (`R2_*` env vars), with automatic local/temp fallback when R2 is not configured.
  - **Admin Backups**: Master `.json` and per-module `.csv` exports from the Admin & Audit Hub (`/admin`).

## Core Modules

1. **Dashboard (`/`)**: Live company KPIs, entity filter (`All Entities`, `Ambica Engineers`, `Ambica Panels`), and recent document activity.
2. **Customer Master (`/customers`)**: Company-scoped `PARTY_MASTER` management.
3. **Product Catalog (`/products`)**: Company-scoped machinery (`AMBICA_ENGINEERS`) and panels/press plates (`AMBICA_PANELS`) catalog with HSN codes and pricing.
4. **Enquiry Intake (`/enquiries/new`)**: Multi-item enquiry builder supporting new and existing customers.
5. **Sales Orders (`/orders`)**: Order tracking with technical specifications, line items, and enquiry linkage.
6. **Quotations (`/quotations`)**: Itemized pricing, GST calculation, revision snapshots/version history, and instant HTML/PDF viewing.
7. **Proforma Invoices (`/pi`)**: Bank details, freight, advance terms, GST breakup, revision history, and PDF viewing.
8. **Document History (`/documents`)**: Unified log of generated Quotations, PIs, and Orders.
9. **Admin & Audit Hub (`/admin`)**: Full JSON/CSV database exports, export audit log, login IP tracking, and edit history.

## Local Development Setup

### Prerequisites
- Node.js 18+
- Dual Firebase projects (`erp0120` for Engineers and `erp-ambica` for Panels) with Firestore enabled and authorized service/auth credentials.

### 1. Backend (`backend/`)
```bash
cd backend
npm install
cp .env.example .env
# Fill in ENGINEERS_FIREBASE_*, PANELS_FIREBASE_*, CORS_ORIGIN, and optional R2_* credentials
npm run dev
```
Useful backend scripts:
- `npm run build` — Compile TypeScript to `dist/`
- `npm run test:db` — Run Firestore/database connectivity checks
- `npm run migrate:panels` — Migrate/seed `AMBICA_PANELS` records into the dedicated Panels database

### 2. Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev
```
The frontend runs on `http://localhost:3000` by default and proxies `/api/*` requests to the backend (`http://localhost:5000` locally or the configured backend URL in Vercel).

## Environment Configuration Summary

See [`backend/.env.example`](backend/.env.example) for the complete list of environment variables:
- `PORT`, `JWT_SECRET`, `CORS_ORIGIN`
- `ENGINEERS_FIREBASE_*` (project `erp0120`)
- `PANELS_FIREBASE_*` (project `erp-ambica`)
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` (optional PDF cloud storage)
