import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {type NavigationProp} from '#/lib/routes/types'
import {shareUrl} from '#/lib/sharing'
import {useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {ChainLink_Stroke2_Corner0_Rounded as LinkIcon} from '#/components/icons/ChainLink'
import {Gift1_Stroke2_Corner0_Rounded as GiftIcon} from '#/components/icons/Gift1'
import {PinLocation_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/Pin'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {PlusLarge_Stroke2_Corner0_Rounded as AddIcon} from '#/components/icons/Plus'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as LeaveIcon} from '#/components/icons/SquareArrowTopRight'
import {TimesLarge_Stroke2_Corner0_Rounded as RemoveIcon} from '#/components/icons/Times'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'
import {useTileRecordQuery} from '../installs'
import {
  type AppMini,
  hostedMiniHost,
  hostedMiniUrl,
  listedOfficialMinis,
  type OfficialMiniGlyph,
  officialMiniShareUrl,
  officialTileUri,
  type TileMini,
} from '../official'
import {
  addOfficialMini,
  officialPinKey,
  removeOfficialMini,
  useAddedOfficialMinis,
} from '../officialAdded'
import {PinMiniButton} from './PinMiniButton'
import {
  tileColumnWidth,
  TileListCard,
  useRaisedCard,
  useTileColumns,
} from './TileCatalogue'
import {TileIcon} from './TileIcon'
import {WeatherGlyph} from './WeatherGlyph'

/**
 * The official minis in the Minis tab (`../official.ts`): the "mu official"
 * section, its cards, and the sheet a card opens.
 *
 * One that is a tile has the card and the info sheet of any other tile. The
 * rest are laid out like a tile, so that the section reads as part of the
 * same shelf, and differ where they have to: each is a website of ours or a
 * screen of this app, so there is nothing to install and nothing to put in
 * a post, and opening it leaves for a new tab or for that screen. Those two
 * kinds are only in the experimental web build (`../official.ts`).
 */

const GLYPHS: Record<OfficialMiniGlyph, typeof PinIcon> = {
  pin: PinIcon,
  gift: GiftIcon,
  weather: WeatherGlyph,
}

/** The colour of a glyph on a mini's own colour. */
const GLYPH_COLOUR = '#fff'

/** An official mini's name, in the reader's language where it is a word. */
export function useOfficialMiniName(mini: AppMini | TileMini): string {
  const {i18n} = useLingui()
  return typeof mini.name === 'string' ? mini.name : i18n._(mini.name)
}

/** An official mini's icon, as an app icon: its glyph on its colour. */
export function OfficialMiniIcon({mini, size}: {mini: AppMini; size: number}) {
  const Glyph = GLYPHS[mini.glyph]
  return (
    <View
      style={[
        a.align_center,
        a.justify_center,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.22),
          backgroundColor: mini.colour,
        },
      ]}>
      <Glyph width={Math.round(size * 0.56)} fill={GLYPH_COLOUR} />
    </View>
  )
}

/**
 * The "mu official" section: the official minis as cards, under the heading
 * it is given. Nothing at all, heading included, when there are none to
 * show, which is the case in a build that switches none of them on.
 */
export function OfficialMinisSection({
  heading,
  onPreviewTile,
}: {
  heading: React.ReactNode
  /** Opens the info sheet of a tile, which the tab has one of for them all. */
  onPreviewTile: (uri: string) => void
}) {
  const minis = listedOfficialMinis()
  const columns = useTileColumns()
  const [previewed, setPreviewed] = useState<AppMini | undefined>()
  const preview = Dialog.useDialogControl()
  if (minis.length === 0) return null
  return (
    <View testID="officialMinis">
      {heading}
      <View style={[a.flex_row, a.flex_wrap, a.px_sm]}>
        {minis.map(mini =>
          mini.kind === 'tile' ? (
            <OfficialTileCard
              key={mini.id}
              mini={mini}
              width={tileColumnWidth(columns)}
              onPreview={onPreviewTile}
            />
          ) : (
            <OfficialMiniCard
              key={mini.id}
              mini={mini}
              width={tileColumnWidth(columns)}
              onPreview={() => {
                setPreviewed(mini)
                preview.open()
              }}
            />
          ),
        )}
      </View>
      <Dialog.Outer control={preview}>
        <Dialog.Handle />
        {previewed ? (
          <OfficialMiniInfo key={previewed.id} mini={previewed} />
        ) : null}
      </Dialog.Outer>
    </View>
  )
}

