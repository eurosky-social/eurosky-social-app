import {createPortal} from 'react-dom'

/**
 * Lifts its children above everything in the window, the navigation
 * included, by rendering them at the end of the body. Inside the page they
 * would sit in the screen's stacking context, under the side navigation.
 */
export function WindowLayer({children}: {children: React.ReactNode}) {
  return createPortal(children, document.body)
}
