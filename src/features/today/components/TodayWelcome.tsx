import {type StyleProp, type ViewStyle} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {PageHeader} from '#/components/news/PageHeader'
import {type Edition} from '../edition'
import {ChangeTodayButton} from './ChangeTodayButton'

/**
 * The top of Today, on the shared news page header: the date and which
 * edition this is, then a greeting by name in place of the page name.
 * Calm and large, with plenty of room under it.
 */
export function TodayWelcome({
  name,
  edition,
  now,
  aside,
  welcome,
  updatedAt,
  onChangeToday,
  style,
}: {
  style?: StyleProp<ViewStyle>
  /** The reader's display name; the greeting stands alone without one. */
  name?: string
  edition: Edition
  now: Date
  /**
   * Beside the greeting on wider screens and under it on phones, such as
   * the weather.
   */
  aside?: React.ReactNode
  /**
   * On the first visit after onboarding: what Today is built from. The
   * greeting becomes a welcome that explains Today.
   */
  welcome?: string
  /** When the edition's stories last loaded. */
  updatedAt?: number
  /** Opens the reader's news preferences. */
  onChangeToday?: () => void
}) {
  const {t: l} = useLingui()
  const greeting =
    edition.dayPart === 'morning'
      ? name
        ? l`Good morning, ${name}`
        : l`Good morning`
      : edition.dayPart === 'afternoon'
        ? name
          ? l`Good afternoon, ${name}`
          : l`Good afternoon`
        : name
          ? l`Good evening, ${name}`
          : l`Good evening`
  const editionName =
    edition.kind === 'morning'
      ? l({message: 'Morning edition', context: 'Today page edition'})
      : l({message: 'Evening edition', context: 'Today page edition'})
  const headline = welcome
    ? name
      ? l`Welcome, ${name}`
      : l`Welcome`
    : greeting
  return (
    <PageHeader
      testID="todayWelcome"
      topSpace={false}
      style={style}
      title={headline}
      description={welcome}
      dateNote={editionName}
      updatedAt={updatedAt}
      now={now}
      action={
        onChangeToday ? <ChangeTodayButton onPress={onChangeToday} /> : null
      }
      aside={aside}
    />
  )
}
