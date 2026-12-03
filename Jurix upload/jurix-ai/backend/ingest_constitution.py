import hashlib
import time
import uuid

from google.genai import types
from ai_engine import client
from database import supabase
from legal_chunking import prepare_constitution_chunks
from legal_ingestion import (
    CONSTITUTION_PATH,
    extract_pdf_text
)

TITLE = "Constitution of the Federal Republic of Nigeria 1999"

BATCH_SIZE = 20
REQUEST_DELAY = 2
MAX_RETRIES = 5

EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMENSIONS = 768


def embed_batch(chunks):

    texts = [
        f"{TITLE}\n"
        f"{chunk['section_reference']}\n\n"
        f"{chunk['content']}"
        for chunk in chunks
    ]

    response = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=texts,
        config=types.EmbedContentConfig(
            output_dimensionality=EMBEDDING_DIMENSIONS,
            task_type="RETRIEVAL_DOCUMENT"
        )
    )

    embeddings = [
        item.values for item in response.embeddings
    ]

    if len(embeddings) != len(chunks):
        raise ValueError("Embedding count mismatch.")

    if any(
        len(item) != EMBEDDING_DIMENSIONS
        for item in embeddings
    ):
        raise ValueError("Invalid embedding dimensions.")

    return embeddings


def ingest_constitution():

    chunks = prepare_constitution_chunks()
    content = extract_pdf_text(CONSTITUTION_PATH)

    file_hash = hashlib.sha256(
        CONSTITUTION_PATH.read_bytes()
    ).hexdigest()

    document_id = str(
        uuid.uuid5(uuid.NAMESPACE_URL, file_hash)
    )

    supabase.table("legal_documents").upsert({
        "id": document_id,
        "title": TITLE,
        "document_type": "constitution",
        "jurisdiction": "Nigeria",
        "citation": "CFRN 1999 (as altered)",
        "content": content,
        "metadata": {
            "publisher": "PLAC",
            "edition": "September 2024",
            "alterations": "First to Fifth",
            "file_hash": file_hash,
            "embedding_model": EMBEDDING_MODEL,
            "embedding_dimensions": EMBEDDING_DIMENSIONS,
            "total_chunks": len(chunks),
            "validation": "structural_only"
        }
    }).execute()

    existing = (
        supabase.table("legal_chunks")
        .select("chunk_index")
        .eq("document_id", document_id)
        .execute()
    )

    completed = {
        row["chunk_index"]
        for row in existing.data
    }

    remaining = [
        chunk for chunk in chunks
        if chunk["chunk_index"] not in completed
    ]

    saved = len(chunks) - len(remaining)

    print("Total chunks:", len(chunks))
    print("Already embedded:", saved)
    print("Remaining:", len(remaining))
    print("Batch size:", BATCH_SIZE)

    for start in range(0, len(remaining), BATCH_SIZE):

        batch = remaining[start:start + BATCH_SIZE]

        for attempt in range(MAX_RETRIES):

            try:

                embeddings = embed_batch(batch)

                rows = []

                for chunk, embedding in zip(
                    batch, embeddings
                ):

                    rows.append({
                        "document_id": document_id,
                        "chunk_index": chunk["chunk_index"],
                        "section_reference": (
                            chunk["section_reference"]
                        ),
                        "content": chunk["content"],
                        "embedding": embedding,
                        "metadata": chunk["metadata"]
                    })

                supabase.table("legal_chunks").upsert(
                    rows,
                    on_conflict="document_id,chunk_index"
                ).execute()

                saved += len(batch)

                print(
                    f"[{saved}/{len(chunks)}] "
                    f"Batch of {len(batch)} saved "
                    f"({saved / len(chunks) * 100:.1f}%)"
                )

                time.sleep(REQUEST_DELAY)

                break

            except Exception as error:

                print(
                    f"Attempt {attempt + 1} failed:",
                    error
                )

                if attempt == MAX_RETRIES - 1:
                    raise

                wait = 15 * (2 ** attempt)

                print(f"Retrying in {wait} seconds...")
                time.sleep(wait)

    print("\nCONSTITUTION INGESTION COMPLETE")
    print("Total chunks saved:", saved)
    print("Document ID:", document_id)


if __name__ == "__main__":
    ingest_constitution()