/** How many official minis the list shows before the rest are asked for. */
const LIST_LENGTH = 4

/**
 * EUROSKY: the official minis as a short list on a card, for the stage of
 * the experimental web build's tabbed shell, where it stands beside the
 * banner at the top of the Minis page. A row opens the mini's sheet, as its
 * card does; one that is a screen of this app also has a link straight to
 * it. Nothing at all when there are none to show.
 */
export function OfficialMinisList({
  onPreviewTile,
}: {
  /** Opens the info sheet of a tile, which the tab has one of for them all. */
  onPreviewTile: (uri: string) => void
}) {
  const {t: l} = useLingui()
  const minis = listedOfficialMinis()
  const raised = useRaisedCard()
  const [all, setAll] = useState(false)
  const [previewed, setPreviewed] = useState<AppMini | undefined>()
  const preview = Dialog.useDialogControl()
  if (minis.length === 0) return null
  const shown = all ? minis : minis.slice(0, LIST_LENGTH)
  return (
    <View testID="officialMinisList" style={[a.p_md, a.gap_2xs, raised]}>
      <Text style={[a.px_sm, a.pt_xs, a.pb_sm, a.text_lg, a.font_bold]}>
        <Trans context="heading: minis made and run by mu itself">
          mu official
        </Trans>
      </Text>
      {shown.map(mini =>
        mini.kind === 'tile' ? (
          <OfficialTileRow
            key={mini.id}
            mini={mini}
            onPreview={onPreviewTile}
          />
        ) : (
          <OfficialMiniRow
            key={mini.id}
            mini={mini}
            onPreview={() => {
              setPreviewed(mini)
              preview.open()
            }}
          />
        ),
      )}
      {shown.length < minis.length && (
        <View style={[a.px_sm, a.pt_sm, a.align_start]}>
          <Button
            testID="officialMinisListMoreBtn"
            label={l`Show all official minis`}
            size="small"
            color="secondary"
            onPress={() => setAll(true)}>
            <ButtonText>
              <Trans>Show more</Trans>
            </ButtonText>
          </Button>
        </View>
      )}
      <Dialog.Outer control={preview}>
        <Dialog.Handle />
        {previewed ? (
          <OfficialMiniInfo key={previewed.id} mini={previewed} />
        ) : null}
      </Dialog.Outer>
    </View>
  )
}

/** A row of the list: an icon, a name and a line under it, and room for a button. */
function ListRow({
  testID,
  icon,
  name,
  line,
  onPress,
  children,
}: {
  testID: string
  icon: React.ReactNode
  name: string
  line: string
  onPress: () => void
  children?: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <Button
        testID={testID}
        label={l`About ${name}`}
        onPress={onPress}
        style={[a.flex_1]}>
        {({hovered, pressed}) => (
          <View
            style={[
              a.flex_1,
              a.flex_row,
              a.align_center,
              a.gap_md,
              a.p_sm,
              a.rounded_md,
              (hovered || pressed) && t.atoms.bg_contrast_25,
            ]}>
            {icon}
            <View style={[a.flex_1]}>
              <Text
                numberOfLines={1}
                style={[a.text_sm, a.font_bold, a.leading_snug]}>
                {name}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  a.text_xs,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                {line}
              </Text>
            </View>
          </View>
        )}
      </Button>
      {children}
    </View>
  )
}

