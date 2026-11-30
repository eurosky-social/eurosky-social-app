import {beforeEach, expect, jest, test} from '@jest/globals'

import {type LinkResolvers, resolveLink} from '#/lib/api/resolve'
import {type ComposerImage, type ImageMeta} from '#/state/gallery'
import {BRAND} from '#/config/brand'

const mockGetEventLinkCard = jest.fn<(...args: unknown[]) => Promise<unknown>>()
const mockDownloadAndResize =
  jest.fn<(...args: unknown[]) => Promise<ImageMeta | undefined>>()
const mockCreateComposerImage =
  jest.fn<(...args: unknown[]) => Promise<ComposerImage>>()

jest.mock('#/features/events/linkCard', () => ({
  getEventLinkCard: (...args: unknown[]) => mockGetEventLinkCard(...args),
}))
jest.mock('#/lib/media/manip', () => ({
  downloadAndResize: (...args: unknown[]) => mockDownloadAndResize(...args),
}))
jest.mock('#/state/gallery', () => ({
  createComposerImage: (...args: unknown[]) => mockCreateComposerImage(...args),
}))
jest.mock('#/logger/sentry/lib', () => ({
  Sentry: {
    startInactiveSpan: () => ({setAttribute: () => {}, end: () => {}}),
    withActiveSpan: (_span: unknown, callback: () => unknown) => callback(),
  },
}))

const eventUrl = `https://${BRAND.web.hosts[0]}/events/alice.test/3kxyz`
const appviewClient = {}
const thumbnail: ComposerImage = {
  alt: '',
  source: {
    id: 'image-id',
    path: 'resized.jpg',
    width: 640,
    height: 360,
    mime: 'image/jpeg',
  },
}

beforeEach(() => {
  jest.clearAllMocks()
  mockDownloadAndResize.mockResolvedValue(thumbnail.source)
  mockCreateComposerImage.mockResolvedValue(thumbnail)
})

test('a link to one of our event pages gets the event’s card', async () => {
  mockGetEventLinkCard.mockResolvedValue({
    title: 'Meetup',
    description: 'Come along',
    image: 'https://cdn.example/img.jpg',
  })

  const result = await resolveLink(
    {appviewClient} as unknown as LinkResolvers,
    eventUrl,
  )

  expect(mockGetEventLinkCard).toHaveBeenCalledWith(appviewClient, {
    actor: 'alice.test',
    rkey: '3kxyz',
    isBrandLink: true,
  })
  expect(result).toEqual({
    type: 'external',
    uri: eventUrl,
    title: 'Meetup',
    description: 'Come along',
    thumb: thumbnail,
  })
})

test('falls back to an ordinary card when the event can’t be loaded', async () => {
  mockGetEventLinkCard.mockRejectedValue(new Error('offline'))
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify({error: 'nope'})))
  jest.spyOn(console, 'error').mockImplementation(() => {})

  const result = await resolveLink(
    {appviewClient} as unknown as LinkResolvers,
    eventUrl,
  )

  expect(result).toMatchObject({type: 'external', uri: eventUrl, title: ''})
  fetchMock.mockRestore()
})
