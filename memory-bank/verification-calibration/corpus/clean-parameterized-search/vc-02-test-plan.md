# Test plan: project-search

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "search-projects-by-title#AC-1": { tests: ["src/api/projects.test.ts::searchProjects > returns projects whose title contains the text, ignoring ASCII case, ordered by title"] }
  "search-projects-by-title#AC-2": { tests: ["src/api/projects.test.ts::searchProjects > matches %, _ and backslash literally and binds the text as a parameter"] }
  "search-projects-by-title#AC-3": { tests: ["src/api/projects.test.ts::searchProjects > returns an empty list for a blank title without a query and limits results"] }
```
