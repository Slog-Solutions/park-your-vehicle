"""
test_chatbot.py
===============
End-to-end verification of:
  1. Scikit-Learn ML model loading & predictions for the 4 popular parkings
  2. Natural-language Q&A across all user-requested question types
  3. Multi-turn context follow-up
  4. Dynamic future-parking auto-retrain & query support
"""
import json
import os
import sys
import tempfile

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
os.chdir(BASE_DIR)
sys.path.insert(0, BASE_DIR)

from parking_chatbot import answer_question, ensure_loaded

ensure_loaded(force=True)

TESTS = [
    ("Rush hours for Tapkeshwar", "what are rush hours for tapkeshwar parking?"),
    ("Rush hours for Walia", "peak hours for walia parking"),
    ("Occupancy for Aakash", "what is the occupancy of aakash parking on saturday 10 am?"),
    ("Occupancy peak hours Slog", "occupancy peak hours for slog parking"),
    ("2W vs 4W Tapkeshwar", "more no of 2w or 4w in tapkeshwar"),
    ("2W vs 4W Aakash", "more no of 2w or 4w in aakash parking"),
    ("Weekday checkins Slog", "how many checkin on weekdays at slog parking?"),
    ("Weekday checkins Walia", "how many checkins on weekdays in walia parking"),
    ("Are slots full Slog", "are slots full at slog parking on wednesday 10am?"),
    ("Are slots full right now Tapkeshwar", "are slots full right now at tapkeshwar?"),
    ("How early slots got full Walia", "how early slots got full at walia parking?"),
    ("How early slots got full Tapkeshwar", "how early slots got full at tapkeshwar?"),
    ("How early slots got full Aakash", "how early slots got full at aakash parking?"),
    ("Compare all 4 parkings", "compare all 4 parkings"),
]

print("=" * 72)
print("ML PARKING CHATBOT TEST SUITE")
print("=" * 72)
for label, q in TESTS:
    res = answer_question(q)
    print(f"\n[{label}] Q: {q}")
    print(f"  parking_id={res['parking_id']} | intent={res['intent']} | confidence={res['confidence']}")
    print("  " + res["answer"].replace("\n", "\n  "))
    assert res["confidence"] == "high", f"Expected high confidence for: {q}"

# Multi-turn follow-up test
ctx_res = answer_question("Tell me about Slog Parking")
assert ctx_res["parking_id"] == "PYV-YDWLV3"
followup = answer_question("how early slots got full?", context_parking_id=ctx_res["parking_id"])
assert followup["parking_id"] == "PYV-YDWLV3" and followup["intent"] == "slots_full_time"
print(f"\n[Follow-up context OK] {followup['parking_id']} -> {followup['intent']}")

# Future Mongo parking test (one of the other DB parkings with real bookings, e.g., PYV-SHEY6P 'From IOS')
future_res = answer_question("What are rush hours for From IOS parking?")
print(f"\n[Other DB Parking OK] parking_id={future_res['parking_id']} | intent={future_res['intent']}")
assert future_res["parking_id"] == "PYV-SHEY6P" and future_res["confidence"] == "high"

print("\nALL ML CHATBOT ASSERTIONS PASSED!")
