# CareConnect Health Assistant

CareConnect is a web-based healthcare assistant. A user describes their symptoms, and the app uses Google Gemini to estimate reported severity and suggest a medical specialist. It can look up doctors and request an appointment using MongoDB.

> **Important:** This project provides informational support only. It is not a medical diagnosis or a substitute for professional care. In an emergency, contact local emergency services.

## Features

- Chat interface for describing symptoms
- Severity assessment (mild, moderate, or severe) and specialist suggestions
- Doctor recommendations from a MongoDB collection
- Appointment booking for available doctors
- FastAPI backend with interactive API documentation

## Technology

- Python, FastAPI, and Uvicorn
- Google Gemini through LangChain
- MongoDB through PyMongo
- HTML, CSS, and JavaScript frontend

## Run locally

### 1. Set up Python

From the project root, create and activate a virtual environment:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### 2. Configure environment variables

Create a `.env` file in the project root:

```env
GOOGLE_API_KEY=your_google_gemini_api_key
MONGODB_URI=your_mongodb_connection_string
```

Keep `.env` private; do not commit API keys or database credentials to GitHub.

### 3. Prepare MongoDB

The app uses the `prescripto` database, with `doctors` and `appointments` collections. Add doctor documents to `doctors`. The app uses fields such as:

```json
{
  "name": "Example Doctor",
  "speciality": "Cardiology",
  "experience": 10,
  "available": true,
  "slots_booked": {}
}
```

The spelling `speciality` is intentional and must match the application queries.

### 4. Start the server

```powershell
python -m uvicorn chatbot.main:app --reload --host 127.0.0.1 --port 8000
```

Open the frontend at [http://127.0.0.1:8000/ui/](http://127.0.0.1:8000/ui/). The API documentation is at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

## Deploy on Render

Create a **Web Service** from this GitHub repository and configure:

| Setting | Value |
| --- | --- |
| Runtime | Python |
| Root Directory | Leave blank |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn chatbot.main:app --host 0.0.0.0 --port $PORT` |

Add `GOOGLE_API_KEY` and `MONGODB_URI` in the Render service's **Environment** settings. Ensure your MongoDB network access rules allow the Render service to connect. Once deployed, open `https://<your-service-name>.onrender.com/ui/`; the API docs are available at `/docs`.

## Project layout

```text
chatbot/       FastAPI app, chat endpoint, agents, and database tools
frontend/      Static chat interface (HTML, CSS, JavaScript)
requirements.txt
```
