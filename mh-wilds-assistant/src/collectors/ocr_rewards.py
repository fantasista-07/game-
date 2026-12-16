"""バウンティ報酬画像から Claude Vision API でアイテム情報を抽出する。"""
import base64
import json
import os
import re
from typing import Optional

import requests

HEADERS = {"User-Agent": "mh-wilds-assistant/1.0"}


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


PROMPT = (
    "これはモンスターハンターワイルズの配信バウンティ投稿のスクリーンショットです。"
    "報酬として入手できるアイテム名と個数をすべて抽出してください。\n"
    "JSON配列のみ返してください（他のテキスト不要）:\n"
    '[{"item": "アイテム名", "count": 数量}, ...]\n'
    "報酬情報が見つからない場合は [] を返してください。"
)


def extract_rewards(image_urls: list[str]) -> Optional[list[dict]]:
    """画像URLリストからバウンティ報酬アイテムを抽出する。ANTHROPIC_API_KEY が必要。"""
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key or not image_urls:
        return None

    try:
        import anthropic
    except ImportError:
        print("  [OCR] anthropic パッケージ未インストール。スキップ。")
        return None

    image_parts = []
    for url in image_urls:
        b64 = _download_b64(url)
        if b64:
            image_parts.append({
                "type": "image",
                "source": {"type": "base64", "media_type": _media_type(url), "data": b64},
            })

    if not image_parts:
        return None

    client = anthropic.Anthropic(api_key=api_key)
    try:
        response = client.messages.create(
            model="claude-haiku-5-5",
            max_tokens=512,
            messages=[{"role": "user", "content": image_parts + [{"type": "text", "text": PROMPT}]}],
        )
        text = response.content[0].text.strip()
        m = re.search(r"\[.*?\]", text, re.DOTALL)
        if m:
            parsed = json.loads(m.group())
            if isinstance(parsed, list):
                return parsed
    except Exception as e:
        print(f"  [OCR] エラー: {e}")

    return None
