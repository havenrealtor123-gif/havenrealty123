import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Haven', robots: { index: false, follow: false } };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body suppressHydrationWarning>{children}</body></html>;
}
