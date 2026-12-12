from datetime import datetime, timezone

from bson import ObjectId

from chatbot.core.db import appointments_collection, doctors_collection


def book_appointment(
    doctor_name: str | None,
    symptoms: str,
    slot_date: str | None = None,
    slot_time: str | None = None,
    doctor_id: str | None = None,
):
    doctor_query = {"name": doctor_name}
    if doctor_id is not None:
        mongo_id = ObjectId(doctor_id) if ObjectId.is_valid(doctor_id) else doctor_id
        doctor_query = {"_id": mongo_id}

    doctor = doctors_collection.find_one(
        doctor_query,
        {"_id": 1, "name": 1, "available": 1, "slots_booked": 1},
    )

    if not doctor:
        return {"status": "failed", "message": "Doctor not found"}

    doctor_name = doctor.get("name") or doctor_name
    if not doctor_name:
        return {"status": "failed", "message": "Selected doctor has no name"}

    if not doctor.get("available", False):
        return {"status": "failed", "message": "Doctor is currently unavailable"}

    slots_booked = doctor.get("slots_booked") or {}
    slot_date = slot_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    slot_time = slot_time or datetime.now(timezone.utc).strftime("%H:%M")

    booked_times = slots_booked.get(slot_date, [])
    if slot_time in booked_times:
        return {"status": "failed", "message": "Selected slot is already booked"}

    booked_times.append(slot_time)
    slots_booked[slot_date] = booked_times

    doctors_collection.update_one(
        {"_id": doctor["_id"]},
        {"$set": {"slots_booked": slots_booked}}
    )

    appointment = {
        "doctor_id": str(doctor["_id"]),
        "doctor_name": doctor_name,
        "symptoms": symptoms,
        "status": "Booked",
        "booked_at": datetime.now(timezone.utc).isoformat(),
        "slot_date": slot_date,
        "slot_time": slot_time,
    }

    appointments_collection.insert_one(appointment)
    return {"status": "success", "details": appointment}
