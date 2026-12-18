import {useLingui} from '@lingui/react/macro'

import * as Toast from '#/components/Toast'

/** Fake cards open nothing; say so instead. */
export function usePreviewOnly() {
  const {t: l} = useLingui()
  return {
    onOpen: () =>
      Toast.show(l`Preview only – stories open in the real app.`, {
        type: 'info',
      }),
  }
}
