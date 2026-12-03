import json

from legal_search import search_legal_documents


def build_legal_context(question):

    results = search_legal_documents(
        question,
        match_count=8
    )

    sources = []

    for index, result in enumerate(results, start=1):

        sources.append({
            "source_id": f"S{index}",
            "title": result["title"],
            "reference": result["section_reference"],
            "jurisdiction": result["jurisdiction"],
            "citation": result["citation"],
            "content": result["content"]
        })

    return json.dumps(
        sources,
        ensure_ascii=False,
        indent=2
    )


if __name__ == "__main__":

    question = input("Enter legal question: ")

    context = build_legal_context(question)

    print(context)