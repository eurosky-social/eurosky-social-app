import {useEffect, useRef, useState} from 'react'
import {Pressable, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {cleanError} from '#/lib/strings/errors'
import {logger} from '#/logger'
import {usePetCompanion} from '#/state/preferences/pet-companion'
import {useSession} from '#/state/session'
import {setOAuthReturnPage} from '#/state/session/oauth-return'
import {oauthCreateAccountInNewTab} from '#/state/session/oauth-web-client'
import {useLoggedOutViewControls} from '#/state/shell/logged-out'
import {useCloseAllActiveElements} from '#/state/util'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Apps_Stroke2_Corner0_Rounded as AppsIcon} from '#/components/icons/Apps'
import {type Props as IconProps} from '#/components/icons/common'
import {FilterTimeline_Stroke2_Corner0_Rounded as FeedsIcon} from '#/components/icons/FilterTimeline'
import {Heart2_Stroke2_Corner0_Rounded as CompanionIcon} from '#/components/icons/Heart2'
import {Newspaper_Stroke2_Corner2_Rounded as NewsIcon} from '#/components/icons/Newspaper'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as NewTabIcon} from '#/components/icons/SquareArrowTopRight'
import {TimesLarge_Stroke2_Corner0_Rounded as CloseIcon} from '#/components/icons/TimesLarge'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'
import {IS_WEB} from '#/env'
import {PetSprite} from '#/features/petCompanion/PetSprite'
import {getSpecies, resolveVariant} from '#/features/petCompanion/registry'
import {device, useStorage} from '#/storage'

/** The companion's size in the card: its natural frame, so the pixels stay crisp. */
const COMPANION_SIZE = 64
/** How long a reaction that loops is held before the companion settles again. */
const REACTION_MS = 2600

/**
 * What someone who is not signed in sees beside a tile: an invitation, and
 * the only thing mu says to them about accounts while they are here. Landing
 * on a tile post opens no sign-in dialog and puts nothing in the way; the
 * tile plays, and this card sits under it for whoever gets curious.
 *
 * Both ways in come back to this page. Signing in happens in this tab and
 * returns here once done (`returnTo`, see oauth-return.ts). Making an account
 * happens in a new tab, on Eurosky, so the tile is still here and still
 * running for someone who changes their mind halfway; the new tab, once the
 * account exists, also ends up on this page, signed in.
 *
 * Renders nothing for someone who is signed in, or who has closed the card
 * before on this device.
 */
export function TileInvite({
  returnTo,
  style,
}: {
  /**
   * A piece of this page's path that no other page has (`/post/<rkey>`), so
   * that signing in from here, by this card or by any other button on the
   * page, returns to it.
   */
  returnTo: string
  style?: React.ComponentProps<typeof View>['style']
}) {
  const {hasSession} = useSession()
  const [dismissed, setDismissed] = useStorage(device, ['tileInviteDismissed'])

  useEffect(() => {
    if (hasSession) return
    /*
     * Not withdrawn when this unmounts: the sign-in view takes the page's
     * place while it is up, which is exactly when the request is read. It
     * lapses by itself on any other page.
     */
    setOAuthReturnPage(returnTo)
  }, [hasSession, returnTo])

  if (hasSession || dismissed) return null
  return <Invite style={style} onDismiss={() => setDismissed(true)} />
}

