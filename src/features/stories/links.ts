import {OAUTH_BASE_URL} from '#/config/oauth'

/** The story page's address. */
export function storyHref(key: string) {
  return `/stories/${encodeURIComponent(key)}`
}

/** The in-app article page for an article address. */
export function articleHref(uri: string) {
  return `/article?url=${encodeURIComponent(uri)}`
}

/**
 * A page's full link for sharing, on the app's own web address
 * (news.mu.social for the news build), wherever the app is running.
 */
export function shareableUrl(href: string, origin = OAUTH_BASE_URL) {
  return `${origin.replace(/\/+$/, '')}${href}`
}
