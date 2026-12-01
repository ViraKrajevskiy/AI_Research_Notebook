from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph

from app.llm import zehn
from app.rag.search import build_prompt, citation_payload, no_results_message, search


class QAState(TypedDict, total=False):
    db: Any
    notebook_id: int
    user_id: Any
    question: str
    provider: str
    preferred_language: str | None
    history: list[dict[str, str]]
    hits: list[Any]
    answer: str
    citations: list[dict[str, Any]]
    usage: dict[str, Any]


def _retrieve(state: QAState) -> dict:
    return {"hits": search(state["db"], state["notebook_id"], state["user_id"], state["question"], history=state.get("history"))}


def _generate(state: QAState) -> dict:
    hits = state.get("hits", [])
    if not hits:
        return {"answer": no_results_message(state["question"], state.get("preferred_language")), "citations": [], "usage": {"tokens_used": 0, "tokens_estimated": True}}
    answer, usage = zehn.chat_with_usage(build_prompt(hits, state["question"], state.get("history"), state.get("preferred_language")), provider=state.get("provider"))
    return {"answer": answer, "citations": citation_payload(answer, hits), "usage": usage}


_builder = StateGraph(QAState)
_builder.add_node("retrieve", _retrieve)
_builder.add_node("generate", _generate)
_builder.add_edge(START, "retrieve")
_builder.add_edge("retrieve", "generate")
_builder.add_edge("generate", END)
qa_graph = _builder.compile()


def run_qa(db, notebook_id: int, user_id, question: str, history=None, provider: str | None = None,
           preferred_language: str | None = None) -> dict:
    result = qa_graph.invoke({
        "db": db,
        "notebook_id": notebook_id,
        "user_id": user_id,
        "question": question,
        "history": history or [],
        "provider": provider or zehn.validate_provider(None),
        "preferred_language": preferred_language,
    })
    return {"answer": result["answer"], "citations": result["citations"], "usage": result.get("usage", {"tokens_used": 0, "tokens_estimated": True})}
