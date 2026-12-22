import {useState} from 'react'
import {type TextInputProps, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {
  type CountryCode,
  INTERNATIONAL_TELEPHONE_CODES,
} from '#/lib/international-telephone-codes'
import {regionName} from '#/locale/helpers'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import * as TextField from '#/components/forms/TextField'
import {ArrowRight_Stroke2_Corner0_Rounded as ArrowRightIcon} from '#/components/icons/Arrow'
import {Lock_Stroke2_Corner0_Rounded as LockIcon} from '#/components/icons/Lock'
import {InternationalPhoneCodeSelect} from '#/components/InternationalPhoneCodeSelect'
import {Loader} from '#/components/Loader'
import * as Select from '#/components/Select'
import {Text} from '#/components/Typography'
import {
  type ContactField,
  type ContactForm,
  invalidContactFields,
  isStateRequired,
} from '../../contact'
import {useMarqueRequirementsQuery} from '../../queries'

export function ContactStep({
  domain,
  form,
  onChange,
  onContinue,
}: {
  domain: string
  form: ContactForm
  onChange: (form: ContactForm) => void
  onContinue: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const requirements = useMarqueRequirementsQuery({domain})
  // Fields are only flagged once the user has tried to move on.
  const [showInvalid, setShowInvalid] = useState(false)
  const invalid = invalidContactFields(form, requirements.data)

  const field = (name: Exclude<ContactField, 'country' | 'phoneCountry'>) => ({
    value: form[name],
    isInvalid: showInvalid && invalid.includes(name),
    onChange: (value: string) => onChange({...form, [name]: value}),
  })

  const onSubmit = () => {
    if (invalid.length > 0) {
      setShowInvalid(true)
    } else {
      onContinue()
    }
  }

  return (
    <View style={[a.gap_lg]}>
      <View style={[a.gap_xs]}>
        <Text style={[a.text_2xl, a.font_bold, a.leading_tight]}>
          <Trans>Who’s registering it?</Trans>
        </Text>
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Domain registries need a contact for the owner of {domain}.
          </Trans>
        </Text>
      </View>

      <View style={[a.gap_md]}>
        <View style={[a.flex_row, a.gap_sm]}>
          <Field
            label={l`First name`}
            autoComplete="given-name"
            {...field('firstName')}
          />
          <Field
            label={l`Last name`}
            autoComplete="family-name"
            {...field('lastName')}
          />
        </View>
        <Field
          label={l`Email`}
          autoComplete="email"
          autoCapitalize="none"
          keyboardType="email-address"
          {...field('email')}
        />
        <View>
          <TextField.LabelText>
            <Trans>Phone</Trans>
          </TextField.LabelText>
          <View style={[a.flex_row, a.gap_sm]}>
            <View>
              <InternationalPhoneCodeSelect
                value={form.phoneCountry}
                onChange={phoneCountry => onChange({...form, phoneCountry})}
              />
            </View>
            <Field
              inputLabel={l`Phone number`}
              autoComplete="tel-national"
              keyboardType="phone-pad"
              {...field('phone')}
            />
          </View>
        </View>
      </View>

      <View style={[a.gap_md]}>
        <Field
          label={l`Street address`}
          autoComplete="street-address"
          {...field('street')}
        />
        <View style={[a.flex_row, a.gap_sm]}>
          <Field label={l`City`} {...field('city')} />
          <Field
            label={l`Postal code`}
            autoComplete="postal-code"
            autoCapitalize="characters"
            {...field('zipcode')}
          />
        </View>
        <View>
          <TextField.LabelText>
            <Trans>Country</Trans>
          </TextField.LabelText>
          <CountrySelect
            value={form.country}
            onChange={country =>
              onChange({
                ...form,
                country,
                // Follow the address until the user picks another dialing code.
                phoneCountry:
                  form.phoneCountry === form.country
                    ? country
                    : form.phoneCountry,
              })
            }
          />
        </View>
        <Field
          label={
            isStateRequired(form.country)
              ? l`State or province`
              : l`State or province (optional)`
          }
          {...field('state')}
        />
      </View>

      {(requirements.data?.passportNumberRequired ||
        requirements.data?.companyRegistrationNumberRequired ||
        requirements.data?.taxNumberRequired) && (
        <View style={[a.gap_md]}>
          <Text
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            <Trans>The registry for this extension also asks for:</Trans>
          </Text>
          {requirements.data.passportNumberRequired && (
            <Field
              label={l`National ID or passport number`}
              autoCapitalize="characters"
              {...field('nationalId')}
            />
          )}
          {requirements.data.companyRegistrationNumberRequired && (
            <Field
              label={l`Company registration number`}
              autoCapitalize="characters"
              {...field('companyRegistrationNumber')}
            />
          )}
          {requirements.data.taxNumberRequired && (
            <Field
              label={l`Tax or VAT ID`}
              autoCapitalize="characters"
              {...field('taxId')}
            />
          )}
        </View>
      )}

      {requirements.isError ? (
        <Admonition type="error">
          <Trans>
            We couldn’t check what this extension’s registry requires. Please
            try again.
          </Trans>
        </Admonition>
      ) : (
        showInvalid &&
        invalid.length > 0 && (
          <Admonition type="warning">
            <Trans>Fill in the highlighted fields to continue.</Trans>
          </Admonition>
        )
      )}

      {requirements.isError ? (
        <Button
          label={l`Try again`}
          color="secondary"
          size="large"
          onPress={() => void requirements.refetch()}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      ) : (
        <Button
          label={l`Continue`}
          color="primary"
          size="large"
          disabled={requirements.isPending}
          onPress={onSubmit}>
          <ButtonText>
            <Trans>Continue</Trans>
          </ButtonText>
          <ButtonIcon icon={requirements.isPending ? Loader : ArrowRightIcon} />
        </Button>
      )}

      <View style={[a.flex_row, a.justify_center, a.gap_xs]}>
        <LockIcon size="xs" fill={t.atoms.text_contrast_low.color} />
        <Text
          style={[
            a.flex_shrink,
            a.text_xs,
            a.leading_snug,
            t.atoms.text_contrast_low,
          ]}>
          <Trans>
            Sent to Marque to register the domain. We don’t keep a copy.
          </Trans>
        </Text>
      </View>
    </View>
  )
}

function Field({
  label,
  inputLabel,
  value,
  onChange,
  isInvalid,
  autoCapitalize = 'words',
  ...rest
}: {
  /** Shown above the input. Leave out when a shared label sits above a row. */
  label?: string
  /** Names the input for assistive tech when there is no `label`. */
  inputLabel?: string
  value: string
  onChange: (value: string) => void
  isInvalid: boolean
} & Pick<TextInputProps, 'autoCapitalize' | 'autoComplete' | 'keyboardType'>) {
  return (
    <View style={[a.flex_1]}>
      {label && <TextField.LabelText>{label}</TextField.LabelText>}
      <TextField.Root isInvalid={isInvalid}>
        <Dialog.Input
          label={label ?? inputLabel ?? ''}
          defaultValue={value}
          onChangeText={onChange}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          {...rest}
        />
      </TextField.Root>
    </View>
  )
}

function CountrySelect({
  value,
  onChange,
}: {
  value: CountryCode
  onChange: (value: CountryCode) => void
}) {
  const {t: l, i18n} = useLingui()
  const items = Object.keys(INTERNATIONAL_TELEPHONE_CODES)
    .map(code => ({value: code, label: regionName(code, i18n.locale)}))
    .sort((a, b) => a.label.localeCompare(b.label, i18n.locale))

  return (
    <Select.Root
      value={value}
      onValueChange={country => onChange(country as CountryCode)}>
      <Select.Trigger label={l`Select country`}>
        <Select.ValueText />
        <Select.Icon />
      </Select.Trigger>
      <Select.Content
        label={l`Country`}
        items={items}
        renderItem={({value: code, label}) => (
          <Select.Item key={code} value={code} label={label}>
            <Select.ItemIndicator />
            <Select.ItemText>{label}</Select.ItemText>
          </Select.Item>
        )}
      />
    </Select.Root>
  )
}
