from database import supabase
from embeddings import embed_query


def search_legal_documents(question, match_count=8):

    question = question.strip()

    if not question:
        raise ValueError("Search query cannot be empty.")

    embedding = embed_query(question)

    response = supabase.rpc(
        "hybrid_search_legal_chunks",
        {
            "query_text": question,
            "query_embedding": embedding,
            "match_count": match_count
        }
    ).execute()

    return response.data or []


if __name__ == "__main__":

    while True:

        question = input("\nEnter legal question: ").strip()

        if question.lower() == "exit":
            break

        if not question:
            continue

        try:

            results = search_legal_documents(question)

            print(f"\nFound {len(results)} passages.\n")

            for result in results:

                print("Document:", result["title"])
                print("Reference:", result["section_reference"])
                print("Similarity:", round(result["similarity"], 4))
                print("Hybrid score:", round(result["hybrid_score"], 6))
                print("Content:", result["content"][:400])
                print("-" * 60)

        except Exception as error:
            print("Search failed:", error)