// A captain's "region" is a city/zone typed by the super admin (e.g. "Dehradun"), but nothing ever sets
// `region` on a parking space. So a space belongs to a captain's region when its explicit `region`
// matches, or — when it has no explicit region — when its address city/state matches.

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const normRegion = (r) => String(r ?? '').trim().toLowerCase();

/** Region keys a space can be matched by. An explicit region wins over the address. */
export const regionKeysOf = (space) => {
  const explicit = normRegion(space?.region);
  if (explicit) return [explicit];
  return [...new Set([space?.address?.city, space?.address?.state].map(normRegion).filter(Boolean))];
};

/** True when the user has no region restriction, or the space falls inside it. */
export const spaceInRegion = (region, space) => {
  const r = normRegion(region);
  return !r || regionKeysOf(space).includes(r);
};

/** Mongo clause (an `$or`) selecting the spaces inside `region`, or null for "no restriction". */
export const spaceRegionClause = (region) => {
  const r = normRegion(region);
  if (!r) return null;
  const exact = new RegExp(`^\\s*${esc(r)}\\s*$`, 'i');
  const noRegion = { $in: [null, ''] };
  return {
    $or: [
      { region: r },
      { region: noRegion, 'address.city': exact },
      { region: noRegion, 'address.state': exact },
    ],
  };
};