function OfficialMiniRow({
  mini,
  onPreview,
}: {
  mini: AppMini
  onPreview: () => void
}) {
  const {t: l, i18n} = useLingui()
  const name = useOfficialMiniName(mini)
  return (
    <ListRow
      testID={`officialMiniRow-${mini.id}`}
      icon={<OfficialMiniIcon mini={mini} size={40} />}
      name={name}
      line={i18n._(mini.description)}
      onPress={onPreview}>
      {mini.kind === 'screen' ? (
        <Link
          testID={`officialMiniRowOpen-${mini.id}`}
          to={mini.path}
          label={l`Open ${name}`}
          size="small"
          color="primary_subtle">
          <ButtonText>
            <Trans context="action: open a mini">Open</Trans>
          </ButtonText>
        </Link>
      ) : null}
    </ListRow>
  )
}

function OfficialTileRow({
  mini,
  onPreview,
}: {
  mini: TileMini
  onPreview: (uri: string) => void
}) {
  const {i18n} = useLingui()
  const name = useOfficialMiniName(mini)
  const uri = officialTileUri(mini)
  const {data: record, isLoading} = useTileRecordQuery(uri)
  if (!uri) return null
  return (
    <ListRow
      testID={`officialMiniRow-${mini.id}`}
      icon={<TileIcon record={record} loading={isLoading} size={40} />}
      name={name}
      line={i18n._(mini.description)}
      onPress={() => onPreview(uri)}
    />
  )
}

/** An official mini that is a tile: the card any tile has, with its install button. */
function OfficialTileCard({
  mini,
  width,
  onPreview,
}: {
  mini: TileMini
  width: `${number}%`
  onPreview: (uri: string) => void
}) {
  const {i18n} = useLingui()
  const title = useOfficialMiniName(mini)
  const uri = officialTileUri(mini)
  if (!uri) return null
  return (
    <TileListCard
      uri={uri}
      known={{title, description: i18n._(mini.description)}}
      width={width}
      onPreview={onPreview}
    />
  )
}

/**
 * An official mini as a card of the grid, in the shape of a tile's card
 * (`TileListCard`): its glyph on its colour, then the icon, the name and
 * where it lives (the host of a website, or mu itself), and two lines of
 * what it is. The card opens the sheet, as a tile's does.
 */
