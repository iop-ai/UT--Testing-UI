"use client"

import { useState, useMemo } from "react"
import type { MaterialConfig } from "@/lib/ut-signal"
import {
  type MaterialProperties,
  type CouplantProperties,
  type SurfaceCondition,
  type MaterialCategory,
  MATERIALS_DB,
  COUPLANTS_DB,
  MATERIAL_CATEGORY_LABELS,
  SURFACE_CONDITION_LABELS,
  getMaterialById,
  getCouplantById,
  getMaterialsByCategory,
  velocityAtTemperature,
  attenuationAtFrequency,
  couplantTransmissionLoss,
  couplantImpedanceMatchQuality,
  surfaceConditionLoss,
  grainNoiseEstimate,
  calculateWavelength,
} from "@/lib/ut-materials"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CollapsiblePanel } from "./collapsible-panel"
import { Info, Thermometer, Droplets, Layers } from "lucide-react"

interface MaterialPanelProps {
  material: MaterialConfig
  onMaterialChange: (config: MaterialConfig) => void
}

export function MaterialPanel({ material, onMaterialChange }: MaterialPanelProps) {
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>("cs-a36")
  const [selectedCouplantId, setSelectedCouplantId] = useState<string>("coup-gel")
  const [surfaceCondition, setSurfaceCondition] = useState<SurfaceCondition>("smooth")
  const [temperatureC, setTemperatureC] = useState<number>(20)

  const updateMaterial = (updates: Partial<MaterialConfig>) => {
    onMaterialChange({ ...material, ...updates })
  }

  // Grouped materials for the select dropdown
  const groupedMaterials = useMemo(() => getMaterialsByCategory(), [])

  // Current material & couplant data
  const currentMaterial = useMemo(() => getMaterialById(selectedMaterialId), [selectedMaterialId])
  const currentCouplant = useMemo(() => getCouplantById(selectedCouplantId), [selectedCouplantId])

  // Temperature-corrected velocity
  const correctedVelocity = useMemo(() => {
    if (!currentMaterial) return material.velocity
    return Math.round(
      velocityAtTemperature(
        currentMaterial.velocityLongitudinal,
        currentMaterial.velocityTempCoefficient,
        temperatureC,
      ),
    )
  }, [currentMaterial, temperatureC, material.velocity])

  // Frequency-adjusted attenuation (assuming 5 MHz probe as default context)
  const effectiveAttenuation = useMemo(() => {
    if (!currentMaterial) return material.attenuation
    return attenuationAtFrequency(
      currentMaterial.attenuationCoefficient,
      currentMaterial.attenuationRefFrequency,
      currentMaterial.attenuationFrequencyExponent,
      5, // default probe frequency; ideally would come from transducer state
    )
  }, [currentMaterial, material.attenuation])

  // Couplant transmission loss
  const couplantLoss = useMemo(() => {
    if (!currentCouplant || !currentMaterial) return 0
    return couplantTransmissionLoss(currentCouplant, currentMaterial, 0.1, 5)
  }, [currentCouplant, currentMaterial])

  // Couplant impedance match quality
  const matchQuality = useMemo(() => {
    if (!currentCouplant || !currentMaterial) return 0
    return couplantImpedanceMatchQuality(currentCouplant, currentMaterial)
  }, [currentCouplant, currentMaterial])

  // Grain noise estimate
  const noiseEstimate = useMemo(() => {
    if (!currentMaterial) return 0
    return grainNoiseEstimate(currentMaterial.grainSize, 5)
  }, [currentMaterial])

  // Surface loss
  const surfLoss = useMemo(() => surfaceConditionLoss(surfaceCondition), [surfaceCondition])

  // Handle material selection
  const handleMaterialSelect = (materialId: string) => {
    setSelectedMaterialId(materialId)
    const mat = getMaterialById(materialId)
    if (mat) {
      const vel = Math.round(
        velocityAtTemperature(mat.velocityLongitudinal, mat.velocityTempCoefficient, temperatureC),
      )
      const att = attenuationAtFrequency(
        mat.attenuationCoefficient,
        mat.attenuationRefFrequency,
        mat.attenuationFrequencyExponent,
        5,
      )
      updateMaterial({
        velocity: vel,
        attenuation: att,
        thickness: Math.max(mat.thicknessRange[0], Math.min(material.thickness, mat.thicknessRange[1])),
      })
    }
  }

  // Handle temperature change
  const handleTemperatureChange = (temp: number) => {
    setTemperatureC(temp)
    if (currentMaterial) {
      const vel = Math.round(
        velocityAtTemperature(currentMaterial.velocityLongitudinal, currentMaterial.velocityTempCoefficient, temp),
      )
      updateMaterial({ velocity: vel })
    }
  }

  // Handle couplant selection
  const handleCouplantSelect = (couplantId: string) => {
    setSelectedCouplantId(couplantId)
  }

  // Handle surface condition change
  const handleSurfaceChange = (condition: SurfaceCondition) => {
    setSurfaceCondition(condition)
  }

  // Category ordering for display
  const categoryOrder: MaterialCategory[] = [
    "carbon-steel",
    "stainless-steel",
    "aluminum",
    "titanium",
    "nickel-alloy",
    "copper-alloy",
    "cast-iron",
    "plastic",
    "composite",
  ]

  return (
    <div className="space-y-2">
      {/* Material Selection */}
      <CollapsiblePanel title="Material Properties" defaultOpen>
        <div className="space-y-4">
          {/* Material Type (grouped dropdown) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Material Type</Label>
              {currentMaterial && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button className="text-muted-foreground hover:text-foreground transition-colors">
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-[280px] p-3 space-y-1.5 text-left">
                    <p className="font-semibold text-xs">{currentMaterial.name}</p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
                      <span className="text-muted-foreground">V long.</span>
                      <span className="font-mono">{currentMaterial.velocityLongitudinal} m/s</span>
                      <span className="text-muted-foreground">V shear</span>
                      <span className="font-mono">{currentMaterial.velocityShear} m/s</span>
                      <span className="text-muted-foreground">Density</span>
                      <span className="font-mono">{currentMaterial.density} kg/m3</span>
                      <span className="text-muted-foreground">Z acoustic</span>
                      <span className="font-mono">{currentMaterial.acousticImpedance} MRayl</span>
                      <span className="text-muted-foreground">Atten. @ {currentMaterial.attenuationRefFrequency} MHz</span>
                      <span className="font-mono">{currentMaterial.attenuationCoefficient} dB/mm</span>
                      <span className="text-muted-foreground">Freq. exponent</span>
                      <span className="font-mono">{currentMaterial.attenuationFrequencyExponent}</span>
                      <span className="text-muted-foreground">Temp coeff.</span>
                      <span className="font-mono">{currentMaterial.velocityTempCoefficient} (m/s)/C</span>
                      <span className="text-muted-foreground">Grain size</span>
                      <span className="font-mono capitalize">{currentMaterial.grainSize}</span>
                      <span className="text-muted-foreground">Thickness range</span>
                      <span className="font-mono">{currentMaterial.thicknessRange[0]}-{currentMaterial.thicknessRange[1]} mm</span>
                    </div>
                    {currentMaterial.notes && (
                      <p className="text-[10px] text-muted-foreground italic pt-1 border-t border-border/50">
                        {currentMaterial.notes}
                      </p>
                    )}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <Select value={selectedMaterialId} onValueChange={handleMaterialSelect}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select material..." />
              </SelectTrigger>
              <SelectContent>
                {categoryOrder.map((category) => {
                  const materials = groupedMaterials[category]
                  if (!materials || materials.length === 0) return null
                  return (
                    <SelectGroup key={category}>
                      <SelectLabel className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {MATERIAL_CATEGORY_LABELS[category]}
                      </SelectLabel>
                      {materials.map((mat) => (
                        <SelectItem key={mat.id} value={mat.id} className="text-xs">
                          {mat.name} ({mat.velocityLongitudinal} m/s)
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Velocity (temperature-corrected, editable) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Velocity</Label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  value={material.velocity}
                  onChange={(e) => updateMaterial({ velocity: Number.parseFloat(e.target.value) || 0 })}
                  className="w-16 h-7 text-xs font-mono text-center"
                  step={10}
                />
                <span className="text-xs text-muted-foreground">m/s</span>
              </div>
            </div>
            {currentMaterial && temperatureC !== 20 && (
              <p className="text-[10px] text-muted-foreground">
                Adjusted from {currentMaterial.velocityLongitudinal} m/s at 20C
              </p>
            )}
          </div>

          {/* Temperature Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Thermometer className="h-3 w-3" />
                Temperature
              </Label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  value={temperatureC}
                  onChange={(e) => handleTemperatureChange(Number.parseFloat(e.target.value) || 20)}
                  className="w-14 h-7 text-xs font-mono text-center"
                  step={5}
                />
                <span className="text-xs text-muted-foreground">C</span>
              </div>
            </div>
            <Slider
              value={[temperatureC]}
              onValueChange={([v]) => handleTemperatureChange(v)}
              min={-20}
              max={300}
              step={5}
            />
          </div>

          {/* Grain size badge */}
          {currentMaterial && (
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Grain Structure</Label>
              <Badge
                variant={
                  currentMaterial.grainSize === "fine"
                    ? "secondary"
                    : currentMaterial.grainSize === "medium"
                      ? "outline"
                      : "destructive"
                }
                className="text-[10px] h-5"
              >
                {currentMaterial.grainSize === "fine"
                  ? "Fine grain"
                  : currentMaterial.grainSize === "medium"
                    ? "Medium grain"
                    : "Coarse grain"}
              </Badge>
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Thickness & Attenuation */}
      <CollapsiblePanel title="Nominal Thickness" defaultOpen>
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Thickness</Label>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  value={material.thickness}
                  onChange={(e) => updateMaterial({ thickness: Number.parseFloat(e.target.value) || 0 })}
                  className="w-14 h-7 text-xs font-mono text-center"
                  step={0.5}
                />
                <span className="text-xs text-muted-foreground">mm</span>
              </div>
            </div>
            <Slider
              value={[material.thickness]}
              onValueChange={([v]) => updateMaterial({ thickness: v })}
              min={currentMaterial ? currentMaterial.thicknessRange[0] : 1}
              max={currentMaterial ? currentMaterial.thicknessRange[1] : 200}
              step={0.5}
            />
            {currentMaterial && (
              <p className="text-[10px] text-muted-foreground">
                Typical range: {currentMaterial.thicknessRange[0]}-{currentMaterial.thicknessRange[1]} mm
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">Attenuation</Label>
              <span className="text-xs font-mono">{material.attenuation.toFixed(3)} dB/mm</span>
            </div>
            <Slider
              value={[material.attenuation]}
              onValueChange={([v]) => updateMaterial({ attenuation: v })}
              min={0.001}
              max={1.5}
              step={0.001}
            />
            {currentMaterial && (
              <p className="text-[10px] text-muted-foreground">
                Ref: {currentMaterial.attenuationCoefficient} dB/mm @ {currentMaterial.attenuationRefFrequency} MHz (exponent {currentMaterial.attenuationFrequencyExponent})
              </p>
            )}
          </div>
        </div>
      </CollapsiblePanel>

      {/* Couplant Selection */}
      <CollapsiblePanel title="Couplant">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Droplets className="h-3 w-3" />
                Couplant Type
              </Label>
              {currentCouplant && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button className="text-muted-foreground hover:text-foreground transition-colors">
                      <Info className="h-3.5 w-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-[250px] p-3 space-y-1.5 text-left">
                    <p className="font-semibold text-xs">{currentCouplant.name}</p>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
                      <span className="text-muted-foreground">Velocity</span>
                      <span className="font-mono">{currentCouplant.velocityLongitudinal} m/s</span>
                      <span className="text-muted-foreground">Z acoustic</span>
                      <span className="font-mono">{currentCouplant.acousticImpedance} MRayl</span>
                      <span className="text-muted-foreground">Density</span>
                      <span className="font-mono">{currentCouplant.density} kg/m3</span>
                      <span className="text-muted-foreground">Viscosity</span>
                      <span className="font-mono">{currentCouplant.viscosity} cP</span>
                      <span className="text-muted-foreground">Max temp</span>
                      <span className="font-mono">{currentCouplant.maxTemperature} C</span>
                    </div>
                    {currentCouplant.notes && (
                      <p className="text-[10px] text-muted-foreground italic pt-1 border-t border-border/50">
                        {currentCouplant.notes}
                      </p>
                    )}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
            <Select value={selectedCouplantId} onValueChange={handleCouplantSelect}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Select couplant..." />
              </SelectTrigger>
              <SelectContent>
                {COUPLANTS_DB.map((coup) => (
                  <SelectItem key={coup.id} value={coup.id} className="text-xs">
                    {coup.name} (Z={coup.acousticImpedance} MRayl)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Couplant performance indicators */}
          {currentCouplant && currentMaterial && (
            <div className="space-y-1.5 bg-secondary/30 rounded-md p-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Coupling loss (round-trip)</span>
                <span className="text-[10px] font-mono">{couplantLoss.toFixed(1)} dB</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Impedance match quality</span>
                <span className="text-[10px] font-mono">{matchQuality.toFixed(0)}%</span>
              </div>
            </div>
          )}
        </div>
      </CollapsiblePanel>

      {/* Surface Condition */}
      <CollapsiblePanel title="Surface Condition">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground flex items-center gap-1">
              <Layers className="h-3 w-3" />
              Condition
            </Label>
            <Select
              value={surfaceCondition}
              onValueChange={(v) => handleSurfaceChange(v as SurfaceCondition)}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(SURFACE_CONDITION_LABELS) as [SurfaceCondition, string][]).map(
                  ([key, label]) => (
                    <SelectItem key={key} value={key} className="text-xs">
                      {label}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Surface condition effect summary */}
          <div className="space-y-1.5 bg-secondary/30 rounded-md p-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-muted-foreground">Surface loss (one-way)</span>
              <span className="text-[10px] font-mono">{surfLoss.toFixed(1)} dB</span>
            </div>
            {currentMaterial && (
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-muted-foreground">Est. grain noise @ 5 MHz</span>
                <span className="text-[10px] font-mono">{(noiseEstimate * 100).toFixed(1)}%</span>
              </div>
            )}
          </div>
        </div>
      </CollapsiblePanel>
    </div>
  )
}
