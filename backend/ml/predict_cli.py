"""
predict_cli.py
==============
One-shot CLI wrapper around parking_chatbot.answer_question() used by Node.js
as a zero-downtime fallback if the FastAPI service (:5050) is not running.
"""

import json
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8")

sys.path.insert(0, str(Path(__file__).parent))
from parking_chatbot import answer_question


def main():
    if len(sys.argv) > 1 and sys.argv[1] != "--stdin":
        raw = sys.argv[1]
    else:
        raw = sys.stdin.read().strip()

    if not raw:
        print(json.dumps({"answer": "", "parking_id": None, "intent": "error", "confidence": "low"}))
        return

    req = json.loads(raw)
    res = answer_question(
        req.get("question", ""),
        req.get("parking_name"),
        req.get("context_parking_id"),
    )
    # ensure_ascii=True guarantees safe JSON output across any console encoding
    print(json.dumps(res, ensure_ascii=True))


if __name__ == "__main__":
    main()
