import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import clsx from 'clsx'
import { ApiError, api } from '../lib/api'
import { useApp } from '../lib/store'
import type { PlanPhoto } from '../lib/types'

const MAX_PHOTOS = 5
const MAX_BYTES = 8 * 1024 * 1024

export function PlanPhotoGallery({
  planId,
  photos,
  canManage,
  onChanged,
}: {
  planId: string
  photos: PlanPhoto[]
  /** Only the host may add or remove photos. */
  canManage: boolean
  onChanged: (photos: PlanPhoto[]) => void
}) {
  const { notify } = useApp()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [active, setActive] = useState(0)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)

  const current = photos[Math.min(active, photos.length - 1)]

  async function handleFiles(files: FileList | null) {
    const file = files?.[0]
    if (!file || busy) return
    if (file.size > MAX_BYTES) {
      notify('Photos must be 8 MB or smaller', 'error')
      return
    }
    setBusy(true)
    try {
      const photo = await api.uploadPlanPhoto(planId, file)
      const next = [...photos, photo]
      onChanged(next)
      setActive(next.length - 1)
      notify('Photo added')
    } catch (error) {
      notify(
        error instanceof ApiError || error instanceof Error
          ? error.message
          : 'Could not upload that photo',
        'error',
      )
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  async function remove(photo: PlanPhoto) {
    if (removing) return
    setRemoving(photo.id)
    try {
      await api.deletePlanPhoto(planId, photo.id)
      onChanged(photos.filter((item) => item.id !== photo.id))
      setActive(0)
      notify('Photo removed')
    } catch (error) {
      notify(
        error instanceof Error ? error.message : 'Could not remove that photo',
        'error',
      )
    } finally {
      setRemoving(null)
    }
  }

  if (photos.length === 0 && !canManage) return null

  return (
    <section className="card mt-4 overflow-hidden">
      <div className="flex items-center justify-between gap-3 p-5 pb-3">
        <div>
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
            Photos of the place
          </h2>
          <p className="mt-1 text-[11px] text-muted">
            {photos.length > 0
              ? `${photos.length} of ${MAX_PHOTOS} · see what you are joining`
              : 'Show people what the place looks like'}
          </p>
        </div>
        {photos.length > 0 ? (
          <span className="shrink-0 rounded-full border border-line bg-badge px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-wider text-muted">
            {photos.length}/{MAX_PHOTOS}
          </span>
        ) : null}
      </div>

      {current ? (
        <div className="relative aspect-[4/3] w-full bg-input">
          <img
            src={current.url}
            alt=""
            className="h-full w-full object-cover"
            draggable={false}
          />
          {canManage ? (
            <button
              type="button"
              onClick={() => void remove(current)}
              disabled={removing !== null}
              aria-label="Remove this photo"
              title="Remove this photo"
              className="press absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-danger disabled:opacity-50"
            >
              {removing === current.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
            </button>
          ) : null}
          {photos.length > 1 ? (
            <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1.5 bg-gradient-to-t from-black/45 to-transparent p-2.5">
              {photos.map((photo, index) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setActive(index)}
                  aria-label={`Photo ${index + 1}`}
                  aria-pressed={index === active}
                  className={clsx(
                    'h-1.5 rounded-full transition-all',
                    index === active ? 'w-6 bg-white' : 'w-1.5 bg-white/55',
                  )}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="p-4">
        <div className="flex flex-wrap gap-2">
          {photos.map((photo, index) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setActive(index)}
              aria-label={`Show photo ${index + 1}`}
              className={clsx(
                'press h-14 w-14 overflow-hidden rounded-xl border-2',
                index === active ? 'border-brand' : 'border-transparent opacity-75',
              )}
            >
              <img src={photo.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}

          {canManage && photos.length < MAX_PHOTOS ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="press grid h-14 w-14 place-items-center rounded-xl border-2 border-dashed border-line text-muted hover:border-brand/50 hover:text-brand disabled:opacity-50"
              aria-label="Add a photo"
              title="Add a photo"
            >
              {busy ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <ImagePlus className="h-5 w-5" />
              )}
            </button>
          ) : null}
        </div>

        {canManage ? (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => void handleFiles(event.target.files)}
            />
            <p className="mt-3 text-[10.5px] leading-relaxed text-muted">
              JPG, PNG or WebP up to 8 MB. Show the trail, entrance or view — not the
              exact meeting point if you keep that private.
            </p>
          </>
        ) : null}
      </div>
    </section>
  )
}
