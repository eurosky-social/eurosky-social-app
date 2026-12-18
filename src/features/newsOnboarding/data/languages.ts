import {type NewsLanguage} from '../types'

/**
 * The 12 European languages offered as quick picks, for both the app and the
 * news languages: the launch languages first, then by number of speakers.
 */
export const QUICK_LANGUAGES: readonly NewsLanguage[] = [
  {code: 'en', nativeName: 'English', englishName: 'English'},
  {code: 'de', nativeName: 'Deutsch', englishName: 'German'},
  {code: 'fr', nativeName: 'Français', englishName: 'French'},
  {code: 'es', nativeName: 'Español', englishName: 'Spanish'},
  {code: 'it', nativeName: 'Italiano', englishName: 'Italian'},
  {code: 'pl', nativeName: 'Polski', englishName: 'Polish'},
  {code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch'},
  {code: 'pt-PT', nativeName: 'Português', englishName: 'Portuguese'},
  {code: 'ro', nativeName: 'Română', englishName: 'Romanian'},
  {code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian'},
  {code: 'sv', nativeName: 'Svenska', englishName: 'Swedish'},
  {code: 'el', nativeName: 'Ελληνικά', englishName: 'Greek'},
]

/*
 * Every ISO 639-1 language as [code, native name, English name], generated
 * once from Intl.DisplayNames and kept as a literal so it never varies by
 * runtime.
 */
const ISO_ROWS: readonly [string, string, string][] = [
  ['aa', 'Afar', 'Afar'],
  ['ab', 'Abkhazian', 'Abkhazian'],
  ['ae', 'Avestan', 'Avestan'],
  ['af', 'Afrikaans', 'Afrikaans'],
  ['ak', 'Akan', 'Akan'],
  ['am', 'አማርኛ', 'Amharic'],
  ['an', 'Aragonese', 'Aragonese'],
  ['ar', 'العربية', 'Arabic'],
  ['as', 'অসমীয়া', 'Assamese'],
  ['av', 'Avaric', 'Avaric'],
  ['ay', 'Aymara', 'Aymara'],
  ['az', 'azərbaycan', 'Azerbaijani'],
  ['ba', 'башҡорт', 'Bashkir'],
  ['be', 'беларуская', 'Belarusian'],
  ['bg', 'български', 'Bulgarian'],
  ['bi', 'Bislama', 'Bislama'],
  ['bm', 'bamanakan', 'Bambara'],
  ['bn', 'বাংলা', 'Bangla'],
  ['bo', 'བོད་སྐད་', 'Tibetan'],
  ['br', 'brezhoneg', 'Breton'],
  ['bs', 'bosanski', 'Bosnian'],
  ['ca', 'català', 'Catalan'],
  ['ce', 'нохчийн', 'Chechen'],
  ['ch', 'Chamorro', 'Chamorro'],
  ['co', 'Corsican', 'Corsican'],
  ['cr', 'Cree', 'Cree'],
  ['cs', 'čeština', 'Czech'],
  ['cu', 'Church Slavic', 'Church Slavic'],
  ['cv', 'чӑваш чӗлхи', 'Chuvash'],
  ['cy', 'Cymraeg', 'Welsh'],
  ['da', 'dansk', 'Danish'],
  ['de', 'Deutsch', 'German'],
  ['dv', 'Divehi', 'Divehi'],
  ['dz', 'རྫོང་ཁ', 'Dzongkha'],
  ['ee', 'eʋegbe', 'Ewe'],
  ['el', 'Ελληνικά', 'Greek'],
  ['en', 'English', 'English'],
  ['eo', 'Esperanto', 'Esperanto'],
  ['es', 'español', 'Spanish'],
  ['et', 'eesti', 'Estonian'],
  ['eu', 'euskara', 'Basque'],
  ['fa', 'فارسی', 'Persian'],
  ['ff', 'Pulaar', 'Fula'],
  ['fi', 'suomi', 'Finnish'],
  ['fj', 'Fijian', 'Fijian'],
  ['fo', 'føroyskt', 'Faroese'],
  ['fr', 'français', 'French'],
  ['fy', 'Frysk', 'Western Frisian'],
  ['ga', 'Gaeilge', 'Irish'],
  ['gd', 'Gàidhlig', 'Scottish Gaelic'],
  ['gl', 'galego', 'Galician'],
  ['gn', 'Guarani', 'Guarani'],
  ['gu', 'ગુજરાતી', 'Gujarati'],
  ['gv', 'Gaelg', 'Manx'],
  ['ha', 'Hausa', 'Hausa'],
  ['he', 'עברית', 'Hebrew'],
  ['hi', 'हिन्दी', 'Hindi'],
  ['ho', 'Hiri Motu', 'Hiri Motu'],
  ['hr', 'hrvatski', 'Croatian'],
  ['ht', 'Haitian Creole', 'Haitian Creole'],
  ['hu', 'magyar', 'Hungarian'],
  ['hy', 'հայերեն', 'Armenian'],
  ['hz', 'Herero', 'Herero'],
  ['ia', 'interlingua', 'Interlingua'],
  ['id', 'Indonesia', 'Indonesian'],
  ['ie', 'Interlingue', 'Interlingue'],
  ['ig', 'Igbo', 'Igbo'],
  ['ii', 'ꆈꌠꉙ', 'Sichuan Yi'],
  ['ik', 'Inupiaq', 'Inupiaq'],
  ['io', 'Ido', 'Ido'],
  ['is', 'íslenska', 'Icelandic'],
  ['it', 'italiano', 'Italian'],
  ['iu', 'Inuktitut', 'Inuktitut'],
  ['ja', '日本語', 'Japanese'],
  ['jv', 'Jawa', 'Javanese'],
  ['ka', 'ქართული', 'Georgian'],
  ['kg', 'Kongo', 'Kongo'],
  ['ki', 'Gikuyu', 'Kikuyu'],
  ['kj', 'Kuanyama', 'Kuanyama'],
  ['kk', 'қазақ тілі', 'Kazakh'],
  ['kl', 'kalaallisut', 'Kalaallisut'],
  ['km', 'ខ្មែរ', 'Khmer'],
  ['kn', 'ಕನ್ನಡ', 'Kannada'],
  ['ko', '한국어', 'Korean'],
  ['kr', 'Kanuri', 'Kanuri'],
  ['ks', 'کٲشُر', 'Kashmiri'],
  ['ku', 'kurdî (kurmancî)', 'Kurdish'],
  ['kv', 'Komi', 'Komi'],
  ['kw', 'kernewek', 'Cornish'],
  ['ky', 'кыргызча', 'Kyrgyz'],
  ['la', 'Latin', 'Latin'],
  ['lb', 'Lëtzebuergesch', 'Luxembourgish'],
  ['lg', 'Luganda', 'Ganda'],
  ['li', 'Limburgish', 'Limburgish'],
  ['ln', 'lingála', 'Lingala'],
  ['lo', 'ລາວ', 'Lao'],
  ['lt', 'lietuvių', 'Lithuanian'],
  ['lu', 'Tshiluba', 'Luba-Katanga'],
  ['lv', 'latviešu', 'Latvian'],
  ['mg', 'Malagasy', 'Malagasy'],
  ['mh', 'Marshallese', 'Marshallese'],
  ['mi', 'Māori', 'Māori'],
  ['mk', 'македонски', 'Macedonian'],
  ['ml', 'മലയാളം', 'Malayalam'],
  ['mn', 'монгол', 'Mongolian'],
  ['mr', 'मराठी', 'Marathi'],
  ['ms', 'Melayu', 'Malay'],
  ['mt', 'Malti', 'Maltese'],
  ['my', 'မြန်မာ', 'Burmese'],
  ['na', 'Nauru', 'Nauru'],
  ['nb', 'norsk bokmål', 'Norwegian Bokmål'],
  ['nd', 'isiNdebele', 'North Ndebele'],
  ['ne', 'नेपाली', 'Nepali'],
  ['ng', 'Ndonga', 'Ndonga'],
  ['nl', 'Nederlands', 'Dutch'],
  ['nn', 'norsk nynorsk', 'Norwegian Nynorsk'],
  ['no', 'norsk', 'Norwegian'],
  ['nr', 'South Ndebele', 'South Ndebele'],
  ['nv', 'Navajo', 'Navajo'],
  ['ny', 'Nyanja', 'Nyanja'],
  ['oc', 'occitan', 'Occitan'],
  ['oj', 'Ojibwa', 'Ojibwa'],
  ['om', 'Oromoo', 'Oromo'],
  ['or', 'ଓଡ଼ିଆ', 'Odia'],
  ['os', 'ирон', 'Ossetic'],
  ['pa', 'ਪੰਜਾਬੀ', 'Punjabi'],
  ['pi', 'Pali', 'Pali'],
  ['pl', 'polski', 'Polish'],
  ['ps', 'پښتو', 'Pashto'],
  ['pt', 'português', 'Portuguese'],
  ['qu', 'Runasimi', 'Quechua'],
  ['rm', 'rumantsch', 'Romansh'],
  ['rn', 'Ikirundi', 'Rundi'],
  ['ro', 'română', 'Romanian'],
  ['ru', 'русский', 'Russian'],
  ['rw', 'Ikinyarwanda', 'Kinyarwanda'],
  ['sa', 'संस्कृत भाषा', 'Sanskrit'],
  ['sc', 'sardu', 'Sardinian'],
  ['sd', 'سنڌي', 'Sindhi'],
  ['se', 'davvisámegiella', 'Northern Sami'],
  ['sg', 'Sängö', 'Sango'],
  ['si', 'සිංහල', 'Sinhala'],
  ['sk', 'slovenčina', 'Slovak'],
  ['sl', 'slovenščina', 'Slovenian'],
  ['sm', 'Samoan', 'Samoan'],
  ['sn', 'chiShona', 'Shona'],
  ['so', 'Soomaali', 'Somali'],
  ['sq', 'shqip', 'Albanian'],
  ['sr', 'српски', 'Serbian'],
  ['ss', 'Swati', 'Swati'],
  ['st', 'Sesotho', 'Southern Sotho'],
  ['su', 'Basa Sunda', 'Sundanese'],
  ['sv', 'svenska', 'Swedish'],
  ['sw', 'Kiswahili', 'Swahili'],
  ['ta', 'தமிழ்', 'Tamil'],
  ['te', 'తెలుగు', 'Telugu'],
  ['tg', 'тоҷикӣ', 'Tajik'],
  ['th', 'ไทย', 'Thai'],
  ['ti', 'ትግርኛ', 'Tigrinya'],
  ['tk', 'türkmen dili', 'Turkmen'],
  ['tl', 'Filipino', 'Filipino'],
  ['tn', 'Setswana', 'Tswana'],
  ['to', 'lea fakatonga', 'Tongan'],
  ['tr', 'Türkçe', 'Turkish'],
  ['ts', 'Tsonga', 'Tsonga'],
  ['tt', 'татар', 'Tatar'],
  ['tw', 'Akan', 'Akan'],
  ['ty', 'Tahitian', 'Tahitian'],
  ['ug', 'ئۇيغۇرچە', 'Uyghur'],
  ['uk', 'українська', 'Ukrainian'],
  ['ur', 'اردو', 'Urdu'],
  ['uz', 'o‘zbek', 'Uzbek'],
  ['ve', 'Venda', 'Venda'],
  ['vi', 'Tiếng Việt', 'Vietnamese'],
  ['vo', 'Volapük', 'Volapük'],
  ['wa', 'Walloon', 'Walloon'],
  ['wo', 'Wolof', 'Wolof'],
  ['xh', 'IsiXhosa', 'Xhosa'],
  ['yi', 'ייִדיש', 'Yiddish'],
  ['yo', 'Èdè Yorùbá', 'Yoruba'],
  ['za', 'Vahcuengh', 'Zhuang'],
  ['zh', '中文', 'Chinese'],
  ['zu', 'isiZulu', 'Zulu'],
]

/** All ISO 639-1 languages, for search. */
export const ISO_LANGUAGES: readonly NewsLanguage[] = ISO_ROWS.map(
  ([code, nativeName, englishName]) => ({code, nativeName, englishName}),
)

/** Look up a language by code, quick picks first. */
export function languageByCode(code: string) {
  return (
    QUICK_LANGUAGES.find(language => language.code === code) ??
    ISO_LANGUAGES.find(language => language.code === code)
  )
}

/** A language's own name, capitalised for display (“galego” → “Galego”). */
export function displayName(language: NewsLanguage) {
  const name = language.nativeName
  return name.charAt(0).toLocaleUpperCase() + name.slice(1)
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Languages whose own or English name starts with the query; at most 12. */
export function searchLanguages(query: string): NewsLanguage[] {
  const q = normalize(query.trim())
  if (!q) return []
  return ISO_LANGUAGES.filter(
    language =>
      normalize(language.nativeName).startsWith(q) ||
      normalize(language.englishName).startsWith(q),
  ).slice(0, 12)
}

/** “Hello” in each quick-pick language, as the app-language step's hero. */
export const GREETINGS: Record<string, string> = {
  en: 'Hello',
  de: 'Hallo',
  fr: 'Bonjour',
  es: 'Hola',
  it: 'Ciao',
  pl: 'Cześć',
  nl: 'Hoi',
  'pt-PT': 'Olá',
  ro: 'Salut',
  uk: 'Привіт',
  sv: 'Hej',
  el: 'Γεια σου',
}
