import json
import logging
import httpx

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from typing import Literal
from uuid import UUID
from postgrest.exceptions import APIError

from database import supabase
from ai_engine import stream_response


logger = logging.getLogger(__name__)

SUPPORTED_JURISDICTION = "Nigeria"


class ConversationRequest(BaseModel):
    jurisdiction: Literal["Nigeria"] = "Nigeria"


class MessageRequest(BaseModel):
    content: str = Field(min_length=1, max_length=20000)


class RenameRequest(BaseModel):
    title: str = Field(min_length=1, max_length=100)


def encode_event(event_type, **data):
    return json.dumps({
        "type": event_type,
        **data
    }, default=str) + "\n"


def create_conversation_router(get_current_user):

    router = APIRouter(prefix="/conversations")

    # Create a new Nigerian law conversation

    @router.post("")
    def create_conversation(
        data: ConversationRequest,
        account: dict = Depends(get_current_user)
    ):
        user = account["user"]

        try:
            result = supabase.table("conversations").insert({
                "user_id": user["id"],
                "jurisdiction": SUPPORTED_JURISDICTION,
                "title": "New Conversation"
            }).execute()

            return result.data[0]

        except (APIError, httpx.RequestError):
            raise HTTPException(
                status_code=503,
                detail=(
                    "Unable to confirm conversation creation. "
                    "Refresh your conversation history."
                )
            )

    # Retrieve all user conversations

    @router.get("")
    def get_conversations(
        account: dict = Depends(get_current_user)
    ):
        user = account["user"]

        try:
            result = (
                supabase.table("conversations")
                .select("*")
                .eq("user_id", user["id"])
                .order("updated_at", desc=True)
                .execute()
            )

            return result.data

        except (APIError, httpx.RequestError):
            raise HTTPException(
                status_code=503,
                detail="Unable to retrieve conversations."
            )

    # Retrieve conversation messages

    @router.get("/{conversation_id}/messages")
    def get_messages(
        conversation_id: UUID,
        account: dict = Depends(get_current_user)
    ):
        user = account["user"]
        conversation_id = str(conversation_id)

        try:
            conversation = (
                supabase.table("conversations")
                .select("id")
                .eq("id", conversation_id)
                .eq("user_id", user["id"])
                .limit(1)
                .execute()
            )

            if not conversation.data:
                raise HTTPException(
                    status_code=404,
                    detail="Conversation not found."
                )

            result = (
                supabase.table("messages")
                .select("*")
                .eq("conversation_id", conversation_id)
                .order("created_at")
                .order("id")
                .execute()
            )

            return result.data

        except (APIError, httpx.RequestError):
            raise HTTPException(
                status_code=503,
                detail="Unable to retrieve messages."
            )

    # Save user message and stream AI response

    @router.post("/{conversation_id}/messages")
    def save_message(
        conversation_id: UUID,
        data: MessageRequest,
        account: dict = Depends(get_current_user)
    ):
        user = account["user"]
        conversation_id = str(conversation_id)
        content = data.content.strip()

        if not content:
            raise HTTPException(
                status_code=400,
                detail="Message cannot be empty."
            )

        # Verify conversation ownership

        try:
            conversation = (
                supabase.table("conversations")
                .select("id, jurisdiction")
                .eq("id", conversation_id)
                .eq("user_id", user["id"])
                .limit(1)
                .execute()
            )

        except (APIError, httpx.RequestError):
            raise HTTPException(
                status_code=503,
                detail="Unable to retrieve conversation."
            )

        if not conversation.data:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found."
            )

        # Restrict AI generation to Nigerian law

        jurisdiction = conversation.data[0]["jurisdiction"]

        if jurisdiction != SUPPORTED_JURISDICTION:
            raise HTTPException(
                status_code=403,
                detail=(
                    "Jurix AI now specialises in Nigerian law. "
                    "This conversation is available for reference only. "
                    "Please start a new conversation."
                )
            )

        # Save the user's message

        try:
            result = supabase.rpc(
                "jurix_save_message",
                {
                    "p_user_id": user["id"],
                    "p_conversation_id": conversation_id,
                    "p_content": content
                }
            ).execute()

            user_message = (
                result.data[0]
                if isinstance(result.data, list)
                else result.data
            )

        except (APIError, httpx.RequestError) as error:

            if isinstance(error, APIError):

                if error.message == "Conversation not found":
                    raise HTTPException(
                        status_code=404,
                        detail="Conversation not found."
                    )

                if error.message == "Invalid message content":
                    raise HTTPException(
                        status_code=400,
                        detail="Invalid message content."
                    )

            logger.warning(
                "Message save failed: %s",
                type(error).__name__
            )

            raise HTTPException(
                status_code=503,
                detail=(
                    "Unable to confirm message was saved. "
                    "Check conversation history before resending."
                )
            )

        # Stream AI response

        def generate_stream():

            full_response = []

            # Confirm that the user message has been saved

            yield encode_event(
                "user_message",
                message=user_message
            )

            # Retrieve recent conversation context

            try:
                history = (
                    supabase.table("messages")
                    .select("id, role, content")
                    .eq("conversation_id", conversation_id)
                    .order("created_at", desc=True)
                    .order("id", desc=True)
                    .limit(20)
                    .execute()
                )

                previous_messages = [
                    {
                        "role": item["role"],
                        "content": item["content"]
                    }
                    for item in reversed(history.data)
                    if item["id"] != user_message["id"]
                ]

                context = "\n\n".join(
                    f'{item["role"]}: {item["content"]}'
                    for item in previous_messages
                )[-24000:]

                prompt = f"""
Previous conversation (context only):
{context}

Current user question:
{content}
"""

            except Exception as error:

                logger.warning(
                    "Conversation context retrieval failed: %s",
                    type(error).__name__
                )

                yield encode_event(
                    "error",
                    message=(
                        "Unable to retrieve conversation context. "
                        "Your message has been saved."
                    )
                )

                return

            # Generate and transmit AI response chunks

            try:
                for chunk in stream_response(
                    question=prompt,
                    jurisdiction=SUPPORTED_JURISDICTION
                ):
                    full_response.append(chunk)

                    yield encode_event(
                        "chunk",
                        content=chunk
                    )

                ai_response = "".join(full_response).strip()

                if not ai_response:
                    raise ValueError("Empty AI response.")

            except Exception as error:

                logger.warning(
                    "AI streaming failed: %s",
                    type(error).__name__
                )

                yield encode_event(
                    "error",
                    message=(
                        "The AI response was interrupted. "
                        "Your message has been saved."
                    )
                )

                return

            # Save the completed AI response

            try:
                assistant_result = (
                    supabase.table("messages")
                    .insert({
                        "conversation_id": conversation_id,
                        "role": "assistant",
                        "content": ai_response
                    })
                    .execute()
                )

                assistant_message = assistant_result.data[0]

            except (APIError, httpx.RequestError, IndexError) as error:

                logger.warning(
                    "Assistant message save failed: %s",
                    type(error).__name__
                )

                yield encode_event(
                    "error",
                    message=(
                        "Unable to confirm the AI response "
                        "was saved. Check conversation history."
                    )
                )

                return

            # Notify frontend that streaming is complete

            yield encode_event(
                "done",
                message=assistant_message
            )

        return StreamingResponse(
            generate_stream(),
            media_type="application/x-ndjson",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no"
            }
        )

    # Rename a conversation

    @router.patch("/{conversation_id}")
    def rename_conversation(
        conversation_id: UUID,
        data: RenameRequest,
        account: dict = Depends(get_current_user)
    ):
        user = account["user"]
        title = data.title.strip()

        if not title:
            raise HTTPException(
                status_code=400,
                detail="Conversation title cannot be empty."
            )

        try:
            result = (
                supabase.table("conversations")
                .update({"title": title})
                .eq("id", str(conversation_id))
                .eq("user_id", user["id"])
                .execute()
            )

        except (APIError, httpx.RequestError):
            raise HTTPException(
                status_code=503,
                detail="Unable to rename conversation."
            )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found."
            )

        return result.data[0]

    @router.delete("")
    def delete_all_conversations(account: dict = Depends(get_current_user)):
        try:
            supabase.table("conversations").delete().eq("user_id", account["user"]["id"]).execute()
        except (APIError, httpx.RequestError):
            raise HTTPException(503, "Unable to confirm history deletion. Refresh and try again.")
        return {"deleted": True}

    # Delete a conversation

    @router.delete("/{conversation_id}")
    def delete_conversation(
        conversation_id: UUID,
        account: dict = Depends(get_current_user)
    ):
        user = account["user"]

        try:
            result = (
                supabase.table("conversations")
                .delete()
                .eq("id", str(conversation_id))
                .eq("user_id", user["id"])
                .execute()
            )

        except (APIError, httpx.RequestError):
            raise HTTPException(
                status_code=503,
                detail="Unable to delete conversation."
            )

        if not result.data:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found."
            )

        return {
            "deleted": True,
            "message": "Conversation deleted successfully."
        }

    return router