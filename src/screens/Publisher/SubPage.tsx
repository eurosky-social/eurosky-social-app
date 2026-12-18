import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {
  publicationHref,
  usePublication,
} from '#/features/publication/usePublication'
import {type Publisher} from '#/features/publishers/registry'
import {PageLoading, PublicationFrame, PublicationNotFound} from './Publication'

export type PublicationContext = ReturnType<typeof usePublication> & {
  publisher: Publisher
}

/**
 * One of a publication's sub-pages (About, its See all pages, a topic): the
 * shared page header with a link back to the publication's page, then the
 * page's own content.
 */
export function PublicationSubPage({
  publisherRef,
  title,
  description,
  testID,
  children,
}: {
  /** The route's `publisher`: a slug or DID. */
  publisherRef: string | undefined
  title: (publisher: Publisher) => string
  description?: (publisher: Publisher) => string | undefined
  testID: string
  children: (publication: PublicationContext) => React.ReactNode
}) {
  const {t: l} = useLingui()
  const publication = usePublication(publisherRef)
  const {publisher} = publication
  useSetTitle(publisher ? title(publisher) : l`Publication`)
  return (
    <PublicationFrame testID={testID}>
      {publisher ? (
        <>
          <PageHeader
            testID={`${testID}-header`}
            back={{
              to: publicationHref(publisher.id),
              label: l`Back to ${publisher.name}`,
              text: publisher.name,
            }}
            title={title(publisher)}
            description={description?.(publisher)}
          />
          {children({...publication, publisher})}
        </>
      ) : publication.pending ? (
        <PageLoading />
      ) : (
        <PublicationNotFound />
      )}
    </PublicationFrame>
  )
}

/**
 * The foot of a list that pages: a spinner while the next page loads, else
 * Show more while there is one. Never loads by itself.
 */
export function ShowMore({
  hasMore,
  loading,
  onPress,
  label,
}: {
  hasMore: boolean
  loading: boolean
  onPress: () => void
  label: string
}) {
  if (loading) {
    return (
      <View style={[a.py_lg, a.align_center]}>
        <Loader size="lg" />
      </View>
    )
  }
  if (!hasMore) return null
  return (
    <View style={[a.align_center]}>
      <Button
        testID="publicationShowMore"
        label={label}
        color="secondary"
        size="large"
        onPress={onPress}>
        <ButtonText>
          <Trans>Show more</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}

/** A spinner where a page's list will be. */
export function ListLoading() {
  return (
    <View style={[a.py_2xl, a.align_center]}>
      <Loader size="lg" />
    </View>
  )
}
