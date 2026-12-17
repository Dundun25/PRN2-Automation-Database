# PRN2 Automation Database — PT Prakarsa Alam Segar

Aplikasi web repositori & version control program PLC / HMI berbasis **Next.js (App Router + TypeScript)**, **Neon Serverless Postgres (Drizzle ORM)**, dan **Google Drive Privat (OAuth2 Direct Resumable Upload)**.

## Arsitektur Utama
- **Hosting (Vercel Free Tier)**: hanya menangani UI dan metadata API kecil (~200 bytes) sehingga bandwidth Vercel sangat hemat.
- **Database (Neon Postgres)**: menyimpan hierarki Plant Explorer (`Area / Line / Panel / Equipment`), konfigurasi berbasis Class (`PLC`, `HMI`, `Panel`), blok parameter general (Control-Panel Ethernet/IPv4, Modbus RTU/TCP, Fieldbus, Konfigurasi Kustom), riwayat versi (`node_versions`), dan `activity_logs`.
- **Storage File Program (Google Drive Privat — Option A Direct Resumable Upload)**:
  - Browser meng-upload file biner (`.gx3`, `.gxw`, `.exob`, `.acd`, dll.) **langsung ke Google Drive** via single-file `sessionUri` tanpa melewati limit 4.5 MB atau menghabiskan bandwidth Vercel.
  - Struktur folder di Google Drive otomatis disinkronkan dengan pohon Plant Explorer.

## Setup Cepat

### 1. Environment Variables
Salin `.env.example` menjadi `.env.local` (untuk lokal) dan tambahkan juga di **Vercel → Project Settings → Environment Variables**:

```env
DATABASE_URL="postgresql://user:password@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
AUTH_SECRET="random-secret-minimal-32-karakter"

# Google Drive Privat (OAuth2 Refresh Token)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_REFRESH_TOKEN=""
GDRIVE_ROOT_FOLDER_ID=""
```

> Catatan: Jika `DATABASE_URL` atau kredensial Google Drive belum diisi, aplikasi tetap bisa dijalankan langsung dalam **Demo Mode** untuk pengujian lokal.

### 2. Push Schema & Seed ke Neon Postgres
```bash
npm install
npm run db:push
npm run db:seed
```

### 3. Jalankan Lokal
```bash
npm run dev
```

### 4. Deploy ke Vercel
1. Hubungkan repositori `Dundun25/PRN2-Automation-Database` di dashboard Vercel.
2. Masukkan Environment Variables (`DATABASE_URL`, `AUTH_SECRET`, dan kredensial Google Drive).
3. Klik **Deploy**.
