import cityData from './data/cities.json' with { type: 'json' };

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isOptionalText = (value) => value === undefined || typeof value === 'string';
const isInRange = (value, min, max) =>
  Number.isFinite(value) && value >= min && value <= max;

/** Return the names of any fields in `city` that break the schema. */
function invalidFields(city) {
  const checks = {
    id: isText(city.id),
    name: isText(city.name),
    country: isText(city.country),
    countryCode: /^[a-z]{2}$/.test(city.countryCode),
    // Optional: other places counted as part of this urban area.
    includes:
      city.includes === undefined ||
      (Array.isArray(city.includes) && city.includes.every(isText)),
    // Optional, shown in Explore mode. May be left out or left empty.
    province: isOptionalText(city.province),
    state: isOptionalText(city.state),
    region: isOptionalText(city.region),
    lat: isInRange(city.lat, -90, 90),
    lng: isInRange(city.lng, -180, 180),
    population: Number.isInteger(city.population) && city.population > 0,
    aliases: Array.isArray(city.aliases) && city.aliases.every(isText),
  };
  return Object.keys(checks).filter((field) => !checks[field]);
}

/**
 * Return the city dataset, throwing on the first bad record so that data
 * mistakes surface at startup instead of as wrong distances or answers later.
 */
export function loadCities(data = cityData) {
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error('City dataset is empty or is not a list.');
  }

  const seenIds = new Set();
  for (const [index, city] of data.entries()) {
    const bad = invalidFields(city ?? {});
    if (bad.length > 0) {
      throw new Error(`City #${index} has invalid fields: ${bad.join(', ')}`);
    }
    if (seenIds.has(city.id)) {
      throw new Error(`Duplicate city id: ${city.id}`);
    }
    seenIds.add(city.id);
  }
  return data;
}
