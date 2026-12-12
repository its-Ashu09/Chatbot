import httpx
from langchain_google_genai import ChatGoogleGenerativeAI
from dotenv import load_dotenv

load_dotenv()


class IPv4HTTPTransport(httpx.BaseTransport, httpx.AsyncBaseTransport):
    def __init__(self):
        self._sync_transport = httpx.HTTPTransport(local_address="0.0.0.0")
        self._async_transport = httpx.AsyncHTTPTransport(local_address="0.0.0.0")

    def handle_request(self, request):
        return self._sync_transport.handle_request(request)

    def close(self):
        self._sync_transport.close()

    async def handle_async_request(self, request):
        return await self._async_transport.handle_async_request(request)

    async def aclose(self):
        await self._async_transport.aclose()


def get_llm():
    return ChatGoogleGenerativeAI(
        model="gemini-2.5-flash",
        temperature=0.2,
        client_args={"transport": IPv4HTTPTransport()},
    )
