import { describe, expect, it, vi } from 'vitest'
import { playPreview } from './playback'

function setup() {
  const video = Object.assign(new EventTarget(), { muted: false, play: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) })
  const hint = Object.assign(new EventTarget(), { hidden: true })
  const run = (audible = true, current = () => true) => playPreview(video as unknown as HTMLVideoElement, hint as unknown as HTMLButtonElement, audible, current)
  return { video, hint, run }
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve() }
const blocked = () => Object.assign(new Error('blocked'), { name: 'NotAllowedError' })

describe('playPreview', () => {
  it('falls back to muted and enables sound through the hint', async () => {
    const { video, hint, run } = setup()
    video.play.mockRejectedValueOnce(blocked())
    run(); await flush()
    expect(video.muted).toBe(true)
    expect(video.play).toHaveBeenCalledTimes(2)
    expect(hint.hidden).toBe(false)
    hint.dispatchEvent(new Event('click')); await flush()
    expect(video.muted).toBe(false)
    expect(hint.hidden).toBe(true)
  })
  it('keeps muted playback without a sound hint', async () => {
    const { video, hint, run } = setup()
    video.play.mockRejectedValueOnce(blocked())
    run(false); await flush()
    expect(video.muted).toBe(true)
    expect(video.play).toHaveBeenCalledTimes(1)
    expect(hint.hidden).toBe(true)
  })
  it('ignores stale rejected promises', async () => {
    const { video, hint, run } = setup()
    let reject!: (e: Error) => void
    video.play.mockImplementationOnce(() => new Promise((_, no) => { reject = no }))
    run(); run(false); reject(blocked()); await flush()
    expect(video.play).toHaveBeenCalledTimes(2)
    expect(hint.hidden).toBe(true)
  })
  it('ignores callbacks when preview is no longer current', async () => {
    const { video, hint, run } = setup()
    let current = true
    video.play.mockRejectedValueOnce(blocked())
    run(true, () => current); current = false; await flush()
    expect(video.play).toHaveBeenCalledTimes(1)
    expect(hint.hidden).toBe(true)
  })
  it('hides the hint on volumechange and replaces click listeners', async () => {
    const { video, hint, run } = setup()
    video.play.mockRejectedValueOnce(blocked())
    run(); await flush()
    video.muted = false; video.dispatchEvent(new Event('volumechange'))
    expect(hint.hidden).toBe(true)
    video.play.mockRejectedValueOnce(blocked())
    run(); await flush()
    const count = video.play.mock.calls.length
    hint.dispatchEvent(new Event('click')); await flush()
    expect(video.play).toHaveBeenCalledTimes(count + 1)
  })
})
