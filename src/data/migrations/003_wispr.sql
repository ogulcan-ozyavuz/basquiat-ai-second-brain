-- Wispr Flow import ledger (PRODUCT F16). One row per Wispr dictation that became a note. Rows are never
-- deleted: a dictation whose note was trashed or purged must not come back. `note_id` turns NULL on purge.
CREATE TABLE wispr_imports (
  entry_id     TEXT PRIMARY KEY,                       -- Wispr History.transcriptEntityId
  note_id      TEXT REFERENCES notes(id) ON DELETE SET NULL,
  app          TEXT,                                   -- macOS bundle id dictated into; NULL = unknown
  app_name     TEXT,
  dictated_at  INTEGER NOT NULL,
  imported_at  INTEGER NOT NULL
);
CREATE INDEX idx_wispr_imports_note     ON wispr_imports(note_id);
CREATE INDEX idx_wispr_imports_dictated ON wispr_imports(dictated_at);
CREATE INDEX idx_notes_source_detail    ON notes(source_detail) WHERE source_detail IS NOT NULL;
