"""Loopback-only PoC API for local document analysis."""

from __future__ import annotations

import importlib.util
import json
import os
import re
import sys
import threading
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

MODEL_NAME = "Qwen/Qwen2.5-1.5B-Instruct"
MODEL_REVISION = "989aa7980e4cf806f80c7fef2b1adb7bc71aa306"
MODEL_PACKAGE = Path(os.environ.get("UTBRIDORA_MODEL_PACKAGE", "")).expanduser().resolve()
inference_lock = threading.Lock()


class DocumentContext(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    page: int | None = Field(default=None, ge=1)
    section: str | None = Field(default=None, min_length=1, max_length=80, pattern=r"^[^\[\]\r\n]+$")
    text: str = Field(min_length=1, max_length=6000)

    @model_validator(mode="after")
    def require_one_location(self):
        if (self.page is None) == (self.section is None):
            raise ValueError("Provide either page or section")
        return self

    def source_label(self) -> str:
        if self.page is not None:
            return f"[{self.id}, trang {self.page}]"
        return f"[{self.id}, {self.section}]"


class AnalyzeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=1, max_length=1000)
    contexts: list[DocumentContext] = Field(min_length=1, max_length=4)


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str


class ReadyResponse(BaseModel):
    status: Literal["ready"]
    model: str
    revision: str
    mode: Literal["local"]
    adapter_loaded: bool
    offline_mode_enabled: bool


class AnalyzeResponse(BaseModel):
    status: Literal["success"]
    model: str
    answer: str
    sources: list[str]
    source_check: Literal["matched", "missing", "unknown_reference"]
    seconds: float = Field(ge=0)
    generated_tokens: int = Field(ge=0)


def load_runtime():
    if not str(MODEL_PACKAGE) or not (MODEL_PACKAGE / "run_local_model.py").is_file():
        raise FileNotFoundError(
            "Set UTBRIDORA_MODEL_PACKAGE to a local package containing run_local_model.py"
        )
    spec = importlib.util.spec_from_file_location(
        "utbridora_local_runtime", MODEL_PACKAGE / "run_local_model.py"
    )
    if spec is None or spec.loader is None:
        raise RuntimeError("Cannot import local model runtime")
    runtime = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = runtime
    spec.loader.exec_module(runtime)
    manifest = json.loads((MODEL_PACKAGE / "manifest.json").read_text(encoding="utf-8"))
    if manifest.get("base_model") != MODEL_NAME or manifest.get("model_revision") != MODEL_REVISION:
        raise RuntimeError("Package model identity/revision does not match this API build")
    return runtime


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.ready = False
    runtime = load_runtime()
    runtime.verify_package()
    tokenizer, model = runtime.load_model()
    app.state.runtime = runtime
    app.state.tokenizer = tokenizer
    app.state.model = model
    app.state.ready = True
    try:
        yield
    finally:
        app.state.ready = False


app = FastAPI(
    title="UTBridora Local AI PoC API",
    version="0.1.0",
    description="Loopback-only local document analysis; no cloud fallback.",
    lifespan=lifespan,
)


@app.get("/health", response_model=HealthResponse)
def health():
    return {"status": "ok", "service": "utbridora-local-model", "version": "0.1.0"}


@app.get("/ready", response_model=ReadyResponse)
def ready():
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=503, detail="Model is not ready")
    return {
        "status": "ready",
        "model": MODEL_NAME,
        "revision": MODEL_REVISION,
        "mode": "local",
        "adapter_loaded": True,
        "offline_mode_enabled": True,
    }


@app.post("/v1/analyze", response_model=AnalyzeResponse)
def analyze(request: AnalyzeRequest):
    if not getattr(app.state, "ready", False):
        raise HTTPException(status_code=503, detail="Model is not ready")
    if not inference_lock.acquire(blocking=False):
        raise HTTPException(status_code=503, detail="Model is busy. Please retry.")
    try:
        context = "\n\n".join(
            f"{item.source_label()} {item.text}" for item in request.contexts
        )
        result = app.state.runtime.analyze_document(
            app.state.tokenizer, app.state.model, context, request.question
        )
        answer = result["answer"]
        allowed_sources = list(dict.fromkeys(item.source_label() for item in request.contexts))
        allowed_ids = {item.id for item in request.contexts}
        cited_sources = [source for source in allowed_sources if source in answer]
        references = re.findall(r"\[[^\[\]\n]+\]", answer)
        reference_ids = {
            reference: reference[1:-1].split(",", 1)[0].strip()
            for reference in references
        }
        unknown = [reference for reference, ref_id in reference_ids.items() if ref_id not in allowed_ids]
        incomplete_known = [
            reference
            for reference, ref_id in reference_ids.items()
            if ref_id in allowed_ids and reference not in allowed_sources
        ]
        if unknown:
            source_check = "unknown_reference"
        elif cited_sources and not incomplete_known:
            source_check = "matched"
        else:
            source_check = "missing"
        return {
            "status": "success",
            "model": MODEL_NAME,
            "answer": answer,
            "sources": cited_sources,
            "source_check": source_check,
            "seconds": round(float(result["seconds"]), 3),
            "generated_tokens": int(result["generated_tokens"]),
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid input or token limit exceeded") from exc
    except Exception as exc:
        # Keep internal exception text and input documents out of client responses.
        raise HTTPException(status_code=500, detail="Local model inference failed") from exc
    finally:
        inference_lock.release()
