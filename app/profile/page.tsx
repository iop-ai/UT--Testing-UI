/**
 * app/profile/page.tsx — Inspector Profile page (route: /profile).
 *
 * A simple form that persists user information (name, company, NDT
 * certification level, etc.) to localStorage.  Data entered here is
 * intended for inclusion in NDT reports and data logs.
 *
 * All state is local — no server calls.  The profile is loaded once on
 * mount via useEffect to avoid SSR/localStorage mismatches.
 */

"use client"

import { useState, useEffect } from "react"

/** Shape of the inspector profile stored in localStorage. */
interface UserProfile {
  name: string
  company: string
  certLevel: string
  certNumber: string
  email: string
  department: string
  employeeId: string
  notes: string
}

/** localStorage key — changing this will orphan existing saved profiles. */
const STORAGE_KEY = "ut5000-user-profile"

const defaultProfile: UserProfile = {
  name: "",
  company: "",
  certLevel: "UT Level II",
  certNumber: "",
  email: "",
  department: "",
  employeeId: "",
  notes: "",
}

/**
 * Hydrate profile from localStorage.  Returns defaults on SSR or parse
 * failure.  Spread ensures forward-compatibility if new fields are added.
 */
function loadProfile(): UserProfile {
  if (typeof window === "undefined") return defaultProfile
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) return { ...defaultProfile, ...JSON.parse(stored) }
  } catch {}
  return defaultProfile
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile>(defaultProfile)
  const [saved, setSaved] = useState(false) // brief "Saved!" flash feedback

  // Load from localStorage on mount (not during SSR).
  useEffect(() => {
    setProfile(loadProfile())
  }, [])

  const updateField = (field: keyof UserProfile, value: string) => {
    setProfile((prev) => ({ ...prev, [field]: value }))
    setSaved(false)
  }

  const handleSave = () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile))
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleReset = () => {
    setProfile(defaultProfile)
    localStorage.removeItem(STORAGE_KEY)
    setSaved(false)
  }

  return (
    <div className="min-h-full p-6">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold font-mono mb-1" style={{ color: "var(--primary)" }}>
          Inspector Profile
        </h1>
        <p className="text-sm mb-8" style={{ color: "var(--muted-foreground)" }}>
          Your information is used in NDT reports and data logs. Stored locally in your browser.
        </p>

        <div className="space-y-6">
          {/* Personal Info */}
          <Section title="Personal Information">
            <Field label="Full Name" value={profile.name} onChange={(v) => updateField("name", v)} placeholder="John Smith" />
            <Field label="Email" value={profile.email} onChange={(v) => updateField("email", v)} placeholder="john@example.com" type="email" />
            <Field label="Employee ID" value={profile.employeeId} onChange={(v) => updateField("employeeId", v)} placeholder="EMP-001" />
          </Section>

          {/* Company Info */}
          <Section title="Company">
            <Field label="Company Name" value={profile.company} onChange={(v) => updateField("company", v)} placeholder="Acme Inspections Inc." />
            <Field label="Department" value={profile.department} onChange={(v) => updateField("department", v)} placeholder="NDT Services" />
          </Section>

          {/* Certification */}
          <Section title="NDT Certification">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--muted-foreground)" }}>
                  Certification Level
                </label>
                <select
                  value={profile.certLevel}
                  onChange={(e) => updateField("certLevel", e.target.value)}
                  className="w-full h-9 px-3 rounded-lg text-sm font-mono transition-colors"
                  style={{
                    backgroundColor: "var(--input)",
                    borderColor: "var(--border)",
                    color: "var(--foreground)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <option value="UT Level I">UT Level I</option>
                  <option value="UT Level II">UT Level II</option>
                  <option value="UT Level III">UT Level III</option>
                  <option value="Trainee">Trainee</option>
                </select>
              </div>
              <Field label="Certificate Number" value={profile.certNumber} onChange={(v) => updateField("certNumber", v)} placeholder="ASNT-12345" />
            </div>
          </Section>

          {/* Notes */}
          <Section title="Notes">
            <textarea
              value={profile.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              placeholder="Additional notes, qualifications, or comments..."
              rows={4}
              className="w-full px-3 py-2 rounded-lg text-sm resize-none transition-colors"
              style={{
                backgroundColor: "var(--input)",
                borderColor: "var(--border)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
              }}
            />
          </Section>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2">
            <button
              onClick={handleSave}
              className="px-5 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-foreground)",
              }}
            >
              {saved ? "Saved!" : "Save Profile"}
            </button>
            <button
              onClick={handleReset}
              className="px-5 py-2 rounded-lg text-sm font-medium transition-colors"
              style={{
                backgroundColor: "var(--secondary)",
                color: "var(--secondary-foreground)",
              }}
            >
              Reset
            </button>
            {saved && (
              <span className="text-xs" style={{ color: "var(--success)" }}>
                Profile saved to browser storage
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Card wrapper for a labelled group of form fields. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      className="rounded-xl p-5"
      style={{
        backgroundColor: "var(--card)",
        border: "1px solid var(--border)",
      }}
    >
      <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--foreground)" }}>
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

/** Labelled text input — uses CSS variable colours to respect the active theme. */
function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--muted-foreground)" }}>
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-9 px-3 rounded-lg text-sm font-mono transition-colors"
        style={{
          backgroundColor: "var(--input)",
          borderColor: "var(--border)",
          color: "var(--foreground)",
          border: "1px solid var(--border)",
        }}
      />
    </div>
  )
}
