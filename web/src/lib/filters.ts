// The filters live in the shared package, so the map and the filtered feeds agree
// (specs/change-feed, "Filtered feeds").
export {
  appendFilters,
  applyFilters,
  hasFilters,
  organisationKey,
  organisationSpellings,
  parseFilters,
} from "@openmrs-atlas/shared/filters";
