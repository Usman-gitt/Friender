import clsx from 'clsx'

/**
 * The single brand mark used across the whole app.
 *
 * Replace `public/logo.svg` with your own square artwork (SVG is recommended,
 * but a PNG works too if you update the `src` below). Every header, splash
 * screen, auth screen, and the browser-tab icon reads from that one file.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <img
      src="/logo.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      className={clsx('shrink-0 select-none object-contain', className)}
    />
  )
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
