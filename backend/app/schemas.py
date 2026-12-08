"""Request validation. The browser may only send user and assistant turns."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from . import config


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # "system" is deliberately not allowed: the system prompt only comes from the server.
    role: Literal["user", "assistant"]
    content: str

    @model_validator(mode="after")
    def check_length(self) -> "ChatMessage":
        text = self.content.strip()
        if not text:
            raise ValueError("Message is empty")
        limit = (
            config.MAX_USER_CHARS if self.role == "user" else config.MAX_ASSISTANT_CHARS
        )
        if len(self.content) > limit:
            raise ValueError(f"{self.role} message is longer than {limit} characters")
        return self


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    messages: list[ChatMessage] = Field(
        min_length=1, max_length=config.MAX_MESSAGES_ACCEPTED
    )

    @field_validator("messages")
    @classmethod
    def last_is_user(cls, messages: list[ChatMessage]) -> list[ChatMessage]:
        if messages[-1].role != "user":
            raise ValueError("The last message must come from the user")
        return messages

    def recent(self) -> list[dict[str, str]]:
        """At most MAX_HISTORY recent messages, starting with a user turn."""
        recent = self.messages[-config.MAX_HISTORY :]
        if recent[0].role == "assistant":
            recent = recent[1:]
        return [m.model_dump() for m in recent]
