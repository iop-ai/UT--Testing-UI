"use client"

import { useState, useEffect } from "react"

export function StatusBar() {
  const [currentTime, setCurrentTime] = useState("")
  const [currentDate, setCurrentDate] = useState("")
  const [batteryLevel, setBatteryLevel] = useState(87)

  // Update time every second
  useEffect(() => {
    function updateClock() {
      const now = new Date()
      setCurrentTime(
        now.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      )
      setCurrentDate(
        now.toLocaleDateString("en-US", {
          year: "numeric",
          month: "short",
          day: "2-digit",
        })
      )
    }
    updateClock()
    const interval = setInterval(updateClock, 1000)
    return () => clearInterval(interval)
  }, [])

  // Simulate slow battery drain
  useEffect(() => {
    const interval = setInterval(() => {
      setBatteryLevel((prev) => {
        if (prev <= 5) return 87 // "recharge"
        return prev - 1
      })
    }, 120000) // drain 1% every 2 minutes
    return () => clearInterval(interval)
  }, [])

  const batteryColor =
    batteryLevel > 50
      ? "bg-[var(--status-online)]"
      : batteryLevel > 20
        ? "bg-[var(--status-warning)]"
        : "bg-[var(--status-error)]"

  return (
    <footer className="status-bar">
      {/* Connection status */}
      <div className="status-bar-item">
        <span className="led led-green" />
        <span>CONNECTED</span>
      </div>

      <div className="status-bar-separator" />

      {/* PRF indicator */}
      <div className="status-bar-item">
        <span className="text-muted-foreground">PRF</span>
        <span>1000 Hz</span>
      </div>

      <div className="status-bar-separator" />

      {/* Mode indicator */}
      <div className="status-bar-item">
        <span className="text-muted-foreground">SIM</span>
        <span className="led led-green-blink" />
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Battery */}
      <div className="status-bar-item">
        <div className="battery-icon">
          <div
            className={`battery-fill ${batteryColor}`}
            style={{ width: `${(batteryLevel / 100) * 16}px` }}
          />
        </div>
        <span>{batteryLevel}%</span>
      </div>

      <div className="status-bar-separator" />

      {/* Date */}
      <div className="status-bar-item">
        <span>{currentDate}</span>
      </div>

      <div className="status-bar-separator" />

      {/* Time */}
      <div className="status-bar-item">
        <span className="font-semibold">{currentTime}</span>
      </div>
    </footer>
  )
}
