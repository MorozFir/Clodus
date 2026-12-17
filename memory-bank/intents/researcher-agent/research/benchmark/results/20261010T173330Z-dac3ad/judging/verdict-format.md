# Verdict format

One JSON object per line, one file per batch in `verdicts/`:

```
{"schema":"bench-verdict/v1","item_id":"<item_id>","answer":"<synthesized answer>","accuracy":0,"freshness":0,"rationale":"...","synthesis_model":"<model id>","judge_model":"<model id>","prompts_sha256":"0fa50d63c4d7ec63aa9d419f3cdb2b507385f4ef52751fb4f5d65db1cd7383ce"}
```

Every item of the batches needs exactly one verdict. One synthesis model and one judge model are used for the whole run.
