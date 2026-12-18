import { describe, expect, it } from 'vitest'

import { normalizeSourceDiscoveryResponse } from '@/services/search/sourceDiscovery'

describe('source discovery', () => {
  it('normalizes a valid remote source envelope', () => {
    expect(
      normalizeSourceDiscoveryResponse({
        sources: [
          {
            sourceId: ' Migu ',
            name: ' MiguMusicClient ',
            icon: '',
            displayName: {
              'zh-CN': ' 咪咕音乐 ',
              'en-US': ' Migu ',
            },
          },
        ],
      })
    ).toEqual([
      {
        sourceId: 'Migu',
        name: 'MiguMusicClient',
        icon: '',
        displayName: { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' },
      },
    ])
  })

  it('accepts an explicit empty remote catalog', () => {
    expect(normalizeSourceDiscoveryResponse({ sources: [] })).toEqual([])
  })

  it('rejects malformed envelopes without partially applying entries', () => {
    expect(() =>
      normalizeSourceDiscoveryResponse({
        sources: [
          {
            sourceId: 'Migu',
            name: 'MiguMusicClient',
            icon: '',
            displayName: { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' },
          },
          {
            sourceId: 'bad',
            name: '',
            icon: '',
            displayName: { 'zh-CN': '坏源', 'en-US': 'Bad' },
          },
        ],
      })
    ).toThrow('Invalid music source name')

    expect(() => normalizeSourceDiscoveryResponse(null)).toThrow(
      'Invalid source discovery response'
    )
  })
})
