
import asyncio

from bson import ObjectId
from fastapi import APIRouter
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from chatbot.core.llm import get_llm
from chatbot.agents.severity_agent import detect_severity
from chatbot.core.specialist_mapper import map_specialist
from chatbot.tools.appointment_tool import book_appointment
from chatbot.tools.doctor_tool import fetch_doctors_by_speciality

router = APIRouter()


def _json_safe_response(content: dict) -> JSONResponse:
    return JSONResponse(
        content=jsonable_encoder(content, custom_encoder={ObjectId: str})
    )


# REQUEST SCHEMA 

class ChatRequest(BaseModel):
    symptoms: str
    book: bool | None = None
    doctor_id: str | None = None


#  ENDPOINT 

@router.post("/chat")
async def chat_endpoint(payload: ChatRequest):
    if payload.book is True:
        if not payload.doctor_id:
            return _json_safe_response(
                {
                    "booking_status": {
                        "status": "failed",
                        "message": "Select a doctor before booking.",
                    }
                }
            )

        booking_result = await asyncio.to_thread(
            book_appointment,
            None,
            payload.symptoms,
            doctor_id=payload.doctor_id,
        )
        return _json_safe_response({"booking_status": booking_result})

    if payload.book is False:
        return _json_safe_response(
            {"booking_status": "User declined appointment booking"}
        )

    llm = await asyncio.to_thread(get_llm)

    #  Detect severity
    severity_result = await asyncio.to_thread(detect_severity, llm, payload.symptoms)

    if isinstance(severity_result, str):
        import json
        severity_result = json.loads(severity_result)

    #  Map specialist
    specialists = await asyncio.to_thread(map_specialist, severity_result)

    #  Fetch doctors
    doctors = await asyncio.to_thread(fetch_doctors_by_speciality, specialists)

    response = {
        "severity": severity_result,
        "recommended_specialists": specialists,
        "recommended_doctors": doctors
    }

  
    if severity_result.get("severity", "").lower() == "severe" and payload.book is None:
        response["next_step"] = (
            "Your condition seems severe. "
            "Do you want to book an appointment now?"
        )
        response["expected_input"] = {"book": [True, False]}
        return _json_safe_response(response)

    return _json_safe_response(response)
