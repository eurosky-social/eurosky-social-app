import {View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'
import {useQueryClient} from '@tanstack/react-query'

import {type NavigationProp} from '#/lib/routes/types'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Play_Filled_Corner0_Rounded as OpenIcon} from '#/components/icons/Play'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {IS_NATIVE} from '#/env'
import {usePostTile} from '../actions'
import {useTileAuthor} from '../author'
import {parseTileUri} from '../detect'
import {tileRecordQueryOptions, useTileRecordQuery} from '../installs'
import {tileAppAuthorName, tileUriFromAppRoute} from '../links'
import {tileScreenshotUrl, tileTotalBytes} from '../manifest'
import {TileActions} from './TileActions'
import {TileAuthorRow} from './TileAuthor'
import {TileIcon} from './TileIcon'

/**
 * A tile before it is played: its icon and name, a screenshot, the whole
 * description, how much there is to download, and who made it, with a
 * button to open it and the row of what else can be done with it
 * (`TileActions`). It is what a tile in a list of the Minis tab opens, so
 * that nothing is fetched or run on a tap that only meant to look, and what
 * the info button of an installed tile opens.
 */
export function TileInfoDialog({
  control,
  uri,
  canOpen = true,
}: {
  control: Dialog.DialogOuterProps['control']
  /** The tile's at-URI; undefined until there is one to show. */
  uri: string | undefined
  /** Whether to offer to open the tile; not on the page it is already open on. */
  canOpen?: boolean
}) {
  return (
    <Dialog.Outer control={control}>
      <Dialog.Handle />
      {uri ? <TileInfo key={uri} uri={uri} canOpen={canOpen} /> : null}
    </Dialog.Outer>
  )
}

function TileInfo({uri, canOpen}: {uri: string; canOpen: boolean}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const control = Dialog.useDialogContext()
  const navigation = useNavigation<NavigationProp>()
  const queryClient = useQueryClient()
  const {
    data: record,
    dataUpdatedAt,
    isLoading,
    isError,
  } = useTileRecordQuery(uri)
  const author = useTileAuthor(uri)
  const postTile = usePostTile()
  const parsed = parseTileUri(uri)
  const manifest = record?.manifest
  const name = manifest?.name || manifest?.short_name || l`Mini`
  const screenshot = record
    ? tileScreenshotUrl(record.manifest, record.pds, record.did)
    : undefined
  const bytes = manifest ? tileTotalBytes(manifest) : undefined
  // In megabytes from one up, and in whole kilobytes under that.
  const megabytes =
    bytes && bytes >= 1024 * 1024
      ? i18n.number(bytes / (1024 * 1024), {maximumFractionDigits: 1})
      : undefined
  const kilobytes =
    bytes && !megabytes
      ? i18n.number(Math.max(1, Math.round(bytes / 1024)))
      : undefined

  const onOpen = () => {
    if (!parsed) return
    const name = tileAppAuthorName({
      did: parsed.repo,
      handle: author?.profile.handle,
    })
    /*
     * The page asks for the record by the address it is opened at, which
     * names the author by handle. That is the record shown here, so it is
     * handed over, as old as it is, rather than read a second time.
     */
    if (record) {
      queryClient.setQueryData(
        tileRecordQueryOptions(tileUriFromAppRoute(name, parsed.rkey)).queryKey,
        record,
        {updatedAt: dataUpdatedAt},
      )
    }
    control.close(() => {
      navigation.navigate('TileApp', {name, rkey: parsed.rkey})
    })
  }

  const onPost = () => {
    control.close(() => void postTile(record?.ref.uri ?? uri))
  }

  return (
    <Dialog.ScrollableInner
      label={l`About ${name}`}
      style={web({maxWidth: 500})}>
      <View style={[a.gap_lg, a.w_full]}>
        <View style={[a.flex_row, a.align_center, a.gap_md]}>
          <TileIcon
            record={record}
            author={author}
            loading={isLoading}
            size={56}
          />
          <View style={[a.flex_1]}>
            <Text emoji style={[a.text_2xl, a.font_bold, a.leading_snug]}>
              {name}
            </Text>
          </View>
        </View>

        {isLoading ? (
          <View style={[a.py_xl, a.align_center]}>
            <Loader size="lg" />
          </View>
        ) : isError || !record ? (
          <Text
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
            <Trans>
              This mini can't be found any more. Its author may have removed it.
            </Trans>
          </Text>
        ) : (
          <>
            {screenshot && (
              <Image
                source={{uri: screenshot}}
                style={[
                  a.w_full,
                  a.aspect_card,
                  a.rounded_md,
                  a.border,
                  t.atoms.border_contrast_low,
                  t.atoms.bg_contrast_25,
                ]}
                contentFit="contain"
                accessibilityIgnoresInvertColors
                accessibilityLabel={l`Screenshot of ${name}`}
                accessibilityHint=""
              />
            )}
            {manifest?.description ? (
              <Text emoji selectable style={[a.text_md, a.leading_snug]}>
                {manifest.description}
              </Text>
            ) : null}
            {megabytes || kilobytes ? (
              <Text
                style={[
                  a.text_sm,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                {megabytes ? (
                  <Trans comment="How much a mini weighs, e.g. 18.1 MB to download.">
                    {megabytes} MB to download.
                  </Trans>
                ) : (
                  <Trans comment="How much a small mini weighs, e.g. 340 kB to download.">
                    {kilobytes} kB to download.
                  </Trans>
                )}
              </Text>
            ) : null}
          </>
        )}

        {author && (
          <View style={[a.flex_row]}>
            <TileAuthorRow
              author={author}
              closeSheet={then => control.close(then)}
            />
          </View>
        )}

        <View style={[a.gap_sm]}>
          {canOpen && record && (
            <Button
              testID="tileOpenBtn"
              label={l`Open ${name}`}
              size="large"
              color="primary"
              onPress={onOpen}>
              <ButtonIcon icon={OpenIcon} />
              <ButtonText>
                <Trans context="action: start playing a mini">Open</Trans>
              </ButtonText>
            </Button>
          )}
          <TileActions
            uri={record?.ref.uri ?? uri}
            name={name}
            handle={author?.profile.handle}
            available={!!record}
            onPost={onPost}
            /*
             * On native the share sheet opens once this one has closed; on
             * the web the link is copied, and the sheet stays.
             */
            onShare={IS_NATIVE ? share => control.close(share) : undefined}
          />
        </View>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}
