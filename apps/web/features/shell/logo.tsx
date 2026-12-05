import { Bolt } from 'lucide-react'

/**
 * Draft logo (Figma Logo / InoTooL 23:107): Lucide "bolt" and a Lato Bold wordmark, 24 px tall.
 * Replaced when the custom mark is approved. INOVAFIL's own brand never appears in the app.
 */
export function Logo() {
  return (
    <span className="flex h-6 shrink-0 items-center text-text-primary">
      {/* Figma draws the bolt in petrol (#1B3F48, text-brand) with a 2 px stroke, heavier than the
          1.67 px UI icons set in globals.css; the wordmark stays text-primary. */}
      <Bolt aria-hidden="true" className="size-6 [stroke-width:2px] text-text-brand" />
      <span className="font-logo text-[1rem] leading-none font-bold">InoTooL</span>
    </span>
  )
}
