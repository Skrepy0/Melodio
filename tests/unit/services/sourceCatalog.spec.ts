import { describe, expect, it } from 'vitest'

import { musicClientsConfig } from '@/config'
import {
  EMBEDDED_SOURCE_CAPABILITIES,
  addManualSource,
  cloneSearchSourceSnapshot,
  createSearchSourceSnapshot,
  isEmbeddedSourceExecutable,
  mergeSourceDefinitions,
  removeManualSource,
  updateManualSource,
  validateSourceDefinitions,
  type MusicSourceDefinition,
} from '@/services/search/sourceCatalog'

const source = (
  sourceId: string,
  name: string,
  displayName: MusicSourceDefinition['displayName']
): MusicSourceDefinition => ({
  sourceId,
  name,
  icon: '',
  displayName,
})

describe('source catalog', () => {
  it('normalizes valid definitions and keeps an empty icon valid', () => {
    expect(
      validateSourceDefinitions([
        {
          sourceId: ' Migu ',
          name: ' MiguMusicClient ',
          icon: '',
          displayName: {
            'zh-CN': ' 咪咕音乐 ',
            'en-US': ' Migu ',
          },
        },
      ])
    ).toEqual([source('Migu', 'MiguMusicClient', { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' })])
  })

  it('rejects missing fields and duplicate source names', () => {
    expect(() =>
      validateSourceDefinitions([
        {
          sourceId: '',
          name: 'MiguMusicClient',
          icon: '',
          displayName: { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' },
        },
      ])
    ).toThrow()

    expect(() =>
      validateSourceDefinitions([
        source('migu', 'SameMusicClient', { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' }),
        source('kuwo', 'SameMusicClient', { 'zh-CN': '酷我音乐', 'en-US': 'Kuwo' }),
      ])
    ).toThrow()
  })

  it('lets remote metadata win and restores manual entries after remote removal', () => {
    const manual = [
      source('migu', 'MiguMusicClient', { 'zh-CN': '手工咪咕', 'en-US': 'Manual Migu' }),
      source('kuwo', 'KuwoMusicClient', { 'zh-CN': '手工酷我', 'en-US': 'Manual Kuwo' }),
    ]
    const remote = [
      source('migu', 'MiguMusicClient', { 'zh-CN': '远程咪咕', 'en-US': 'Remote Migu' }),
    ]

    expect(mergeSourceDefinitions(remote, manual)).toEqual([remote[0], manual[1]])
    expect(mergeSourceDefinitions([], manual)).toEqual(manual)
  })

  it('validates both lists before merging so malformed remote data cannot partially apply', () => {
    const manual = [source('migu', 'MiguMusicClient', { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' })]

    expect(() =>
      mergeSourceDefinitions(
        [
          manual[0],
          {
            sourceId: 'bad',
            name: '',
            icon: '',
            displayName: { 'zh-CN': '坏源', 'en-US': 'Bad' },
          },
        ],
        manual
      )
    ).toThrow()
  })

  it('maps enabled source ids to provider names and clones the snapshot', () => {
    const input = [
      source('Migu', 'MiguMusicClient', { 'zh-CN': '咪咕音乐', 'en-US': 'Migu' }),
      source('kuwo', 'KuwoMusicClient', { 'zh-CN': '酷我音乐', 'en-US': 'Kuwo' }),
    ]
    const snapshot = createSearchSourceSnapshot('embedded', input, ['Migu', 'kuwo', 'missing'], 2)

    expect(snapshot).toMatchObject({
      mode: 'embedded',
      targetVersion: 2,
      sources: [{ sourceId: 'Migu', name: 'MiguMusicClient' }],
      enabledSourceIds: ['Migu'],
    })

    const officialSnapshot = createSearchSourceSnapshot('official', input, ['kuwo'])
    expect(officialSnapshot.sources).toEqual([{ sourceId: 'kuwo', name: 'KuwoMusicClient' }])

    // Official snapshots pass names through; request-time capability checks
    // belong to embedded mode only.
    const officialPassthrough = createSearchSourceSnapshot(
      'official',
      [source('FiveSing', 'FiveSingMusicClient', { 'zh-CN': '5sing', 'en-US': '5sing' })],
      ['FiveSing']
    )
    expect(officialPassthrough.sources).toEqual([
      { sourceId: 'FiveSing', name: 'FiveSingMusicClient' },
    ])
    expect(officialPassthrough.enabledSourceIds).toEqual(['FiveSing'])

    input[0].name = 'ChangedMusicClient'
    const clone = cloneSearchSourceSnapshot(snapshot)
    expect(clone.sources).toEqual([{ sourceId: 'Migu', name: 'MiguMusicClient' }])
    expect(() => {
      ;(clone.sources as Array<{ sourceId: string; name: string }>)[0].name = 'Mutated'
    }).toThrow()
  })

  it('makes every configured embedded source executable in snapshots', () => {
    expect(musicClientsConfig.FiveSing).toMatchObject({
      name: 'FiveSingMusicClient',
      displayName: { 'zh-CN': '5sing', 'en-US': '5sing' },
    })
    const configuredIds = Object.keys(musicClientsConfig)
    expect(Object.keys(EMBEDDED_SOURCE_CAPABILITIES).sort()).toEqual([...configuredIds].sort())
    expect(EMBEDDED_SOURCE_CAPABILITIES.Migu.status).toBe('verified-media')
    expect(EMBEDDED_SOURCE_CAPABILITIES.FiveSing.status).toBe('verified-media')
    for (const sourceId of configuredIds) {
      expect(isEmbeddedSourceExecutable(sourceId)).toBe(true)
      if (sourceId !== 'Migu' && sourceId !== 'FiveSing') {
        expect(EMBEDDED_SOURCE_CAPABILITIES[sourceId].status).toBe('adapted')
      }
    }

    const input = configuredIds.map((sourceId) =>
      source(sourceId, musicClientsConfig[sourceId as keyof typeof musicClientsConfig].name, {
        'zh-CN': sourceId,
        'en-US': sourceId,
      })
    )

    const snapshot = createSearchSourceSnapshot('embedded', input, ['FiveSing', 'Kuwo', 'Zhuolin'])

    expect(snapshot.sources).toEqual([
      { sourceId: 'Kuwo', name: 'KuwoMusicClient' },
      { sourceId: 'FiveSing', name: 'FiveSingMusicClient' },
      { sourceId: 'Zhuolin', name: 'ZhuolinMusicClient' },
    ])
    expect(snapshot.enabledSourceIds).toEqual(['FiveSing', 'Kuwo', 'Zhuolin'])
  })

  it('adds and removes metadata-only manual sources with normalization', () => {
    const manual = addManualSource([], {
      sourceId: ' custom ',
      name: ' CustomMusicClient ',
      icon: '',
      displayName: { 'zh-CN': ' 自定义源 ', 'en-US': ' Custom source ' },
    })

    expect(manual).toEqual([
      source('custom', 'CustomMusicClient', {
        'zh-CN': '自定义源',
        'en-US': 'Custom source',
      }),
    ])
    expect(removeManualSource(manual, 'custom')).toEqual([])
  })

  it('rejects duplicate manual metadata and unsafe control characters', () => {
    const existing = [
      source('custom', 'CustomMusicClient', { 'zh-CN': '自定义源', 'en-US': 'Custom' }),
    ]

    expect(() =>
      addManualSource(
        existing,
        source('other', 'CustomMusicClient', { 'zh-CN': '其他', 'en-US': 'Other' })
      )
    ).toThrow('Duplicate music source name')

    expect(() =>
      addManualSource([], source('bad\nid', 'BadMusicClient', { 'zh-CN': '坏源', 'en-US': 'Bad' }))
    ).toThrow('control character')
  })

  it('treats a sourceId edit as a new manual source without migrating enabled ids', () => {
    const existing = [source('old', 'OldMusicClient', { 'zh-CN': '旧源', 'en-US': 'Old' })]
    const updated = updateManualSource(existing, 'old', {
      sourceId: 'new',
      name: 'NewMusicClient',
      icon: '',
      displayName: { 'zh-CN': '新源', 'en-US': 'New' },
    })

    expect(updated).toEqual([source('new', 'NewMusicClient', { 'zh-CN': '新源', 'en-US': 'New' })])
    expect(existing[0].sourceId).toBe('old')
  })
})
