import {Beaker_Stroke2_Corner2_Rounded as Beaker} from '#/components/icons/Beaker'
import {Building_Stroke2_Corner2_Rounded as Building} from '#/components/icons/Building'
import {Car_Stroke2_Corner2_Rounded as Car} from '#/components/icons/Car'
import {CodeBrackets_Stroke2_Corner0_Rounded as Code} from '#/components/icons/Code'
import {ColorPalette_Stroke2_Corner0_Rounded as Palette} from '#/components/icons/ColorPalette'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {Earth_Stroke2_Corner0_Rounded as Earth} from '#/components/icons/Earth'
import {GameController_Stroke2_Corner0_Rounded as Games} from '#/components/icons/GameController'
import {Group3_Stroke2_Corner0_Rounded as People} from '#/components/icons/Group'
import {Growth_Stroke2_Corner0_Rounded as Growth} from '#/components/icons/Growth'
import {Heart2_Stroke2_Corner0_Rounded as Heart} from '#/components/icons/Heart2'
import {Home_Stroke2_Corner0_Rounded as Home} from '#/components/icons/Home'
import {Leaf_Stroke2_Corner0_Rounded as Leaf} from '#/components/icons/Leaf'
import {Megaphone_Filled_Corner0_Rounded as Megaphone} from '#/components/icons/Megaphone'
import {Newspaper_Stroke2_Corner2_Rounded as Newspaper} from '#/components/icons/Newspaper'
import {Pencil_Stroke2_Corner0_Rounded as Pencil} from '#/components/icons/Pencil'
import {Pizza_Stroke2_Corner0_Rounded as Pizza} from '#/components/icons/Pizza'
import {Shield_Stroke2_Corner0_Rounded as Shield} from '#/components/icons/Shield'
import {Star_Stroke2_Corner0_Rounded as Star} from '#/components/icons/Star'
import {TriangleExclamation_Stroke2_Corner2_Rounded as Warning} from '#/components/icons/TriangleExclamation'
import {Trophy_Stroke2_Corner2_Rounded as Trophy} from '#/components/icons/Trophy'

type Icon = React.ComponentType<SVGIconProps>

/**
 * An icon for each topic, found by words in its slug or name, first match
 * wins. The news service names topics itself, so this matches loosely and
 * falls back to a newspaper rather than listing exact slugs.
 *
 * HOOK(onboarding, EUR-778): an icon field on the service's themes would
 * replace this guesswork.
 */
const RULES: [RegExp, Icon][] = [
  [/accident|emergenc|disaster|ongeval|ramp/, Warning],
  [/climate|energy|environment|klimaat|energie|milieu/, Leaf],
  [/crime|justice|police|misdaad|justitie|politie/, Shield],
  [/defen[cs]e|\bwar\b|military|defensie|oorlog/, Shield],
  [/culture|entertainment|arts?\b|music|cultuur|kunst/, Palette],
  [/economy|business|work|finance|economie|werk/, Growth],
  [/education|school|onderwijs/, Pencil],
  [/health|care|zorg|gezondheid/, Heart],
  [/housing|living|wonen|huis/, Home],
  [/politic|government|politiek|bestuur/, Building],
  [/science|research|wetenschap|onderzoek/, Beaker],
  [/\bsport/, Trophy],
  [/tech|digital|internet/, Code],
  [/world|international|foreign|buitenland|wereld/, Earth],
  [/traffic|transport|mobility|verkeer|vervoer/, Car],
  [/\bmedia\b|\bpress\b|\bpers\b/, Megaphone],
  [/migration|society|social|samenleving|migratie/, People],
  [/food|lifestyle|eten|leefstijl/, Pizza],
  [/game/, Games],
  [/royal|celebrit|koning/, Star],
]

export function topicIcon(theme: {slug: string; name: string}): Icon {
  const words = `${theme.slug} ${theme.name}`.toLowerCase()
  return RULES.find(([pattern]) => pattern.test(words))?.[1] ?? Newspaper
}
