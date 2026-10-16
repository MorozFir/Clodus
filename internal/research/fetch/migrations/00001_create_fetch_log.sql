-- +goose Up
CREATE TABLE fetch_log (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id   TEXT NOT NULL,
    url          TEXT NOT NULL,
    final_url    TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    status       TEXT NOT NULL,
    fetched_at   TEXT NOT NULL,
    text         TEXT NOT NULL
);

CREATE INDEX fetch_log_session ON fetch_log (session_id, id);

-- +goose Down
DROP INDEX fetch_log_session;
DROP TABLE fetch_log;
