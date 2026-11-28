import clsx from 'clsx'

/**
 * The single brand mark used across the whole app.
 *
 * Replace `public/logo.svg` with your own square artwork and every header,
 * splash screen, auth screen and browser-tab icon picks it up. The file is
 * painted with the active palette's brand colour, so it works in light, dark
 * and Friender themes without separate assets.
 */
export function BrandLogo({ className }: { className?: string }) {
  return <span aria-hidden="true" className={clsx('brand-mark block shrink-0', className)} />
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={clsx('flex items-center gap-2', className)}>
      <BrandLogo className="h-7 w-7" />
      <span className="text-[19px] font-extrabold tracking-tight text-ink">Friender</span>
    </div>
  )
}

export function WordmarkLarge() {
  return (
    <div className="flex items-center gap-3">
      <BrandLogo className="h-11 w-11" />
      <span className="text-4xl font-extrabold tracking-tight text-ink">Friender</span>
    </div>
  )
}
