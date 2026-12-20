const cleanups = new WeakMap<HTMLVideoElement, () => void>()
const hintCleanups = new WeakMap<HTMLButtonElement, () => void>()

export function playPreview(video: HTMLVideoElement, hint: HTMLButtonElement, audible: boolean, isCurrent: () => boolean): void {
  cleanups.get(video)?.()
  hintCleanups.get(hint)?.()
  let active = true
  const current = () => active && isCurrent()
  const cleanup = () => {
    active = false
    video.removeEventListener('volumechange', onVolume)
    hint.removeEventListener('click', onClick)
  }
  const onVolume = () => {
    if (current() && !video.muted) hint.hidden = true
  }
  const play = async () => { await video.play() }
  const onClick = () => {
    if (!current() || !audible) return
    video.muted = false
    void play().then(() => {
      if (current() && !video.muted) hint.hidden = true
    }).catch(() => {
      if (current()) { video.muted = true; hint.hidden = false }
    })
  }
  cleanups.set(video, cleanup)
  hintCleanups.set(hint, cleanup)
  hint.hidden = true
  video.muted = !audible
  video.addEventListener('volumechange', onVolume)
  hint.addEventListener('click', onClick)
  void play().catch(async (error: unknown) => {
    if (!current() || !audible || !(error instanceof Error) || error.name !== 'NotAllowedError') return
    video.muted = true
    hint.hidden = false
    try { await play() } catch { /* A later user gesture can retry playback. */ }
  })
}
