import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import * as Toggle from '#/components/forms/Toggle'
import {Globe_Stroke2_Corner0_Rounded as GlobeIcon} from '#/components/icons/Globe'
import {Text} from '#/components/Typography'
import {useMarqueDomainsQuery} from '../queries'
import {SetHandleForm} from './SetHandleForm'
import {SpaceAccessPrompt, useCanRequestSpaceAccess} from './SpaceAccessPrompt'
import {panelAdjacency} from './util'

/**
 * Whether to offer Marque as a way to set up a domain handle: when the account
 * has Marque domains, or may have private ones this session cannot read yet.
 */
export function useHasMarqueHandleTab() {
  const {data} = useMarqueDomainsQuery()
  const canRequestSpaceAccess = useCanRequestSpaceAccess()
  if (!data) return false
  return (
    data.domains.length > 0 ||
    (data.spaceAccess === 'denied' && canRequestSpaceAccess)
  )
}

/**
 * Picks one of the account's Marque domains and sets it as the handle, with
 * the DNS record added automatically. Must be rendered inside a dialog.
 */
export function MarqueHandleTab({
  onSuccess,
}: {
  onSuccess: (handle: string) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {data} = useMarqueDomainsQuery()
  const domains = data?.domains ?? []
  const [picked, setPicked] = useState<string>()
  // With a single domain there is nothing to choose between.
  const selected = picked ?? (domains.length === 1 ? domains[0].domain : '')

  if (domains.length === 0) {
    return (
      <SpaceAccessPrompt
        message={l`Have a domain on Marque? If you keep your Marque records private, allow this app to read them to use one as your handle.`}
      />
    )
  }

  return (
    <View style={[a.gap_lg]}>
      <View style={[a.gap_sm]}>
        <Text style={[a.text_sm, a.font_medium, t.atoms.text_contrast_medium]}>
          <Trans>Your Marque domains</Trans>
        </Text>
        <Toggle.Group
          type="radio"
          label={l`Choose a Marque domain`}
          values={selected ? [selected] : []}
          onChange={([domain]) => setPicked(domain)}>
          <Toggle.PanelGroup>
            {domains.map(({domain}, index) => (
              <Toggle.Item
                key={domain}
                name={domain}
                label={l`Use ${domain}`}
                hitSlop={0}>
                {({selected: isSelected}) => (
                  <Toggle.Panel
                    active={isSelected}
                    adjacent={panelAdjacency(index, domains.length)}>
                    <Toggle.Radio />
                    <Toggle.PanelText icon={GlobeIcon}>
                      {domain}
                    </Toggle.PanelText>
                  </Toggle.Panel>
                )}
              </Toggle.Item>
            ))}
          </Toggle.PanelGroup>
        </Toggle.Group>
      </View>

      {selected ? (
        // Keyed so a different domain starts from a clean form.
        <SetHandleForm key={selected} domain={selected} onSuccess={onSuccess} />
      ) : (
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Pick a domain and we’ll add the DNS record for you – nothing to copy
            or paste.
          </Trans>
        </Text>
      )}
    </View>
  )
}
