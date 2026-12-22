
import json

from urllib.request import (
    Request,
    build_opener,
    ProxyHandler
)

from urllib.error import HTTPError, URLError


# ==========================================
# CONFIGURATION
# ==========================================

BASE_URL = "http://127.0.0.1:18092"

TIMEOUT_SECONDS = 120

# Do not use external proxy for local requests
opener = build_opener(ProxyHandler({}))


# ==========================================
# HTTP REQUEST
# ==========================================

def send_request(endpoint, method="GET", payload=None):

    url = BASE_URL + endpoint

    headers = {
        "Accept": "application/json"
    }

    body = None

    if payload is not None:

        body = json.dumps(
            payload,
            ensure_ascii=False
        ).encode("utf-8")

        headers["Content-Type"] = (
            "application/json; charset=utf-8"
        )

    request = Request(
        url=url,
        headers=headers,
        data=body,
        method=method
    )

    try:

        with opener.open(
            request,
            timeout=TIMEOUT_SECONDS
        ) as response:

            content = response.read().decode("utf-8")

            return json.loads(content)

    except HTTPError as error:

        raise RuntimeError(
            f"API returned HTTP {error.code}"
        ) from None

    except (URLError, TimeoutError):

        raise RuntimeError(
            "Cannot connect to Local AI Server "
            "or request timed out."
        ) from None


# ==========================================
# HEALTH CHECK
# ==========================================

def check_health():

    return send_request("/health")


# ==========================================
# READINESS CHECK
# ==========================================

def check_ready():

    return send_request("/ready")


# ==========================================
# ANALYZE DOCUMENT
# ==========================================

def analyze_document(question, contexts):

    payload = {
        "question": question,
        "contexts": contexts
    }

    return send_request(
        endpoint="/v1/analyze",
        method="POST",
        payload=payload
    )


# ==========================================
# DEMO
# ==========================================

def main():

    print("=" * 50)
    print("UT.BRIDORA LOCAL AI CLIENT")
    print("=" * 50)

    try:

        health = check_health()

        print("\nHEALTH CHECK:")
        print(json.dumps(
            health,
            ensure_ascii=False,
            indent=2
        ))

        ready = check_ready()

        print("\nMODEL READINESS:")
        print(json.dumps(
            ready,
            ensure_ascii=False,
            indent=2
        ))

        if ready.get("status") != "ready":
            raise RuntimeError("Model is not ready")

        contexts = [
            {
                "id": "CLIENT001",
                "page": 1,
                "text": (
                    "Website UTBridora sử dụng "
                    "Spring Boot, PostgreSQL, "
                    "Docker Compose và Nginx."
                )
            }
        ]

        question = (
            "Website UTBridora sử dụng "
            "những công nghệ nào?"
        )

        print("\nSending request to Local AI...")

        result = analyze_document(
            question,
            contexts
        )

        print("\n===== AI RESPONSE =====")

        print(json.dumps(
            result,
            ensure_ascii=False,
            indent=2
        ))

        print("\n===== SUMMARY =====")

        print("Answer:", result["answer"])
        print("Sources:", result["sources"])
        print("Source check:", result["source_check"])
        print("Time:", result["seconds"])
        print("Tokens:", result["generated_tokens"])

        if result["source_check"] != "matched":

            print(
                "WARNING: Source references "
                "need manual verification."
            )

        print("\nCLIENT REQUEST SUCCESSFULLY")

    except RuntimeError as error:

        print("\nERROR:", error)

        raise SystemExit(1)


if __name__ == "__main__":
    main()
