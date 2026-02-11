/**
 * components/theme-provider.tsx — Dark/light theme context wrapper.
 *
 * Thin re-export of `next-themes` ThemeProvider so the rest of the app can
 * import from a local path and swap the underlying implementation later
 * without touching every consumer.  Mounted once in app/layout.tsx.
 *
 * Configuration (set in layout.tsx):
 *   attribute="class"       → toggles `.dark` on <html>
 *   defaultTheme="dark"     → instrument-style default
 *   enableSystem={false}    → user must toggle manually
 */

'use client'

import * as React from 'react'
import {
  ThemeProvider as NextThemesProvider,
  type ThemeProviderProps,
} from 'next-themes'

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
