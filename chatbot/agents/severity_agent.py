from typing import Literal

from pydantic import BaseModel
from langchain_core.prompts import PromptTemplate


class SeverityAssessment(BaseModel):
    severity: Literal["Mild", "Moderate", "Severe"]
    risk_reason: str
    recommended_specialist: str


severity_prompt = PromptTemplate(
    input_variables=["symptoms"],
    template="""
You are a medical triage assistant. Assess the reported symptoms and classify
their severity as Mild, Moderate, or Severe. Give a short reason and recommend
the most relevant specialist.

Symptoms:
{symptoms}
"""
)


def detect_severity(llm, symptoms: str) -> dict[str, str]:
    structured_llm = llm.with_structured_output(
        SeverityAssessment,
        method="json_schema",
    )
    result = (severity_prompt | structured_llm).invoke({"symptoms": symptoms})
    return result.model_dump()
