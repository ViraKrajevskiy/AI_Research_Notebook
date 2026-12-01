# Offline Q&A quality evaluation

`qa_cases.json` is a starter evaluation set for source coverage, retrieval, citations, groundedness, and voice latency. Replace or extend expected source names and terms with cases from your own documents.

Create a UTF-8 JSONL file with one observation per case. This keeps evaluation independent from provider keys and the database. Example:

```json
{"case_id":"overview_voice_requirements","retrieved_sources":["ai_research_notebook_requirements.pdf"],"retrieved_texts":["Voice activity detection lets the user interrupt speech synthesis."],"citations_total":2,"citations_valid":2,"claims":[{"text":"The user can interrupt playback.","supported_by_citation":true}],"voice_latency_ms":4200}
```

Run from the repository root:

```powershell
python backend/evals/evaluate.py --results .\backend\evals\observations.jsonl
```

The report includes source Recall@k, expected-term recall, citation precision, human-labeled groundedness, and p50/p95 voice round-trip latency. The observations must come from real runs; this script does not call the model or use synthetic fixture results as evidence of quality. `supported_by_citation` is a reviewer label, not an automatic model judge.

Two-Host Audio Overview sends separate TTS requests for each dialogue turn. The default voice identifiers are `default` and `alloy`; set backend runtime variables `ZEHN_AUDIO_HOST_A` and `ZEHN_AUDIO_HOST_B` to two distinct voice identifiers supported by the configured Zehn Omnivoice endpoint if those defaults are unavailable. The backend image includes `ffmpeg`/`ffprobe` for joining clips and measuring transcript timings.
