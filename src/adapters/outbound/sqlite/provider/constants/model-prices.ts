/**
 * Sources a network refresh must never overwrite. Operator pins ('manual')
 * and the offline seed ('hardcoded') survive every `replacePricesFromSource`
 * because that function only ever deletes rows tagged with its OWN source.
 */
export const PROTECTED_SOURCES = new Set(['manual', 'hardcoded']);

export const COLS = `provider, model_id, input_per_mtok, output_per_mtok,
   cache_read_per_mtok, cache_write_per_mtok, currency, source,
   source_model_ref, fetched_at, updated_at`;
