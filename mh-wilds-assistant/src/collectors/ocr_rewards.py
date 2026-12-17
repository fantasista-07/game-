"""バウンティ報酬画像から Gemini Vision API でアイテム情報を抽出する。"""
import base64
import json
import os
from typing import Optional

import requests

HEADERS = {"User-Agent": "mh-wilds-assistant/1.0"}
GEMINI_MODEL = "gemini-3.5-flash-lite"
GEMINI_ENDPOINT = (
    "https://generativelanguage.googleapis.com/v1beta/models"
    "/{model}:generateContent?key={key}"
)

PROMPT = (
    "この画像はモンスターハンターワイルズの配信バウンティ報酬のスクリーンショットです。"
    "入手できる報酬アイテムの名前と個数を全て読み取ってください。"
)

RESPONSE_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "item": {"type": "STRING"},
            "count": {"type": "INTEGER"},
        },
        "required": ["item", "count"],
    },
}


def _download_b64(url: str) -> Optional[str]:
    try:
        r = requests.get(url, timeout=20, headers=HEADERS)
        r.raise_for_status()
        return base64.standard_b64encode(r.content).decode()
    except Exception:
        return None


def _media_type(url: str) -> str:
    for ext, mime in (("@jpeg", "image/jpeg"), (".jpg", "image/jpeg"),
                      ("@png", "image/png"), ("@webp", "image/webp")):
        if ext in url:
            return mime
    return "image/jpeg"


def extract_rewards(image_urls: list[str]) -> Optional[list[dict]]:
    """画像URLリストからバウンティ報酬アイテムを抽出する。GEMINI_API_KEY が必要。"""
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key or not image_urls:
        return None

    image_parts = []
    for url in image_urls[:4]:
        b64 = _download_b64(url)
        if b64:
            image_parts.append({"inlineData": {"mimeType": _media_type(url), "data": b64}})

    if not image_parts:
        return None

    body = {
        "contents": [{"parts": image_parts + [{"text": PROMPT}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": RESPONSE_SCHEMA,
        },
    }

    try:
        res = requests.post(
            GEMINI_ENDPOINT.format(model=GEMINI_MODEL, key=api_key),
            json=body,
            timeout=30,
            headers=HEADERS,
        )
        res.raise_for_status()
        text = res.json()["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
        if isinstance(parsed, list):
            return parsed
    except Exception as e:
        print(f"  [OCR] エラー: {e}")

    return None
