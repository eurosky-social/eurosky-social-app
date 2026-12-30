import {describe, expect, it} from '@jest/globals'

import {getCaptchaAllowedHosts, isCaptchaUrlAllowed} from './captchaHosts'

const hosts = getCaptchaAllowedHosts({
  serviceUrl: 'https://eurosky.social',
  redirectHost: 'bsky.app',
})

describe('captcha host allowlist', () => {
  it('allows the sign-up service host', () => {
    expect(
      isCaptchaUrlAllowed(
        'https://eurosky.social/gate/signup?handle=a.eurosky.social&state=x',
        hosts,
      ),
    ).toBe(true)
  })

  it('allows hCaptcha', () => {
    expect(isCaptchaUrlAllowed('https://js.hcaptcha.com/1/api.js', hosts)).toBe(
      true,
    )
    expect(
      isCaptchaUrlAllowed('https://newassets.hcaptcha.com/captcha/v1/x', hosts),
    ).toBe(true)
  })

  it('allows the host the gate redirects to with the code', () => {
    expect(isCaptchaUrlAllowed('https://bsky.app/?code=c&state=x', hosts)).toBe(
      true,
    )
  })

  it('refuses an unrelated host', () => {
    expect(isCaptchaUrlAllowed('https://evil.example/', hosts)).toBe(false)
    expect(isCaptchaUrlAllowed('https://bsky.social/gate/signup', hosts)).toBe(
      false,
    )
  })

  it('refuses look-alike hosts', () => {
    expect(
      isCaptchaUrlAllowed('https://eurosky.social.evil.example/', hosts),
    ).toBe(false)
    expect(isCaptchaUrlAllowed('https://evil-eurosky.social/', hosts)).toBe(
      false,
    )
    expect(isCaptchaUrlAllowed('https://a.eurosky.social/', hosts)).toBe(false)
    expect(
      isCaptchaUrlAllowed('https://eurosky.social@evil.example/', hosts),
    ).toBe(false)
  })

  it('refuses anything but plain https', () => {
    expect(
      isCaptchaUrlAllowed('http://eurosky.social/gate/signup', hosts),
    ).toBe(false)
    expect(
      isCaptchaUrlAllowed('https://eurosky.social:8443/gate/signup', hosts),
    ).toBe(false)
    expect(isCaptchaUrlAllowed('about:blank', hosts)).toBe(false)
    expect(isCaptchaUrlAllowed('not a url', hosts)).toBe(false)
  })

  it('adds no service host for a non-https service URL', () => {
    expect(
      getCaptchaAllowedHosts({
        serviceUrl: 'http://eurosky.social',
        redirectHost: 'bsky.app',
      }),
    ).not.toContain('eurosky.social')
  })
})
