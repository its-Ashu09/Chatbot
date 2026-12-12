from typing import List

from langchain_classic.agents import AgentExecutor, create_tool_calling_agent
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tools import tool

from chatbot.tools.doctor_tool import fetch_doctors_by_speciality
from chatbot.tools.appointment_tool import book_appointment


# ---------- TOOLS ----------

@tool
def fetch_doctors_tool(specialities: List[str]):
    """Fetch doctors based on medical specialities."""
    return fetch_doctors_by_speciality(specialities)


@tool
def book_appointment_tool(doctor_name: str, symptoms: str):
    """Book an appointment only if the selected doctor has a free slot."""
    return book_appointment(doctor_name, symptoms)


# ---------- AGENT ----------

def get_appointment_agent(llm):

    tools = [fetch_doctors_tool, book_appointment_tool]

    prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            "You are a healthcare assistant that books doctor appointments. "
            "Always check doctor availability and free slots before booking. "
            "If the doctor has no free slot, do not claim a booking and report the failure clearly."
        ),
        ("human", "{input}"),
        ("placeholder", "{agent_scratchpad}")
    ])

    agent = create_tool_calling_agent(
        llm=llm,
        tools=tools,
        prompt=prompt
    )

    return AgentExecutor(
        agent=agent,
        tools=tools,
        verbose=True
    )
