import Link from "next/link"

const modes = [
  {
    title: "UT-5000 Instrument",
    description: "Full-featured thickness gauge and flaw detector with softkey menus, A-scan, B-scan views",
    href: "/instrument",
    icon: "📡",
  },
  {
    title: "Thickness Gauging",
    description: "Dedicated thickness measurement mode with min/max tracking and presets",
    href: "/thickness",
    icon: "📏",
  },
  {
    title: "Flaw Detection",
    description: "Angle beam flaw detection with dual gates and signal analysis",
    href: "/flaw-detection",
    icon: "🔍",
  },
  {
    title: "Training Mode",
    description: "Interactive training with scan surface, indication detection, and scoring",
    href: "/training",
    icon: "🎓",
  },
  {
    title: "TOFD",
    description: "Time of Flight Diffraction for crack sizing and weld inspection",
    href: "/tofd",
    icon: "📊",
  },
  {
    title: "Weld Inspection",
    description: "Angle beam weld scanning with beam path overlay and flaw positioning",
    href: "/weld-inspection",
    icon: "⚙️",
  },
]

export default function Home() {
  return (
    <div className="min-h-full" style={{ color: "var(--foreground)" }}>
      {/* Header */}
      <header className="px-6 py-8 text-center" style={{ borderBottom: "1px solid var(--border)" }}>
        <h1 className="text-3xl font-bold tracking-tight font-mono" style={{ color: "var(--primary)" }}>
          UT-5000 Pro
        </h1>
        <p className="mt-2 text-sm" style={{ color: "var(--muted-foreground)" }}>
          Professional NDT Ultrasonic Testing Simulator
        </p>
      </header>

      {/* Mode Cards */}
      <div className="mx-auto max-w-4xl px-6 py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {modes.map((mode) => (
            <Link
              key={mode.href}
              href={mode.href}
              className="group block rounded-2xl p-6 transition-all hover:scale-[1.02]"
              style={{
                backgroundColor: "var(--card)",
                border: "1px solid var(--border)",
              }}
            >
              <div className="text-3xl mb-3">{mode.icon}</div>
              <h2 className="text-lg font-semibold transition-colors" style={{ color: "var(--foreground)" }}>
                {mode.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: "var(--muted-foreground)" }}>
                {mode.description}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
