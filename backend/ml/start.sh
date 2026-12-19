#!/usr/bin/env bash
# Run from backend/ml/
set -e
cd "$(dirname "$0")"
pip install -r requirements.txt -q
python seed_data.py
node sync_mongo_bookings.mjs
python train_model.py
uvicorn parking_chatbot:app --host 0.0.0.0 --port 5050
