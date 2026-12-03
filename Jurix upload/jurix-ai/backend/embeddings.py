from google.genai import types
from ai_engine import client

EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768


def generate_embedding(text, task_type="RETRIEVAL_DOCUMENT"):

    if not text.strip():
        raise ValueError("Cannot embed empty text.")

    response = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=text,
        config=types.EmbedContentConfig(
            output_dimensionality=EMBEDDING_DIMENSIONS,
            task_type=task_type
        )
    )

    embedding = response.embeddings[0].values

    if len(embedding) != EMBEDDING_DIMENSIONS:
        raise ValueError("Unexpected embedding dimensions.")

    return embedding


def embed_document(text):
    return generate_embedding(
        text,
        task_type="RETRIEVAL_DOCUMENT"
    )


def embed_query(text):
    return generate_embedding(
        text,
        task_type="RETRIEVAL_QUERY"
    )


if __name__ == "__main__":

    document = embed_document(
        "The Constitution is the supreme law of Nigeria."
    )

    query = embed_query(
        "What is the highest law in Nigeria?"
    )

    print("Document dimensions:", len(document))
    print("Query dimensions:", len(query))
    print("Embedding engine operational.")