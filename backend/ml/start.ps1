# Run from backend/ml/ (Windows PowerShell)
Set-Location $PSScriptRoot
pip install -r requirements.txt -q
python seed_data.py
node sync_mongo_bookings.mjs
python train_model.py
python -m uvicorn parking_chatbot:app --host 0.0.0.0 --port 5050
