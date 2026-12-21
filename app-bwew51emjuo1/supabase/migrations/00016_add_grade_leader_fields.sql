ALTER TABLE users ADD COLUMN managed_grade text NOT NULL DEFAULT '';
ALTER TABLE classrooms ADD COLUMN grade text NOT NULL DEFAULT '';