function Invite({
  style,
  onDismiss,
}: {
  style?: React.ComponentProps<typeof View>['style']
  onDismiss: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {requestSwitchToAccount} = useLoggedOutViewControls()
  const closeAllActiveElements = useCloseAllActiveElements()
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')
  const brand = BRAND.name

  const onPressLogIn = () => {
    closeAllActiveElements()
    requestSwitchToAccount({requestedAccount: 'none'})
  }

  const onPressGetAccount = () => {
    if (!IS_WEB) {
      // The apps have the sign-up screens built in.
      closeAllActiveElements()
      requestSwitchToAccount({requestedAccount: 'new'})
      return
    }
    if (opening) return
    setError('')
    setOpening(true)
    oauthCreateAccountInNewTab(l`Taking you to Eurosky…`)
      .catch((e: unknown) => {
        logger.warn('tiles: could not open sign-up', {message: String(e)})
        setError(cleanError(e))
      })
      .finally(() => setOpening(false))
  }

  return (
    <View
      testID="tileInvite"
      style={[
        a.rounded_md,
        a.border,
        a.p_md,
        a.gap_md,
        t.atoms.bg_contrast_25,
        t.atoms.border_contrast_low,
        style,
      ]}>
      <View style={[a.flex_row, a.align_center, a.gap_sm]}>
        <Companion />
        <View style={[a.flex_1, a.gap_2xs, {paddingRight: 28}]}>
          <Text style={[a.text_md, a.font_semi_bold, a.leading_snug]}>
            <Trans>Enjoying this mini-app?</Trans>
          </Text>
          <Text
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            <Trans>
              There's plenty more on {brand}, and tons of other great features!
            </Trans>
          </Text>
        </View>
      </View>

      <View style={[a.gap_xs]}>
        <Feature
          icon={AppsIcon}
          label={l`Mini-apps to install and keep at hand`}
        />
        <Feature
          icon={NewsIcon}
          label={l`The news, and the conversation around it`}
        />
        <Feature
          icon={FeedsIcon}
          label={l`Your feeds, your follows, your rules`}
        />
        <Feature
          icon={CompanionIcon}
          label={l`A companion like this one to keep you company`}
        />
      </View>

      <Text style={[a.text_sm, a.leading_snug]}>
        <Trans>
          If you have a Bluesky or Eurosky account, just log in. If you don't,
          get an account from Eurosky and come back here!
        </Trans>
      </Text>

      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        <Button
          testID="tileInviteLogInBtn"
          label={l`Log in`}
          size="small"
          color="secondary"
          onPress={onPressLogIn}>
          <ButtonText>
            <Trans>Log in</Trans>
          </ButtonText>
        </Button>
        <Button
          testID="tileInviteGetAccountBtn"
          label={
            IS_WEB
              ? l`Get an account from Eurosky, in a new tab`
              : l`Get an account from Eurosky`
          }
          size="small"
          color="primary"
          disabled={opening}
          onPress={onPressGetAccount}>
          <ButtonText>
            <Trans>Get a Eurosky account</Trans>
          </ButtonText>
          {IS_WEB && <ButtonIcon icon={NewTabIcon} />}
        </Button>
      </View>

      {error ? (
        <Text
          style={[a.text_sm, a.leading_snug, {color: t.palette.negative_500}]}>
          {error}
        </Text>
      ) : IS_WEB ? (
        <Text style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Eurosky opens in a new tab, so this page stays right where you left
            it.
          </Trans>
        </Text>
      ) : null}

      <Button
        testID="tileInviteDismissBtn"
        label={l`Hide this invitation`}
        size="tiny"
        shape="round"
        variant="ghost"
        color="secondary"
        style={[a.absolute, {top: 6, right: 6}]}
        onPress={onDismiss}>
        <ButtonIcon icon={CloseIcon} />
      </Button>
    </View>
  )
}

function Feature({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<IconProps>
  label: string
}) {
  const t = useTheme()
  return (
    <View style={[a.flex_row, a.align_center, a.gap_sm]}>
      <Icon size="sm" fill={t.palette.primary_500} />
      <Text style={[a.flex_1, a.text_sm, a.leading_snug]}>{label}</Text>
    </View>
  )
}

/**
 * The companion (the cat, unless this device has picked another), sitting in
 * the card. It does not wander here; pressing it gets one of its reactions.
 */
function Companion() {
  const {t: l} = useLingui()
  const {species: speciesId, variant} = usePetCompanion()
  const species = getSpecies(speciesId)
  const {idle, reactions} = species.behavior
  const [state, setState] = useState(idle)
  // Bumped so that the same reaction plays again when pressed twice.
  const [playToken, setPlayToken] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const onPet = () => {
    if (timer.current) clearTimeout(timer.current)
    // Each press gets the next reaction in turn.
    const reaction = reactions[playToken % reactions.length]
    setPlayToken(n => n + 1)
    setState(reaction)
    // A reaction that loops is held a moment; one that plays once says when it is over.
    if (species.loopStates.includes(reaction)) {
      timer.current = setTimeout(() => setState(idle), REACTION_MS)
    }
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={l`Pet the companion`}
      accessibilityHint={l`Plays a happy reaction`}
      onPress={onPet}
      style={[web({cursor: 'pointer'})]}>
      <PetSprite
        species={species}
        variant={resolveVariant(species, variant)}
        state={state}
        size={COMPANION_SIZE}
        playToken={playToken}
        onAnimationEnd={() => setState(idle)}
      />
    </Pressable>
  )
}
