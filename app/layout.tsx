import type {Metadata} from 'next';
import './globals.css'; // Global styles
import { ThemeProvider } from './components/theme-provider';

export const metadata: Metadata = {
  title: 'JR Cobranças | Gestão Inteligente',
  description: 'Sistema de automação de cobranças e gestão de faturas.',
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased font-sans">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
