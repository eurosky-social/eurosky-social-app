import {type CustomEmbedHandler} from '#/features/customEmbeds/types'
import {parseEventUrl} from '#/features/events/links'
import {AtmoRsvpEmbed} from './AtmoRsvpEmbed'

export const atmoRsvpHandler: CustomEmbedHandler = {
  id: 'atmoRsvp',
  match: view => parseEventUrl(view.uri) !== undefined,
  Component: AtmoRsvpEmbed,
}
