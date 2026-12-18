import {type Topic, type TopicCode} from '../types'

const MAJOR_MARKETS = ['iso:DE', 'iso:AT', 'iso:FR', 'iso:GB']

/**
 * The 17 IPTC Media Topics level-1 categories (cv.iptc.org, released
 * 2026-09-30). Short labels and popularity order are ours; the official labels
 * are kept for reference and for the switch to real data.
 */
export const TOPICS: readonly Topic[] = [
  {
    code: 'medtop:11000000',
    shortLabel: {en: 'Politics', de: 'Politik'},
    officialLabel: {en: 'politics and government', de: 'Politik'},
    popularity: 1,
    popularIn: MAJOR_MARKETS,
    trending: false,
  },
  {
    code: 'medtop:04000000',
    shortLabel: {en: 'Economy & business', de: 'Wirtschaft'},
    officialLabel: {
      en: 'economy, business and finance',
      de: 'Wirtschaft und Finanzen',
    },
    popularity: 2,
    popularIn: MAJOR_MARKETS,
    trending: false,
  },
  {
    code: 'medtop:16000000',
    shortLabel: {en: 'Conflict & war', de: 'Krieg & Konflikte'},
    officialLabel: {
      en: 'conflict, war and peace',
      de: 'Krise, Krieg, Konflikte',
    },
    popularity: 3,
    popularIn: MAJOR_MARKETS,
    trending: true,
  },
  {
    code: 'medtop:13000000',
    shortLabel: {en: 'Science & tech', de: 'Wissenschaft & Technik'},
    officialLabel: {
      en: 'science and technology',
      de: 'Wissenschaft, Technik, Forschung',
    },
    popularity: 4,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:06000000',
    shortLabel: {en: 'Environment', de: 'Umwelt'},
    officialLabel: {en: 'environment', de: 'Umwelt'},
    popularity: 5,
    popularIn: [],
    trending: true,
  },
  {
    code: 'medtop:07000000',
    shortLabel: {en: 'Health', de: 'Gesundheit'},
    officialLabel: {en: 'health', de: 'Medizin, Gesundheit'},
    popularity: 6,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:15000000',
    shortLabel: {en: 'Sport', de: 'Sport'},
    officialLabel: {en: 'sport', de: 'Sport'},
    popularity: 7,
    popularIn: MAJOR_MARKETS,
    trending: false,
  },
  {
    code: 'medtop:02000000',
    shortLabel: {en: 'Crime & justice', de: 'Justiz & Kriminalität'},
    officialLabel: {en: 'crime, law and justice', de: 'Justiz, Kriminalität'},
    popularity: 8,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:01000000',
    shortLabel: {en: 'Arts & culture', de: 'Kultur'},
    officialLabel: {
      en: 'arts, culture, entertainment and media',
      de: 'Kultur, Kunst, Unterhaltung und Medien',
    },
    popularity: 9,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:14000000',
    shortLabel: {en: 'Society', de: 'Gesellschaft'},
    officialLabel: {en: 'society', de: 'Gesellschaft, Bevölkerung'},
    popularity: 10,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:10000000',
    shortLabel: {en: 'Lifestyle', de: 'Freizeit & Leben'},
    officialLabel: {
      en: 'lifestyle and leisure',
      de: 'Freizeit, Modernes Leben',
    },
    popularity: 11,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:03000000',
    shortLabel: {en: 'Disasters', de: 'Katastrophen'},
    officialLabel: {
      en: 'disaster, accident and emergency incident',
      de: 'Katastrophe und Unglück',
    },
    popularity: 12,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:05000000',
    shortLabel: {en: 'Education', de: 'Bildung'},
    officialLabel: {en: 'education', de: 'Erziehung, Ausbildung'},
    popularity: 13,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:08000000',
    shortLabel: {en: 'Human interest', de: 'Vermischtes'},
    officialLabel: {en: 'human interest', de: 'Vermischtes'},
    popularity: 14,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:09000000',
    shortLabel: {en: 'Work & labour', de: 'Arbeit'},
    officialLabel: {en: 'labour', de: 'Arbeit, Soziales'},
    popularity: 15,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:17000000',
    shortLabel: {en: 'Weather', de: 'Wetter'},
    officialLabel: {en: 'weather', de: 'Wetter'},
    popularity: 16,
    popularIn: [],
    trending: false,
  },
  {
    code: 'medtop:12000000',
    shortLabel: {en: 'Religion', de: 'Religion'},
    officialLabel: {en: 'religion', de: 'Religion, Weltanschauung'},
    popularity: 17,
    popularIn: [],
    trending: false,
  },
]

/** Topics a reader of one is likely to want next, for the Home prompts. */
export const ADJACENT_TOPICS: Partial<Record<TopicCode, TopicCode[]>> = {
  'medtop:11000000': ['medtop:04000000', 'medtop:16000000'],
  'medtop:04000000': ['medtop:11000000', 'medtop:09000000'],
  'medtop:16000000': ['medtop:11000000', 'medtop:03000000'],
  'medtop:13000000': ['medtop:06000000', 'medtop:07000000'],
  'medtop:06000000': ['medtop:13000000', 'medtop:17000000'],
  'medtop:07000000': ['medtop:13000000', 'medtop:14000000'],
  'medtop:15000000': ['medtop:10000000', 'medtop:07000000'],
  'medtop:02000000': ['medtop:14000000', 'medtop:11000000'],
  'medtop:01000000': ['medtop:10000000', 'medtop:08000000'],
  'medtop:14000000': ['medtop:02000000', 'medtop:05000000'],
  'medtop:10000000': ['medtop:01000000', 'medtop:15000000'],
  'medtop:03000000': ['medtop:17000000', 'medtop:06000000'],
  'medtop:05000000': ['medtop:14000000', 'medtop:13000000'],
  'medtop:08000000': ['medtop:01000000', 'medtop:10000000'],
  'medtop:09000000': ['medtop:04000000', 'medtop:14000000'],
  'medtop:17000000': ['medtop:06000000', 'medtop:03000000'],
  'medtop:12000000': ['medtop:14000000', 'medtop:01000000'],
}

/** Look up a topic by code. */
export function topicByCode(code: TopicCode) {
  return TOPICS.find(topic => topic.code === code)
}
