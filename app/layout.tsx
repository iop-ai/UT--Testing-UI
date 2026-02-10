import type { Metadata } from "next"
import { JetBrains_Mono, Inter } from "next/font/google"
import Link from "next/link"
import { ThemeProvider } from "@/components/theme-provider"
import { ThemeToggle } from "@/components/theme-toggle"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" })

export const metadata: Metadata = {
  title: {
    default: "UT-5000 Pro",
    template: "%s | UT-5000 Pro",
  },
  description: "Professional ultrasonic thickness gauge and flaw detector simulator",
}

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/instrument", label: "Instrument" },
  { href: "/thickness", label: "Thickness" },
  { href: "/flaw-detection", label: "Flaw Detection" },
  { href: "/training", label: "Training" },
  { href: "/tofd", label: "TOFD" },
  { href: "/weld-inspection", label: "Weld" },
]

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${jetbrains.variable} font-sans antialiased`}>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <nav
            className="flex items-center gap-1 px-4 h-12 overflow-x-auto shrink-0"
            style={{
              backgroundColor: "var(--background)",
              borderBottom: "1px solid var(--border)",
            }}
          >
            <Link href="/" className="font-mono font-bold text-sm mr-3 whitespace-nowrap" style={{ color: "var(--primary)" }}>
              UT-5000
            </Link>
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors"
                style={{ color: "var(--muted-foreground)" }}
              >
                {link.label}
              </Link>
            ))}
            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle />
              <Link
                href="/profile"
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
                style={{ color: "var(--muted-foreground)" }}
                title="Inspector Profile"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </Link>
            </div>
          </nav>
          <main className="h-[calc(100vh-48px)] overflow-auto" style={{ backgroundColor: "var(--background)" }}>
            {children}
          </main>
        </ThemeProvider>
      </body>
    </html>
  )
}
