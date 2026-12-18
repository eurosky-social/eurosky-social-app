/**
 * Lifts its children above everything in the window. On native the screen
 * already fills the window, so they render in place.
 */
export function WindowLayer({children}: {children: React.ReactNode}) {
  return <>{children}</>
}
