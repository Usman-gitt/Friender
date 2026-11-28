import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import { Avatar, type AvatarUser } from './Avatar'
import { Button } from './ui'
import { useApp } from '../lib/store'

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

/** Pick an image from the device. No preset avatars are offered. */
export function AvatarUpload({
  user,
  onSelect,
  onRemove,
  busy = false,
  large = false,
}: {
  user: AvatarUser
  onSelect: (file: File) => void
  onRemove?: () => void
  busy?: boolean
  large?: boolean
}) {
  const { notify } = useApp()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!ACCEPTED.includes(file.type)) {
      notify('Choose a JPG, PNG, GIF or WebP image.', 'error')
      return
    }
    if (file.size > MAX_BYTES) {
      notify('Profile photos must be 5 MB or smaller.', 'error')
      return
    }
    setPreview(URL.createObjectURL(file))
    onSelect(file)
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Avatar user={preview ? { ...user, avatarUrl: preview } : user} size={large ? 'lg' : 'md'} />
      <div className="min-w-0">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          onChange={choose}
          className="hidden"
          aria-label="Upload profile photo"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
            {user.avatarUrl || preview ? 'Change photo' : 'Upload photo'}
          </Button>
          {onRemove && (user.avatarUrl || preview) ? (
            <button
              type="button"
              onClick={() => {
                setPreview(null)
                onRemove()
              }}
              disabled={busy}
              className="press inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-danger disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          ) : null}
        </div>
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-disabled">
          JPG, PNG, GIF or WebP · up to 5 MB. Only your own photo is shown to others.
        </p>
      </div>
    </div>
  )
}