function OfficialMiniCard({
  mini,
  width,
  onPreview,
}: {
  mini: AppMini
  width: `${number}%`
  onPreview: () => void
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const name = useOfficialMiniName(mini)
  const Glyph = GLYPHS[mini.glyph]
  const raised = useRaisedCard()
  return (
    <View style={[a.p_sm, {width}]}>
      <Button
        testID={`officialMiniCard-${mini.id}`}
        label={l`About ${name}`}
        onPress={onPreview}
        style={[
          a.flex_col,
          a.align_stretch,
          a.justify_start,
          a.gap_sm,
          raised && [a.flex_1, a.p_md, raised],
        ]}>
        {({hovered, pressed}) => (
          <>
            <View
              style={[
                a.w_full,
                a.aspect_card,
                a.rounded_md,
                a.overflow_hidden,
                a.border,
                a.align_center,
                a.justify_center,
                hovered || pressed
                  ? t.atoms.border_contrast_high
                  : t.atoms.border_contrast_low,
                {backgroundColor: mini.colour},
              ]}>
              <Glyph width={64} fill={GLYPH_COLOUR} />
            </View>
            <View style={[a.flex_row, a.align_center, a.gap_sm]}>
              <OfficialMiniIcon mini={mini} size={36} />
              <View style={[a.flex_1]}>
                <Text
                  numberOfLines={1}
                  style={[a.text_sm, a.font_semi_bold, a.leading_snug]}>
                  {name}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    a.text_xs,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  {mini.kind === 'hosted' ? (
                    hostedMiniHost(mini)
                  ) : (
                    <Trans context="where a mini lives: it is a part of this app">
                      Built into mu
                    </Trans>
                  )}
                </Text>
              </View>
            </View>
            <Text
              numberOfLines={2}
              style={[
                a.text_xs,
                a.leading_snug,
                t.atoms.text_contrast_medium,
                // Two lines' worth, so that the cards of a row line up.
                {minHeight: 32},
              ]}>
              {i18n._(mini.description)}
            </Text>
          </>
        )}
      </Button>
    </View>
  )
}

/**
 * An official mini before it is opened: what it is and, for a website,
 * where it lives and how it opens, with the button that opens it and the
 * one that gives its link.
 */
function OfficialMiniInfo({mini}: {mini: AppMini}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const control = Dialog.useDialogContext()
  const navigation = useNavigation<NavigationProp>()
  const openLink = useOpenLink()
  const name = useOfficialMiniName(mini)
  const {hasSession} = useSession()
  const added = useAddedOfficialMinis().some(other => other.id === mini.id)
  const hosted = mini.kind === 'hosted'
  const host = hosted ? hostedMiniHost(mini) : undefined

  const openHosted = () => {
    // By its id, so that only an address in the list can be opened this way.
    const url = hostedMiniUrl(mini.id)
    if (!url) return
    // The address goes as it is written in the list, with nothing added.
    openLink(url, true)
  }

  const onOpen = () => {
    if (mini.kind === 'screen') {
      /*
       * The list names its screen as a plain word, so that it can hold a
       * screen this build's code does not have; one that is shown is one
       * the router knows (`listedOfficialMinis`).
       */
      const go = navigation.navigate as (screen: string) => void
      control.close(() => go(mini.screen))
    } else {
      // A new tab has to be opened by the click itself, or it is blocked.
      openHosted()
      control.close()
    }
  }

  const share = () => void shareUrl(officialMiniShareUrl(mini))

  return (
    <Dialog.ScrollableInner
      label={l`About ${name}`}
      style={web({maxWidth: 500})}>
      <View style={[a.gap_lg, a.w_full]}>
        <View style={[a.flex_row, a.align_center, a.gap_md]}>
          <OfficialMiniIcon mini={mini} size={56} />
          <View style={[a.flex_1]}>
            <Text style={[a.text_2xl, a.font_bold, a.leading_snug]}>
              {name}
            </Text>
          </View>
        </View>
        <Text selectable style={[a.text_md, a.leading_snug]}>
          {i18n._(mini.description)}
        </Text>
        {hosted ? (
          <Text
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            <Trans comment="Where a mini that is a website of ours lives and how it opens, e.g. Unpacked runs at unpacked.mu.social and opens in a new tab.">
              {name} runs at {host} and opens in a new tab.
            </Trans>
          </Text>
        ) : null}
        <View style={[a.gap_sm]}>
          <Button
            testID="officialMiniOpenBtn"
            label={l`Open ${name}`}
            size="large"
            color="primary"
            onPress={onOpen}>
            <ButtonIcon icon={hosted ? LeaveIcon : PlayIcon} />
            <ButtonText>
              <Trans context="action: open a mini that mu makes itself">
                Open
              </Trans>
            </ButtonText>
          </Button>
          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            {hasSession ? (
              <Button
                testID="officialMiniAddBtn"
                label={
                  added
                    ? l`Remove ${name} from your minis`
                    : l`Add ${name} to your minis`
                }
                size="small"
                color={added ? 'negative_subtle' : 'primary_subtle'}
                onPress={() =>
                  added ? removeOfficialMini(mini.id) : addOfficialMini(mini.id)
                }>
                <ButtonIcon icon={added ? RemoveIcon : AddIcon} />
                <ButtonText>
                  {added ? (
                    <Trans context="action: take a mini out of your own">
                      Remove
                    </Trans>
                  ) : (
                    <Trans context="action: put a mini among your own">
                      Add to your minis
                    </Trans>
                  )}
                </ButtonText>
              </Button>
            ) : null}
            <PinMiniButton pinKey={officialPinKey(mini.id)} name={name} />
            <Button
              testID="officialMiniCopyLinkBtn"
              label={l`Copy the link to ${name}`}
              size="small"
              color="secondary"
              // The link is copied, and the sheet stays.
              onPress={share}>
              <ButtonIcon icon={LinkIcon} />
              <ButtonText>
                <Trans context="action: copy the link to a mini">
                  Copy link
                </Trans>
              </ButtonText>
            </Button>
          </View>
        </View>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}
