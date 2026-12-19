// A well's name for the screens: the hand-made wells have their own line in
// the string table (well.<id>); a career well is its operator and lease,
// "Gullwing Petroleum 06-14", as on the sign at the lease road. A legend
// well has its own name.

import { hasString, t, tDynamic } from '../data/strings';
import type { WellSpec } from '../sim/data';

export function wellName(well: WellSpec): string {
  // A legend well goes by its own name (docs/rules/LEGENDS.md): "Old Nine, Gullwing Petroleum".
  const legend = `legend.${well.template ?? ''}`;
  if (well.template && well.operator && hasString(legend)) return t('well.legend', { name: t(legend), operator: tDynamic(`operator.${well.operator}`) });
  if (well.operator && well.lease) return t('well.career', { operator: tDynamic(`operator.${well.operator}`), lease: well.lease });
  return tDynamic(`well.${well.id}`);
}
