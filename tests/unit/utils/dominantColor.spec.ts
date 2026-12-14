import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function mockImages() {
  const loaded: string[] = []
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(value: string) {
        loaded.push(value)
        queueMicrotask(() => this.onload?.())
      }
    }
  )
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
    getImageData: () => ({ data: new Uint8ClampedArray([200, 60, 40, 255]) }),
  } as unknown as CanvasRenderingContext2D)
  return { loaded, drawImage }
}

describe('dominant cover color resources', () => {
  it('decodes and samples concurrent requests for the same cover only once', async () => {
    const { loaded, drawImage } = mockImages()
    const { getDominantColor } = await import('@/utils/dominantColor')
    const colors = await Promise.all([getDominantColor('shared'), getDominantColor('shared')])
    expect(colors[0]).not.toBeNull()
    expect(colors[0]).toEqual(colors[1])
    expect(loaded).toEqual(['shared'])
    expect(drawImage).toHaveBeenCalledTimes(1)
  })

  it('evicts only the least recently used color when the cache fills', async () => {
    const { loaded } = mockImages()
    const { getDominantColor } = await import('@/utils/dominantColor')
    for (let i = 0; i < 40; i++) await getDominantColor(String(i))
    await getDominantColor('0')
    await getDominantColor('40')
    await getDominantColor('0')
    expect(loaded.filter((src) => src === '0')).toHaveLength(1)
    await getDominantColor('1')
    expect(loaded.filter((src) => src === '1')).toHaveLength(2)
  })

  it('remembers unavailable canvas results without reloading the image', async () => {
    const { loaded } = mockImages()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const { getDominantColor } = await import('@/utils/dominantColor')
    expect(await getDominantColor('no-canvas')).toBeNull()
    expect(await getDominantColor('no-canvas')).toBeNull()
    expect(loaded).toEqual(['no-canvas'])
  })
})
