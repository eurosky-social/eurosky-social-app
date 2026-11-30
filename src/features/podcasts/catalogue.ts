/**
 * The starter shelf: shows offered to someone who follows none yet. A plain
 * list in the build, like the news feature's source registry, not a ranking or
 * a directory. Titles and publishers are written here so the shelf draws
 * before any feed is read.
 *
 * Every feed here answered with audio episodes on 29 November 2026. A feed
 * that moves shows an error on its show page; replace its address here.
 */
export type CatalogueShow = {
  feedUrl: string
  title: string
  publisher: string
  /** The cover as the feed gave it on the day above. The feed's own replaces it once read. */
  imageUrl?: string
  /** BCP 47 language of the show. */
  language: string
}

export const CATALOGUE: CatalogueShow[] = [
  {
    feedUrl: 'https://rss.dw.com/xml/podcast_inside-europe',
    imageUrl: 'https://static.dw.com/image/49379468_7.png',
    title: 'Inside Europe',
    publisher: 'DW',
    language: 'en',
  },
  {
    feedUrl: 'https://feeds.megaphone.fm/euconfidential',
    imageUrl:
      'https://megaphone-images.spotifycdn.com/podcasts/457b396e-5e02-11ef-9ea9-13174c9e6348/image/51c7306a884c9c73a7da2290ebca2b8d.jpg?ixlib=rails-4.3.1&max-w=600&max-h=600&fit=crop&auto=format,compress',
    title: 'Brussels Playbook Podcast',
    publisher: 'POLITICO',
    language: 'en',
  },
  {
    feedUrl: 'https://podcast.npo.nl/feed/de-dag.xml',
    imageUrl:
      'https://podcast.npo.nl/data/thumb/de-dag.1400.8585e6e74b55200e4a654eef337073d5.jpg',
    title: 'De Dag',
    publisher: 'NPO Luister / NOS',
    language: 'nl',
  },
  {
    feedUrl: 'https://radiofrance-podcast.net/podcast09/rss_13940.xml',
    imageUrl:
      'https://www.radiofrance.fr/s3/cruiser-production/2023/04/7b50cf5f-f5bd-4dc4-8b1d-b08666768dcf/1400x1400_sc_affaires-sensibles.jpg',
    title: 'Affaires sensibles',
    publisher: 'France Inter',
    language: 'fr',
  },
  {
    // A video podcast: the evening television news.
    feedUrl:
      'https://www.tagesschau.de/multimedia/sendung/tagesschau_20_uhr/podcast-ts2000-video-100~podcast.xml',
    imageUrl:
      'https://images.tagesschau.de/image/eb0b0d74-03ac-45ec-9300-0851fd6823d3/AAABohhFAFQ/AAABnSStX0g/1x1-big/sendungslogo-tagesschau-100.jpg?overlay=4b852895-4b65-4038-87ff-8b7536238128&overlayModificationDate=AAABl3iUYys&width=3000',
    title: 'tagesschau',
    publisher: 'ARD',
    language: 'de',
  },
  {
    feedUrl: 'https://chaosradio.de/feed/m4a',
    imageUrl: 'https://chaosradio.de/wp-content/uploads/2018/10/Cover-1.png',
    title: 'Chaosradio',
    publisher: 'Chaos Computer Club Berlin',
    language: 'de',
  },
  {
    feedUrl: 'https://feeds.metaebene.me/freakshow/m4a',
    imageUrl:
      'https://media.metaebene.me/media/freakshow/freakshow-logo-1.0.jpg',
    title: 'Freak Show',
    publisher: 'Metaebene Personal Media',
    language: 'de',
  },
  {
    feedUrl: 'https://www.theguardian.com/news/series/todayinfocus/podcast.xml',
    imageUrl: 'https://uploads.guim.co.uk/2022/02/10/TiF_FINAL_3000x3000.jpg',
    title: 'Today in Focus',
    publisher: 'The Guardian',
    language: 'en',
  },
  {
    feedUrl: 'https://podcasts.files.bbci.co.uk/p02nq0gn.rss',
    imageUrl: 'https://ichef.bbci.co.uk/images/ic/480x480/p0pc2j9y.jpg',
    title: 'Global News Podcast',
    publisher: 'BBC World Service',
    language: 'en',
  },
]
