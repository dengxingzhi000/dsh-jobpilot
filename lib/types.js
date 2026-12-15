/**
 * Shared JobPilot domain types.
 *
 * These types describe the persisted state file, the matching engine's inputs
 * and outputs, and the dashboard projection. They are intentionally permissive
 * where the data originates from a model or an uploaded file: callers pass
 * unknown JSON, `normalizeJob` / `normalizeProfile` coerce it, and everything
 * downstream sees a well-formed record.
 */
export {};
