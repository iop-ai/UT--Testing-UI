"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Gauge,
  Search,
  Layers,
  GraduationCap,
  Blend,
  Menu,
  X,
  Home,
} from "lucide-react"

interface NavItem {
  href: string
  label: string
  shortLabel: string
  icon: React.ReactNode
  description: string
}

const navItems: NavItem[] = [
  {
    href: "/",
    label: "Home",
    shortLabel: "Home",
    icon: <Home className="h-4 w-4" />,
    description: "Dashboard",
  },
  {
    href: "/thickness",
    label: "Thickness Gauging",
    shortLabel: "Thickness",
    icon: <Gauge className="h-4 w-4" />,
    description: "Corrosion surveys",
  },
  {
    href: "/flaw-detection",
    label: "Flaw Detection",
    shortLabel: "Flaw Det.",
    icon: <Search className="h-4 w-4" />,
    description: "A-scan with gates",
  },
  {
    href: "/tofd",
    label: "TOFD",
    shortLabel: "TOFD",
    icon: <Layers className="h-4 w-4" />,
    description: "Time of Flight Diffraction",
  },
  {
    href: "/training",
    label: "Training",
    shortLabel: "Training",
    icon: <GraduationCap className="h-4 w-4" />,
    description: "Guided practice",
  },
  {
    href: "/weld-inspection",
    label: "Weld Inspection",
    shortLabel: "Weld Insp.",
    icon: <Blend className="h-4 w-4" />,
    description: "Angle beam weld scanning",
  },
]

export function AppNav() {
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <>
      {/* Desktop navigation */}
      <nav className="hidden md:flex items-center gap-1">
        {navItems.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href)

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-tab ${isActive ? "nav-tab-active" : ""}`}
              title={item.description}
            >
              {item.icon}
              <span className="hidden lg:inline">{item.label}</span>
              <span className="lg:hidden">{item.shortLabel}</span>
            </Link>
          )
        })}
      </nav>

      {/* Mobile hamburger button */}
      <button
        className="md:hidden instrument-btn p-2"
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        aria-label="Toggle navigation menu"
      >
        {mobileMenuOpen ? (
          <X className="h-5 w-5 text-foreground" />
        ) : (
          <Menu className="h-5 w-5 text-foreground" />
        )}
      </button>

      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Menu panel */}
          <div className="relative z-10 mt-12 mx-4 rounded-lg border border-border bg-card shadow-2xl overflow-hidden">
            <div className="p-2 border-b border-border">
              <span className="instrument-label px-2">Navigation</span>
            </div>
            <div className="py-2">
              {navItems.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href)

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 px-4 py-3 transition-colors ${
                      isActive
                        ? "bg-primary/10 text-primary"
                        : "text-foreground hover:bg-secondary"
                    }`}
                  >
                    <span
                      className={`flex items-center justify-center w-8 h-8 rounded-md ${
                        isActive
                          ? "bg-primary/20 text-primary"
                          : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="flex flex-col">
                      <span className="text-sm font-medium">{item.label}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.description}
                      </span>
                    </div>
                    {isActive && (
                      <div className="ml-auto">
                        <span className="led led-green" />
                      </div>
                    )}
                  </Link>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
