-- A project brief summarizes the notes the project held when it was written (brief_note_count > 0 means
-- "servable", PRODUCT F9). Any change to which notes a project holds, a note turning private, or a note
-- going to the trash makes the stored brief stale; serving it could leak a now-private note's facts to the
-- API (PRODUCT invariant 3). Triggers cover every write path: user filing, classification, AI actions,
-- restore, setPrivate and trash.
CREATE TRIGGER notes_project_change_stales_brief AFTER UPDATE OF project_id ON notes
WHEN OLD.project_id IS NOT NEW.project_id
BEGIN
  UPDATE projects SET brief_note_count = 0 WHERE id IN (OLD.project_id, NEW.project_id);
END;

CREATE TRIGGER notes_private_stales_brief AFTER UPDATE OF ai_excluded ON notes
WHEN NEW.ai_excluded = 1 AND OLD.ai_excluded = 0 AND NEW.project_id IS NOT NULL
BEGIN
  UPDATE projects SET brief_note_count = 0 WHERE id = NEW.project_id;
END;

CREATE TRIGGER notes_trash_stales_brief AFTER UPDATE OF deleted_at ON notes
WHEN NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL AND NEW.project_id IS NOT NULL
BEGIN
  UPDATE projects SET brief_note_count = 0 WHERE id = NEW.project_id;
END;
