import type { Metadata } from 'next';
import { IBM_Plex_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const ibmPlex = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: 'PRN2 Automation Database — PT Prakarsa Alam Segar',
  description: 'Repositori terpusat program PLC & HMI PRN2 PT Prakarsa Alam Segar',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-theme="light" className={`${ibmPlex.variable} ${jetbrainsMono.variable}`}>
      <body className="h-screen flex flex-col overflow-hidden">{children}</body>
    </html>
  );
}
