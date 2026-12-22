
import os
import sys
import re
import importlib.util
import threading
from typing import Literal

from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, ConfigDict, model_validator


# ==========================================
# 1. MODEL CONFIGURATION
# ==========================================

MODEL_NAME = "UT.Bridora Local AI v0.1"

DEFAULT_PACKAGE = (
    r"D:\UTBridora-AI-Lab\model-packages"
    r"\UTBridora-Local-AI-v0.1"
)

MODEL_PACKAGE = Path(
    os.environ.get(
        "UTBRIDORA_MODEL_PACKAGE",
        DEFAULT_PACKAGE
    )
).resolve()

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

inference_lock = threading.Lock()


# ==========================================
# 2. REQUEST SCHEMA
# ==========================================

class DocumentContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(
        min_length=1,
        max_length=64,
        pattern=r"^[A-Za-z0-9_.-]+$"
    )

    page: int | None = Field(
        default=None,
        ge=1
    )

    section: str | None = Field(
        default=None,
        min_length=1,
        max_length=80,
        pattern=r"^[^\[\]\r\n]+$"
    )

    text: str = Field(
        min_length=1,
        max_length=6000
    )

    @model_validator(mode="after")
    def validate_location(self):
        if (self.page is None) == (self.section is None):
            raise ValueError(
                "Provide either page or section"
            )
        return self

    def source_label(self):
        if self.page is not None:
            return f"[{self.id}, trang {self.page}]"

        return f"[{self.id}, {self.section}]"


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(
        min_length=1,
        max_length=1000
    )

    contexts: list[DocumentContext] = Field(
        min_length=1,
        max_length=4
    )


# ==========================================
# RESPONSE SCHEMAS
# ==========================================

class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str


class ReadyResponse(BaseModel):
    status: Literal["ready"]
    model: str
    mode: Literal["local"]
    offline_mode_enabled: bool


class AnalyzeResponse(BaseModel):

    status: Literal["success"]

    model: str

    answer: str

    sources: list[str]

    source_check: Literal[
        "matched",
        "missing",
        "unknown_reference"
    ]

    seconds: float = Field(ge=0)

    generated_tokens: int = Field(ge=0)

# ==========================================
# 3. LOAD LOCAL MODEL RUNTIME
# ==========================================

def load_runtime():
    runtime_path = MODEL_PACKAGE / "run_local_model.py"

    if not runtime_path.is_file():
        raise FileNotFoundError(
            f"Runtime not found: {runtime_path}"
        )

    spec = importlib.util.spec_from_file_location(
        "utbridora_local_runtime",
        runtime_path
    )

    if spec is None or spec.loader is None:
        raise RuntimeError("Cannot import model runtime")

    runtime = importlib.util.module_from_spec(spec)

    sys.modules[spec.name] = runtime
    spec.loader.exec_module(runtime)

    return runtime


# ==========================================
# 4. APPLICATION LIFESPAN
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    app.state.ready = False

    print("=" * 50)
    print("UT.BRIDORA LOCAL AI API")
    print("=" * 50)

    print("Model package:", MODEL_PACKAGE)

    runtime = load_runtime()

    runtime.verify_package()

    tokenizer, model = runtime.load_model()

    app.state.runtime = runtime
    app.state.tokenizer = tokenizer
    app.state.model = model
    app.state.ready = True

    print("UT.BRIDORA LOCAL AI API: READY")

    yield

    app.state.ready = False


# ==========================================
# 5. CREATE FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="UT.Bridora Local AI API",
    description=(
        "Local document analysis using "
        "Qwen2.5-1.5B-Instruct and QLoRA."
    ),
    version="0.1.0",
    lifespan=lifespan
)


# ==========================================
# 6. HEALTH CHECK
# ==========================================

@app.get(
    "/health",
    response_model=HealthResponse
)
def health():

    return {
        "status": "ok",
        "service": "utbridora-document-reader",
        "version": "0.1.0"
    }


# ==========================================
# 7. MODEL READINESS CHECK
# ==========================================

@app.get(
    "/ready",
    response_model=ReadyResponse
)
def ready():

    if not getattr(app.state, "ready", False):
        raise HTTPException(
            status_code=503,
            detail="Model is not ready"
        )

    return {
        "status": "ready",
        "model": MODEL_NAME,
        "mode": "local",
        "offline_mode_enabled": True
    }


# ==========================================
# 8. DOCUMENT ANALYSIS ENDPOINT
# ==========================================

@app.post(
    "/v1/analyze",
    response_model=AnalyzeResponse
)
def analyze(request: AnalyzeRequest):

    if not getattr(app.state, "ready", False):
        raise HTTPException(
            status_code=503,
            detail="Model is not ready"
        )

    if not inference_lock.acquire(blocking=False):
        raise HTTPException(
            status_code=503,
            detail="Model is busy. Please retry."
        )

    try:
        allowed_sources = list(dict.fromkeys(
            item.source_label()
            for item in request.contexts
        ))

        context = "\n\n".join(
            f"{item.source_label()} {item.text}"
            for item in request.contexts
        )

        result = app.state.runtime.analyze_document(
            app.state.tokenizer,
            app.state.model,
            context,
            request.question
        )

        if isinstance(result, dict):
            answer = result["answer"]
            seconds = result["seconds"]
            generated_tokens = result["generated_tokens"]
        else:
            answer, seconds, generated_tokens = result

        cited_sources = [
            source
            for source in allowed_sources
            if source in answer
        ]

        references = re.findall(
            r"\[[^\[\]\n]+\]",
            answer
        )

        unknown_sources = [
            reference
            for reference in references
            if reference not in allowed_sources
        ]

        if unknown_sources:
            source_check = "unknown_reference"

        elif cited_sources:
            source_check = "matched"

        else:
            source_check = "missing"

        return {
            "status": "success",
            "model": MODEL_NAME,
            "answer": answer,
            "sources": cited_sources,
            "source_check": source_check,
            "seconds": round(float(seconds), 3),
            "generated_tokens": int(generated_tokens)
        }

    except ValueError:
        raise HTTPException(
            status_code=422,
            detail="Invalid input or token limit exceeded"
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Local model inference failed"
        )

    finally:
        inference_lock.release()
