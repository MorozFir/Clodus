-- +goose Up
CREATE TABLE usage_daily (
    day      TEXT    NOT NULL,
    provider TEXT    NOT NULL,
    requests INTEGER NOT NULL,
    PRIMARY KEY (day, provider)
);

CREATE TABLE usage_session (
    session_id TEXT    NOT NULL,
    day        TEXT    NOT NULL,
    provider   TEXT    NOT NULL,
    requests   INTEGER NOT NULL,
    PRIMARY KEY (session_id, day, provider)
);

CREATE TABLE usage_failure (
    provider TEXT PRIMARY KEY,
    reason   TEXT NOT NULL,
    at       TEXT NOT NULL
);

-- +goose Down
DROP TABLE usage_failure;
DROP TABLE usage_session;
DROP TABLE usage_daily;
