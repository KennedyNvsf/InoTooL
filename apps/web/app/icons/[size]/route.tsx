import { ImageResponse } from 'next/og'

import { APP_ICON_SIZES, AppIcon, type AppIconSize } from '@/features/pwa/app-icon'

/** PNG app icons for the manifest and iOS, rendered once at build time. */
export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return APP_ICON_SIZES.map((size) => ({ size }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = (await params) as { size: AppIconSize }
  const maskable = size.endsWith('-maskable')
  const pixels = Number.parseInt(size, 10)
  return new ImageResponse(<AppIcon size={pixels} maskable={maskable} />, {
    width: pixels,
    height: pixels,
  })
}
