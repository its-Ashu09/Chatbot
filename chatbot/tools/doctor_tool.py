from chatbot.core.db import doctors_collection

def fetch_doctors_by_speciality(specialities):
    """
    Fetch top 3 doctors based on speciality list
    """
    # If user passes a single string, convert it to a list
    if isinstance(specialities, str):
        specialities = [specialities]

    doctors = list(
        doctors_collection.find(
            {"speciality": {"$in": specialities}},
            {
                "_id": 1,
                "name": 1,
                "speciality": 1,
                "experience": 1,
                "available": 1,
            },
        ).limit(3)
    )
    return [
        {
            "doctor_id": str(doctor["_id"]),
            "name": doctor.get("name"),
            "speciality": doctor.get("speciality"),
            "experience": doctor.get("experience"),
            "available": doctor.get("available"),
        }
        for doctor in doctors
    ]

