import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'ConductScience Notebook (Open Source)',
  description:
    'Open-source electronic lab notebook and scientific manuscript studio: signed experiment entries, SOP protocols, sample/cryobox QR inventory, RO-Crate 1.1 .eln interchange, publication figures, and MCP server.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const cloudConfigured = Boolean(process.env.CONDUCTSCIENCE_CLOUD_URL);
  return (
    <html lang="en">
      <body>
        <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 text-sm">
          <div className="flex items-center gap-5">
            <Link href="/notebook" className="flex items-center gap-2 font-bold tracking-tight text-slate-950 no-underline">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#4F46E5] text-[13px] font-bold text-white">
                CS
              </span>
              <span>ConductScience Notebook</span>
            </Link>
            <nav className="hidden items-center gap-4 text-[13px] font-medium text-slate-600 sm:flex">
              <Link href="/notebook" className="hover:text-slate-950">
                Studio
              </Link>
              <Link href="/notebook/migrate" className="hover:text-slate-950">
                Import CSV
              </Link>
              <a
                href="https://github.com/ConductScience-Foundation/lab-notebook"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-slate-950"
              >
                GitHub (Apache-2.0)
              </a>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-[13px]">
            <span className="hidden text-slate-500 md:inline">
              {cloudConfigured ? 'Connected to ConductScience Cloud' : 'Self-Hosted Local Vault'}
            </span>
            <a
              href="https://conductscience.org/notebook"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[36px] items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 transition-colors duration-150 hover:bg-slate-50"
            >
              ConductScience Cloud
            </a>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
