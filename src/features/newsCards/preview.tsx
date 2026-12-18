import {createContext, useContext} from 'react'

/**
 * Preview mode for front-page cards showing stories that don't exist, such as
 * the onboarding prototype's fake data. Cards then open nothing and write
 * nothing: a press goes to `onOpen`, and actions change only on screen.
 */
export type NewsCardPreview = {onOpen: (uri: string) => void}

const NewsCardPreviewContext = createContext<NewsCardPreview | null>(null)

/** Put the cards inside into preview mode. */
export function NewsCardPreviewProvider({
  value,
  children,
}: {
  value: NewsCardPreview
  children: React.ReactNode
}) {
  return (
    <NewsCardPreviewContext.Provider value={value}>
      {children}
    </NewsCardPreviewContext.Provider>
  )
}

/** The preview this card is in, or null for a real card. */
export function useNewsCardPreview() {
  return useContext(NewsCardPreviewContext)
}
