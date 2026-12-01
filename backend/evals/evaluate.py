"""Score exported Q&A observations with the Python standard library only."""

import argparse
import json
import statistics
from pathlib import Path


def mean(values):
    return round(sum(values) / len(values), 4) if values else None


def load_jsonl(path):
    rows = []
    with Path(path).open(encoding="utf-8") as source:
        for line_number, line in enumerate(source, 1):
            if line.strip():
                try:
                    rows.append(json.loads(line))
                except json.JSONDecodeError as exc:
                    raise ValueError(f"Invalid JSON on line {line_number}: {exc}") from exc
    return rows


def score(cases, observations, k=5):
    by_id = {row["case_id"]: row for row in observations}
    per_case = []
    for case in cases:
        observed = by_id.get(case["case_id"])
        if observed is None:
            per_case.append({"case_id": case["case_id"], "missing": True})
            continue
        retrieved_sources = set(observed.get("retrieved_sources", [])[:k])
        expected_sources = set(case.get("expected_sources", []))
        source_recall = len(retrieved_sources & expected_sources) / len(expected_sources) if expected_sources else None
        retrieved_text = " ".join(observed.get("retrieved_texts", [])).casefold()
        terms = case.get("expected_terms", [])
        term_recall = mean([float(term.casefold() in retrieved_text) for term in terms]) if terms else None
        total = int(observed.get("citations_total", 0))
        valid = int(observed.get("citations_valid", 0))
        citation_precision = min(valid, total) / total if total else None
        claims = observed.get("claims", [])
        groundedness = mean([float(bool(claim.get("supported_by_citation"))) for claim in claims]) if claims else None
        per_case.append({
            "case_id": case["case_id"], "source_recall_at_k": source_recall,
            "expected_term_recall": term_recall, "citation_precision": citation_precision,
            "groundedness": groundedness, "voice_latency_ms": observed.get("voice_latency_ms"),
        })

    present = [row for row in per_case if not row.get("missing")]
    latencies = [row["voice_latency_ms"] for row in present if isinstance(row.get("voice_latency_ms"), (int, float))]
    return {
        "cases": len(cases), "observed": len(present),
        "missing_case_ids": [row["case_id"] for row in per_case if row.get("missing")],
        "metrics": {
            "source_recall_at_k": mean([r["source_recall_at_k"] for r in present if r["source_recall_at_k"] is not None]),
            "expected_term_recall": mean([r["expected_term_recall"] for r in present if r["expected_term_recall"] is not None]),
            "citation_precision": mean([r["citation_precision"] for r in present if r["citation_precision"] is not None]),
            "groundedness": mean([r["groundedness"] for r in present if r["groundedness"] is not None]),
            "voice_latency_ms_p50": round(statistics.median(latencies), 2) if latencies else None,
            "voice_latency_ms_p95": round(sorted(latencies)[max(0, int(len(latencies) * .95 + .999) - 1)], 2) if latencies else None,
        },
        "per_case": per_case,
        "note": "Groundedness uses human-labeled supported_by_citation values in the observations file.",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cases", default=str(Path(__file__).with_name("qa_cases.json")))
    parser.add_argument("--results", required=True, help="JSONL observations exported or labeled by a reviewer")
    parser.add_argument("--k", type=int, default=5)
    args = parser.parse_args()
    cases = json.loads(Path(args.cases).read_text(encoding="utf-8"))
    print(json.dumps(score(cases, load_jsonl(args.results), max(1, args.k)), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
