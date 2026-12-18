import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'
import {AccountRow, Monogram} from '../components/AccountRow'
import {CellGrid} from '../components/CellGrid'
import {type StepProps, StepShell} from '../components/StepShell'
import {topicByCode} from '../data/topics'
import {suggestFollows} from '../logic/follows'
import {placeById, placeFlag, placeName} from '../logic/places'
import {CONFIRM_BELOW, labelLanguage, NUDGE_TARGET} from '../logic/selection'
import {dispatchOnboarding, useOnboardingState} from '../state'
import {type SuggestionGroup, type TopicCode} from '../types'

/**
 * Step 5: publishers and creators to follow, grouped by the reader's topics
 * and places. Accounts they already follow on Mu Social are acknowledged and
 * counted. Nothing starts followed.
 */
export function FollowsStep({onBack, onContinue, devControls}: StepProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile, gtTablet} = useBreakpoints()
  const {selection, existingFollows} = useOnboardingState()
  const {alreadyFollowing, groups} = suggestFollows(selection, existingFollows)
  const count = selection.follows.length + existingFollows.length
  const german = labelLanguage(selection.appLanguage) === 'de'
  const brand = BRAND.name
  const followedCount = alreadyFollowing.length

  const groupTitle = (group: SuggestionGroup) => {
    if (group.kind === 'topic') {
      const topic = topicByCode(group.key as TopicCode)
      return topic ? (german ? topic.shortLabel.de : topic.shortLabel.en) : ''
    }
    const place = placeById(group.key)
    return place
      ? `${placeFlag(place)} ${l`Local to ${placeName(place, selection.appLanguage)}`}`
      : ''
  }

  return (
    <StepShell
      step="follows"
      title={l`Who do you want to hear from?`}
      subtitle={l`Follow ${NUDGE_TARGET} or more for a full Following feed. Follows are shared with your ${brand} Social account.`}
      header={
        <View style={[a.gap_md]}>
          <Text
            testID="followCounter"
            accessibilityLiveRegion="polite"
            style={[
              a.text_md,
              a.font_semi_bold,
              count >= NUDGE_TARGET
                ? {color: t.palette.positive_500}
                : t.atoms.text_contrast_high,
            ]}>
            {plural(count, {one: '# following', other: '# following'})}
          </Text>
          {alreadyFollowing.length > 0 && (
            <View
              testID="alreadyFollowing"
              style={[
                a.flex_row,
                a.align_center,
                a.gap_md,
                a.p_md,
                a.border,
                t.atoms.border_contrast_low,
                t.atoms.bg_contrast_25,
              ]}>
              <View style={[a.flex_row]}>
                {alreadyFollowing.slice(0, 5).map((account, i) => (
                  <View
                    key={account.did}
                    style={[
                      a.rounded_full,
                      {
                        marginLeft: i === 0 ? 0 : -10,
                        borderWidth: 2,
                        borderColor: t.palette.contrast_25,
                      },
                    ]}>
                    <Monogram name={account.displayName} size={32} />
                  </View>
                ))}
              </View>
              <Text style={[a.flex_1, a.text_sm, a.leading_snug]}>
                {plural(followedCount, {
                  one: `You already follow # of these on ${brand} Social`,
                  other: `You already follow # of these on ${brand} Social`,
                })}
              </Text>
            </View>
          )}
        </View>
      }
      count={count}
      confirmDescription={l`Following fewer than ${CONFIRM_BELOW} accounts leaves your Following feed quiet.`}
      continueLabel={l`Finish`}
      onBack={onBack}
      onContinue={onContinue}
      devControls={devControls}>
      {groups.map(group => {
        const unfollowed = group.accounts
          .filter(
            s => !s.following && !selection.follows.includes(s.account.did),
          )
          .map(s => s.account.did)
        return (
          <View key={group.id} style={[a.gap_xs]}>
            <View
              style={[a.flex_row, a.align_center, a.justify_between, a.gap_md]}>
              <Text
                accessibilityRole="header"
                style={[a.flex_1, a.text_lg, a.font_semi_bold]}>
                {groupTitle(group)}
              </Text>
              <Button
                testID={`followAll-${group.id}`}
                label={l`Follow all in ${groupTitle(group)}`}
                color="secondary"
                size="small"
                disabled={!unfollowed.length}
                onPress={() =>
                  dispatchOnboarding({type: 'followAll', dids: unfollowed})
                }>
                <ButtonText>
                  {unfollowed.length ? l`Follow all` : l`Following all`}
                </ButtonText>
              </Button>
            </View>
            <CellGrid
              items={group.accounts}
              columns={gtTablet ? 3 : gtMobile ? 2 : 1}
              renderItem={item => (
                <AccountRow
                  account={item.account}
                  reasons={item.reasons}
                  existing={item.following}
                  following={
                    item.following ||
                    selection.follows.includes(item.account.did)
                  }
                  hasFollows={count > 0}
                  selection={selection}
                  onToggle={() =>
                    dispatchOnboarding({
                      type: 'toggle',
                      field: 'follows',
                      value: item.account.did,
                    })
                  }
                />
              )}
            />
          </View>
        )
      })}
    </StepShell>
  )
}
