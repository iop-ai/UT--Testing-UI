import type { Metadata } from "next"
import { TrainingPlatform } from "@/components/training-platform"

export const metadata: Metadata = {
  title: "Training Mode",
}

export default function TrainingPage() {
  return (
    <div className="h-full overflow-hidden">
      <TrainingPlatform />
    </div>
  )
}
