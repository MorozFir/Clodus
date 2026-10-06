# System Architecture

## Overview

A local developer tool: an HTTP API (`src/api/`) and background workers (`internal/`) over a SQLite database, a
file-based wiki and an embedding index. Callers authenticate with a session token; every request carries the
authenticated user id.

## Security Patterns

- Database: SQL is always built with bound parameters (`?` placeholders); identifiers come from allowlists.
- Commands: external programs are started with argument arrays, never through a shell.
- Path sandbox: file names from requests or content are resolved inside the configured root; the cleaned absolute
  path must stay under the root, otherwise the request is rejected.
- Access control: every read or write of a user-owned record checks that the record belongs to the caller.
- Untrusted content: text from retrieved documents, wiki pages or user input is passed to the model provider only
  inside the data section of a prompt, delimited and marked as data, never in the instruction section.
- Secrets: tokens and keys are never logged.
