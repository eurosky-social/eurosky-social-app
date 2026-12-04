import {View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {Play_Filled_Corner0_Rounded as OpenIcon} from '#/components/icons/Play'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {usePostTile} from '../actions'
import {useTileAuthor} from '../author'
import {parseTileUri} from '../detect'
import {useTileRecordQuery} from '../installs'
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
  const {data: record, isLoading, isError} = useTileRecordQuery(uri)
  const author = useTileAuthor(uri)
  const postTile = usePostTile()
  const parsed = parseTileUri(uri)
  const manifest = record?.manifest
  const name = manifest?.name || manifest?.short_name || l`Mini`
  const screenshot = record
    ? tileScreenshotUrl(record.manifest, record.pds, record.did)
    : undefined
  const bytes = manifest ? tileTotalBytes(manifest) : undefined
  const megabytes = bytes ? bytes / (1024 * 1024) : undefined
  const size =
    megabytes === undefined
      ? undefined
      : megabytes >= 1
        ? i18n.number(megabytes, {maximumFractionDigits: 1})
        : i18n.number(megabytes, {maximumSignificantDigits: 1})

  const onOpen = () => {
    if (!parsed) return
    control.close(() => {
      navigation.navigate('TileApp', {
        name: author?.profile.handle ?? parsed.repo,
        rkey: parsed.rkey,
      })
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
            {size ? (
              <Text
                style={[
                  a.text_sm,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                <Trans comment="How much a mini weighs, e.g. 18.1 MB to download.">
                  {size} MB to download.
                </Trans>
              </Text>
            ) : null}
          </>
        )}

        {author && (
          <View style={[a.flex_row]}>
            <TileAuthorRow author={author} onPress={() => control.close()} />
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
          />
        </View>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}
