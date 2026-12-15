import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {type NavigationProp} from '#/lib/routes/types'
import {shareUrl} from '#/lib/sharing'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {useSession} from '#/state/session'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {ArrowOutOfBoxModified_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/ArrowOutOfBox'
import {ChainLink_Stroke2_Corner0_Rounded as LinkIcon} from '#/components/icons/ChainLink'
import {Gift1_Stroke2_Corner0_Rounded as GiftIcon} from '#/components/icons/Gift1'
import {PinLocation_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/Pin'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {PlusLarge_Stroke2_Corner0_Rounded as AddIcon} from '#/components/icons/Plus'
import {SpeakerVolumeFull_Stroke2_Corner0_Rounded as SoundIcon} from '#/components/icons/SpeakerVolumeFull'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as LeaveIcon} from '#/components/icons/SquareArrowTopRight'
import {TimesLarge_Stroke2_Corner0_Rounded as RemoveIcon} from '#/components/icons/Times'
import {Text} from '#/components/Typography'
import {IS_NATIVE, IS_WEB} from '#/env'
import {
  type AppMini,
  hostedMiniHost,
  hostedMiniUrl,
  listedOfficialMinis,
  type OfficialMiniGlyph,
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
import {tileColumnWidth, TileListCard, useTileColumns} from './TileCatalogue'
import {WeatherGlyph} from './WeatherGlyph'

/**
 * The official minis in the Minis tab (`../official.ts`): the "mu official"
 * section, its cards, and the sheet a card opens.
 *
 * One that is a tile has the card and the info sheet of any other tile. The
 * rest are laid out like a tile, so that the section reads as part of the
 * same shelf, and differ where they have to: each is a website of ours or a
 * screen of this app, so there is nothing to install and nothing to put in
 * a post, and opening it leaves for a browser or for that screen.
 */

const GLYPHS: Record<OfficialMiniGlyph, typeof PinIcon> = {
  pin: PinIcon,
  gift: GiftIcon,
  sound: SoundIcon,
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
  return (
    <View style={[a.p_sm, {width}]}>
      <Button
        testID={`officialMiniCard-${mini.id}`}
        label={l`About ${name}`}
        onPress={onPreview}
        style={[a.flex_col, a.align_stretch, a.justify_start, a.gap_sm]}>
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
    /*
     * Always in the in-app browser, also for someone who has turned it off
     * for ordinary links: a hosted mini keeps its settings in that browser's
     * storage, so it has to be the same browser every time. The address goes
     * as it is written in the list, with nothing about the person added.
     */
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
    } else if (IS_NATIVE) {
      control.close(openHosted)
    } else {
      // A new tab has to be opened by the click itself, or it is blocked.
      openHosted()
      control.close()
    }
  }

  const share = () =>
    void shareUrl(mini.kind === 'hosted' ? mini.url : toShareUrl(mini.path))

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
            {IS_NATIVE ? (
              <Trans comment="Where a mini that is a website of ours lives and how it opens, e.g. Journeys runs at journeys.mu.social and opens in a browser inside mu.">
                {name} runs at {host} and opens in a browser inside mu.
              </Trans>
            ) : (
              <Trans comment="Where a mini that is a website of ours lives and how it opens, e.g. Journeys runs at journeys.mu.social and opens in a new tab.">
                {name} runs at {host} and opens in a new tab.
              </Trans>
            )}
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
              label={IS_WEB ? l`Copy the link to ${name}` : l`Share ${name}`}
              size="small"
              color="secondary"
              /*
               * On native the share sheet opens once this one has closed; on
               * the web the link is copied, and the sheet stays.
               */
              onPress={() => (IS_NATIVE ? control.close(share) : share())}>
              <ButtonIcon icon={IS_WEB ? LinkIcon : ShareIcon} />
              <ButtonText>
                {IS_WEB ? (
                  <Trans context="action: copy the link to a mini">
                    Copy link
                  </Trans>
                ) : (
                  <Trans context="action: share the link to a mini">
                    Share
                  </Trans>
                )}
              </ButtonText>
            </Button>
          </View>
        </View>
      </View>
      <Dialog.Close />
    </Dialog.ScrollableInner>
  )
}
