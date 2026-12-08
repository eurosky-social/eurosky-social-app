import {posthog} from '#/analytics/posthog'
import {Features, features, toFlagKey} from './index'

it('keeps ordinary functionality available without privileged targeting', () => {
  expect(features.enabled(Features.GroupChatsDisable)).toBe(false)
  expect(features.enabled(Features.LiveNowBetaDisable)).toBe(false)
  expect(features.enabled(Features.ImportContactsOnboardingDisable)).toBe(false)
  expect(features.enabled(Features.ImportContactsSettingsDisable)).toBe(false)
  expect(features.enabled(Features.IsBskyTeam)).toBe(false)
  expect(features.enabled(Features.DebugFeedContext)).toBe(false)
})

it.each([
  Features.ComposerLanguageDetectionEnable,
  Features.PostGalleryEmbedEnable,
  Features.PostFeedKnownLikersEnable,
  Features.PostThreadKnownLikersEnable,
  Features.FollowSortEnable,
  Features.FollowingV2Enable,
  Features.OnboardingInterestsRequiredEnable,
  Features.ModerationInboxEnable,
  Features.AtmosphereScreenEnable,
  Features.ShareDestinationsEnable,
  Features.PostViewCountsEnable,
  Features.WebListVirtualizationEnable,
])('keeps the experimental feature %s disabled', feature => {
  expect(features.enabled(feature)).toBe(false)
})

it('retains general-user configuration values', () => {
  expect(features.getValue(Features.StarterPacksConfig, {limit: 1})).toEqual({
    limit: 150,
  })
  expect(features.getValue(Features.TrendingDiscoverValues, {})).toEqual({
    topics: 5,
    accounts: 15,
    videos: 30,
  })
  expect(features.getValue(Features.TrendingExploreTopicsCountValue, 1)).toBe(
    10,
  )
})

it('does not treat configuration objects or numbers as enabled flags', () => {
  expect(features.enabled(Features.StarterPacksConfig)).toBe(false)
  expect(features.enabled(Features.TrendingExploreTopicsCountValue)).toBe(false)
})

it('fails closed for unknown and inherited keys, preserving value fallbacks', () => {
  for (const key of ['unknown:enable', 'aa-test', 'constructor', 'toString']) {
    expect(features.enabled(key as Features)).toBe(false)
    const fallback = {limit: 3}
    expect(features.getValue(key as Features, fallback)).toBe(fallback)
  }
})

it('loads synchronously without fetching or exposing lifecycle and targeting APIs', () => {
  const fetch = jest.spyOn(global, 'fetch')
  try {
    jest.isolateModules(() => {
      const local = require('./index') as typeof import('./index')
      for (const feature of Object.values(Features)) {
        local.features.enabled(feature)
        local.features.getValue(feature, null)
      }
      expect(local).not.toHaveProperty('init')
      expect(local).not.toHaveProperty('refresh')
      expect(local.features).not.toHaveProperty('setAttributes')
      expect(local.features).not.toHaveProperty('setFeatures')
    })
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    fetch.mockRestore()
  }
})

describe('PostHog flags', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('maps feature keys to PostHog flag keys', () => {
    expect(toFlagKey(Features.ModerationInboxEnable)).toBe(
      'moderation_inbox-enable',
    )
    expect(toFlagKey(Features.IsBskyTeam)).toBe('is_bsky_team')
  })

  it('lets an existing flag override the checked-in policy', () => {
    const getFlag = jest.spyOn(posthog, 'getFlag')
    getFlag.mockImplementation(key =>
      key === 'moderation_inbox-enable' ? 'test-variant' : undefined,
    )
    expect(features.enabled(Features.ModerationInboxEnable)).toBe(true)
    expect(features.enabled(Features.FollowSortEnable)).toBe(false)

    getFlag.mockReturnValue(false)
    expect(features.enabled(Features.ModerationInboxEnable)).toBe(false)
  })

  it('uses a flag payload as a value, and the checked-in one without it', () => {
    jest
      .spyOn(posthog, 'getFlagPayload')
      .mockImplementation(key =>
        key === 'starter_packs-config' ? {limit: 50} : undefined,
      )
    expect(features.getValue(Features.StarterPacksConfig, {limit: 1})).toEqual({
      limit: 50,
    })
    expect(features.getValue(Features.TrendingExploreTopicsCountValue, 1)).toBe(
      10,
    )
  })
})
