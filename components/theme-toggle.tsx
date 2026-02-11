/**
 * components/theme-toggle.tsx — Light ↔ dark toggle button (navbar).
 *
 * Renders a sun/moon icon pair with cross-fade + rotation animation.
 * Waits for client mount before rendering to avoid hydration mismatch
 * (next-themes resolves the theme asynchronously on the client).
 * The placeholder <div> preserves layout space during SSR.
 */

"use client"

import { useTheme } from "next-themes"
import { useEffect, useState } from "react"

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  // Prevent hydration mismatch — theme is unknown during SSR.
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  // Return a same-size placeholder to avoid layout shift before mount.
  if (!mounted) {
    return <div className="w-8 h-8" />
  }

  const isDark = theme === "dark"

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[--secondary]"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {/* Sun icon */}
      <svg
        className={`absolute w-4 h-4 transition-all duration-300 ${
          isDark ? "opacity-0 rotate-90 scale-0" : "opacity-100 rotate-0 scale-100"
        }`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <circle cx="12" cy="12" r="5" />
        <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
      </svg>
      {/* Moon icon */}
      <svg
        className={`absolute w-4 h-4 transition-all duration-300 ${
          isDark ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-0"
        }`}
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
      </svg>
    </button>
  )
}
