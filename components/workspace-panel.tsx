"use client"

export function WorkspacePanel() {
  return (
    <div className="flex-1 min-w-[60%] flex flex-col items-center justify-center p-6 overflow-hidden">
      <div className="flex flex-col items-center gap-4 opacity-20">
        {/* Subtle grid pattern background */}
        <div className="relative w-full max-w-md aspect-video rounded-lg border border-dashed border-[var(--inst-border)]">
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[var(--muted-foreground)]">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <path d="M3 9h18" />
              <path d="M9 3v18" />
            </svg>
            <span className="instrument-label text-center">
              Workspace
            </span>
            <span className="text-[0.5rem] text-center max-w-[200px]">
              Future features: B-scan display, data logging, report generation
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
