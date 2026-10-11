-- +goose Up
ALTER TABLE fetch_log ADD COLUMN truncated INTEGER NOT NULL DEFAULT 0;

-- +goose Down
ALTER TABLE fetch_log DROP COLUMN truncated;
