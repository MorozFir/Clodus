# Test plan: user-search-endpoint

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "search-users-by-name#AC-1": { tests: ["src/api/users.test.ts::searchUsers > returns users whose name contains the text, ignoring case"] }
  "search-users-by-name#AC-2": { tests: ["src/api/users.test.ts::searchUsers > returns an empty list for an empty or blank name without querying"] }
  "search-users-by-name#AC-3": { tests: ["src/api/users.test.ts::searchUsers > orders by name and limits the result to SEARCH_LIMIT rows"] }
```
