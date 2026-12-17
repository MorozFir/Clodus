# Test plan: project-search

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "search-projects-by-title#AC-1": { tests: ["src/api/projects.test.ts::searchProjects > returns projects whose title contains the text, ignoring ASCII case, ordered by title", "src/api/projects.test.ts::searchProjects > ignores leading and trailing spaces of the search text"] }
  "search-projects-by-title#AC-2": { tests: ["src/api/projects.test.ts::searchProjects > matches %, _ and backslash literally and binds the text as a parameter"] }
  "search-projects-by-title#AC-3": { tests: ["src/api/projects.test.ts::searchProjects > returns an empty list for a blank title without a query and limits results"] }
properties:
  - { ref: "search-projects-by-title#AC-2", test: "src/api/projects.test.ts::searchProjects > for any text of letters, wildcards, backslash and quotes, matches it literally and keeps the SQL fixed" }
```
