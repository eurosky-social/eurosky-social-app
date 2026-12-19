import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useDebouncedValue} from '#/lib/hooks/useDebouncedValue'
import {cleanError} from '#/lib/strings/errors'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import * as Toggle from '#/components/forms/Toggle'
import {ArrowRight_Stroke2_Corner0_Rounded as ArrowRightIcon} from '#/components/icons/Arrow'
import {MagnifyingGlass_Stroke2_Corner0_Rounded as SearchIcon} from '#/components/icons/MagnifyingGlass'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {type AvailabilityResult, registrationPrice} from '../../api/partner'
import {useMarqueDomainSearchQuery, useMarquePricingQuery} from '../../queries'
import {parseSearch} from '../../search'
import {panelAdjacency, useFormatPrice} from '../util'

/** A domain picked from the search results, with the prices it was shown at. */
export type DomainSelection = {
  domain: string
  /** First-year price in whole US dollars, when Marque quoted one. */
  price?: number
  renewPrice?: number
}

export function SearchStep({
  search,
  onChangeSearch,
  selection,
  onSelect,
  onContinue,
}: {
  search: string
  onChangeSearch: (search: string) => void
  selection: DomainSelection | null
  onSelect: (selection: DomainSelection | null) => void
  onContinue: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const debouncedSearch = useDebouncedValue(search, 350)
  const pricing = useMarquePricingQuery()
  const results = useMarqueDomainSearchQuery({
    search: debouncedSearch,
    tlds: pricing.data?.tlds ?? [],
  })

  const {name, tld} = parseSearch(debouncedSearch)
  const checked = results.data?.pages.flatMap(page => page.results) ?? []
  const available = checked.filter(result => result.available && !result.error)
  const requested = tld ? `${name}${tld}` : undefined
  const isRequestedTaken = checked.some(
    result => result.domain === requested && !result.available,
  )
  const error = pricing.error ?? results.error
  const isSearching =
    !!name && !error && (pricing.isPending || results.isPending)

  return (
    <View style={[a.gap_lg]}>
      <View style={[a.gap_xs]}>
        <Text style={[a.text_2xl, a.font_bold, a.leading_tight]}>
          <Trans>Find your domain</Trans>
        </Text>
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Register a domain and use it as your handle. We’ll set up the DNS
            for you.
          </Trans>
        </Text>
      </View>

      <TextField.Root>
        <TextField.Icon icon={SearchIcon} />
        <Dialog.Input
          label={l`Search for a domain`}
          placeholder={l`alice or alice.com`}
          defaultValue={search}
          onChangeText={text => {
            onChangeSearch(text)
            onSelect(null)
          }}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="url"
          returnKeyType="search"
        />
      </TextField.Root>

      {error ? (
        <Admonition type="error">{cleanError(error)}</Admonition>
      ) : isSearching ? (
        <View style={[a.flex_row, a.align_center, a.gap_sm, a.py_md]}>
          <Loader size="md" />
          <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
            <Trans>Checking availability…</Trans>
          </Text>
        </View>
      ) : name && results.data ? (
        <View style={[a.gap_md]}>
          {isRequestedTaken && (
            <Admonition type="info">
              <Trans>{requested} is already taken.</Trans>
            </Admonition>
          )}
          {available.length > 0 ? (
            <Toggle.Group
              type="radio"
              label={l`Available domains`}
              values={selection ? [selection.domain] : []}
              onChange={([domain]) => {
                const result = available.find(r => r.domain === domain)
                onSelect(
                  result
                    ? {
                        domain: result.domain,
                        price: registrationPrice(result),
                        renewPrice: result.renewPrice,
                      }
                    : null,
                )
              }}>
              <Toggle.PanelGroup>
                {available.map((result, index) => (
                  <ResultRow
                    key={result.domain}
                    result={result}
                    adjacent={panelAdjacency(index, available.length)}
                  />
                ))}
              </Toggle.PanelGroup>
            </Toggle.Group>
          ) : (
            !results.hasNextPage && (
              <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
                <Trans>Nothing available for “{name}”. Try another name.</Trans>
              </Text>
            )
          )}
          {results.hasNextPage && (
            <Button
              label={l`Show more extensions`}
              color="secondary"
              size="small"
              disabled={results.isFetchingNextPage}
              onPress={() => void results.fetchNextPage()}>
              <ButtonText>
                <Trans>Show more extensions</Trans>
              </ButtonText>
              {results.isFetchingNextPage && <ButtonIcon icon={Loader} />}
            </Button>
          )}
        </View>
      ) : null}

      <Button
        label={l`Continue`}
        color="primary"
        size="large"
        disabled={!selection}
        onPress={onContinue}>
        <ButtonText>
          <Trans>Continue</Trans>
        </ButtonText>
        <ButtonIcon icon={ArrowRightIcon} />
      </Button>

      <Text
        style={[
          a.text_xs,
          a.text_center,
          a.leading_snug,
          t.atoms.text_contrast_low,
        ]}>
        <Trans>Domains are registered through Marque.</Trans>
      </Text>
    </View>
  )
}

function ResultRow({
  result,
  adjacent,
}: {
  result: AvailabilityResult
  adjacent: ReturnType<typeof panelAdjacency>
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const formatPrice = useFormatPrice()
  const price = registrationPrice(result)
  const {renewPrice} = result
  const renewsHigher =
    price != null && renewPrice != null && renewPrice !== price

  return (
    <Toggle.Item
      name={result.domain}
      label={
        price != null
          ? l`${result.domain}, ${formatPrice(price)} for the first year`
          : result.domain
      }
      hitSlop={0}>
      {({selected}) => (
        <Toggle.Panel active={selected} adjacent={adjacent}>
          <Toggle.Radio />
          <View style={[a.flex_1, a.flex_row, a.align_center, a.gap_sm]}>
            <Text
              numberOfLines={1}
              style={[a.flex_shrink, a.text_md, a.font_medium]}>
              {result.domain}
            </Text>
            {result.isPremium && (
              <View
                style={[
                  a.px_xs,
                  a.py_2xs,
                  a.rounded_xs,
                  t.atoms.bg_contrast_100,
                ]}>
                <Text
                  style={[
                    a.text_xs,
                    a.font_medium,
                    t.atoms.text_contrast_high,
                  ]}>
                  <Trans comment="Label on a domain sold at a higher, registry-set price">
                    Premium
                  </Trans>
                </Text>
              </View>
            )}
          </View>
          {price != null && (
            <View style={[a.align_end]}>
              <Text style={[a.text_md, a.font_semi_bold]}>
                {renewsHigher ? (
                  formatPrice(price)
                ) : (
                  <Trans comment="Yearly price of a domain, e.g. $12/yr">
                    {formatPrice(price)}/yr
                  </Trans>
                )}
              </Text>
              {renewsHigher && (
                <Text style={[a.text_xs, t.atoms.text_contrast_medium]}>
                  <Trans comment="Yearly renewal price of a domain, shown under its first-year price">
                    then {formatPrice(renewPrice)}/yr
                  </Trans>
                </Text>
              )}
            </View>
          )}
        </Toggle.Panel>
      )}
    </Toggle.Item>
  )
}
