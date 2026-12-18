import {type GestureResponderEvent} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {getHomeNavigationAction} from '#/lib/routes/navigation'
import {type NavigationProp} from '#/lib/routes/types'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowLeft_Stroke2_Corner0_Rounded as ArrowLeft} from '#/components/icons/Arrow'
import {Link} from '#/components/Link'

/**
 * The way back from a news page one level down: a small secondary button
 * with an arrow, in the page column like everything else on the page.
 *
 * With `to`, it opens the page above and names it (“Publications”). Without,
 * it goes back to wherever the reader came from and says “Back”, for pages
 * reached from many places, such as a story or a video.
 */
export function BackButton({
  to,
  text,
  label,
  testID = 'newsBackButton',
}: {
  /** The page above. Leave out to go back in history. */
  to?: string
  /** What the button says. Defaults to “Back”. */
  text?: string
  /** What a screen reader says, such as “Back to Publications”. */
  label?: string
  testID?: string
}) {
  const {t: l} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const content = (
    <>
      <ButtonIcon icon={ArrowLeft} />
      <ButtonText>
        {text ?? l({message: 'Back', context: 'news page back button'})}
      </ButtonText>
    </>
  )

  if (to) {
    return (
      <Link
        testID={testID}
        to={to}
        label={label ?? l`Back`}
        color="secondary"
        size="small"
        style={{alignSelf: 'flex-start'}}>
        {content}
      </Link>
    )
  }

  const onPress = (evt: GestureResponderEvent) => {
    if (evt.defaultPrevented) return
    if (navigation.canGoBack()) {
      navigation.goBack()
    } else {
      navigation.dispatch(
        getHomeNavigationAction(navigation.getState(), 'navigate'),
      )
    }
  }
  return (
    <Button
      testID={testID}
      label={label ?? l`Go back`}
      color="secondary"
      size="small"
      onPress={onPress}
      style={{alignSelf: 'flex-start'}}>
      {content}
    </Button>
  )
}
