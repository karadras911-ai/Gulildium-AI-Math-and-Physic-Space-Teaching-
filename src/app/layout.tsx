import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { guildiumTheme, themeCssVariables } from '@/config/visualStyle';
import './globals.css';

export const metadata: Metadata = {
  title: 'GUILDIUM — космическая обсерватория математики и физики',
  description:
    'Интерактивная среда с ИИ-учителем и процедурным 2.5D-движком для математики и физики 1–11 классов.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" style={themeCssVariables(guildiumTheme) as CSSProperties}>
      <body>{children}</body>
    </html>
  );
}
