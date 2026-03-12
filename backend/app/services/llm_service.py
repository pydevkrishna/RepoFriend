import json

from google import genai
from google.genai import types

from app.config import get_settings
from app.models.schemas import RepositorySummaryPayload
from app.utils.prompts import (
    NOT_FOUND_RESPONSE,
    build_change_analysis_prompt,
    build_code_review_prompt,
    build_rag_prompt,
    build_summary_prompt,
)


class GeminiLLMService:
    def __init__(self) -> None:
        self.settings = get_settings()
        self.client = genai.Client(api_key=self.settings.gemini_api_key)

    async def _generate_text(
        self,
        prompt: str,
        *,
        max_output_tokens: int = 1024,
        temperature: float = 0.1,
    ) -> str:
        response = await self.client.aio.models.generate_content(
            model=self.settings.gemini_generation_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                temperature=temperature,
                top_p=0.8,
                max_output_tokens=max_output_tokens,
            ),
        )
        return (response.text or "").strip()

    async def generate_grounded_answer(self, question: str, context: str) -> str:
        prompt = build_rag_prompt(question=question, context=context)
        text = await self._generate_text(prompt)
        return text or NOT_FOUND_RESPONSE

    async def generate_repository_summary(self, repository_name: str, context: str) -> RepositorySummaryPayload:
        prompt = build_summary_prompt(repository_name=repository_name, context=context)
        text = await self._generate_text(prompt, max_output_tokens=2048, temperature=0.2)
        payload = self._extract_json_payload(text)
        if payload is None:
            return RepositorySummaryPayload(architecture_overview=text or NOT_FOUND_RESPONSE)

        try:
            return RepositorySummaryPayload.model_validate(payload)
        except Exception:
            return RepositorySummaryPayload(architecture_overview=text or NOT_FOUND_RESPONSE)

    async def generate_change_analysis(self, repository_name: str, comparison_context: str) -> str:
        prompt = build_change_analysis_prompt(
            repository_name=repository_name,
            comparison_context=comparison_context,
        )
        text = await self._generate_text(prompt, max_output_tokens=1536, temperature=0.2)
        return text or NOT_FOUND_RESPONSE

    async def generate_code_review(self, repository_name: str, review_type: str, review_context: str) -> str:
        prompt = build_code_review_prompt(
            repository_name=repository_name,
            review_type=review_type,
            review_context=review_context,
        )
        text = await self._generate_text(prompt, max_output_tokens=1800, temperature=0.2)
        return text or NOT_FOUND_RESPONSE

    def _extract_json_payload(self, text: str) -> dict | None:
        normalized = text.strip()
        if normalized.startswith("```"):
            normalized = normalized.strip("`")
            if normalized.startswith("json"):
                normalized = normalized[4:].strip()

        start = normalized.find("{")
        end = normalized.rfind("}")
        if start == -1 or end == -1 or end <= start:
            return None

        try:
            return json.loads(normalized[start : end + 1])
        except json.JSONDecodeError:
            return None
