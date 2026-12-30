#!/usr/bin/env python3
"""
Convert image-heavy Elite Dangerous PDFs (tables, flowcharts, diagrams, infographics)
into clean Markdown using a local Vision-Language Model on either:
  - **OpenAI-compatible server** (LM Studio, vLLM, etc.), e.g. `qwen/qwen3.5-9b` at `http://127.0.0.1:1234/v1`
  - **Ollama** (`/api/chat`), e.g. `qwen3-vl:8b` or `gemma3:12b` at `http://localhost:11434`

Prerequisites (on your workstation/MacBook only — NOT needed on the Linux server):
    pip install pymupdf requests

Examples:
    # LM Studio (auto-detected via /v1):
    python3 scripts/pdfToMarkdownVlm.py "docs/guides/The Complete BGS Guide v4.pdf" docs/guides/bgs-guide-v4.md \
        --host http://127.0.0.1:1234/v1 --model qwen/qwen3.5-9b --resume

    # Ollama:
    python3 scripts/pdfToMarkdownVlm.py "docs/guides/The Complete BGS Guide v4.pdf" docs/guides/bgs-guide-v4.md \
        --host http://localhost:11434 --model qwen3-vl:8b --resume
"""

import argparse
import base64
import re
import sys
import time
from pathlib import Path

try:
    import fitz  # PyMuPDF
except ImportError:
    print("Missing dependency: pip install pymupdf", file=sys.stderr)
    sys.exit(1)

try:
    import requests
except ImportError:
    print("Missing dependency: pip install requests", file=sys.stderr)
    sys.exit(1)


SYSTEM_PROMPT = """Convert this Elite Dangerous guide PDF page accurately into clean GitHub-Flavored Markdown.

Rules:
1. Preserve all headings (#, ##, ###), bullet lists, numbers, and tables in proper Markdown format.
2. For EVERY diagram, chart, flowchart, icon table, or infographic, write a clear inline block:
   > [Diagram: <detailed description of all labels, arrows, thresholds, and relationships shown>]
3. Keep exact Elite Dangerous terminology, acronyms, percentages, distances, and caps verbatim.
4. Omit repeating page footers/headers and lone page numbers.
5. Output ONLY the Markdown for this page — no commentary or wrapping code fences.
"""


def strip_thinking(text: str) -> str:
    return re.sub(r"<think>[\s\S]*?</think>", "", text, flags=re.IGNORECASE).strip()


def render_page_png_base64(page: fitz.Page, dpi: int) -> str:
    zoom = dpi / 72.0
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    return base64.b64encode(pix.tobytes("png")).decode("ascii")


def transcribe_page_ollama(
    host: str,
    model: str,
    image_b64: str,
    timeout: int,
) -> str:
    url = f"{host.rstrip('/')}/api/chat"
    payload = {
        "model": model,
        "stream": False,
        "think": False,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": "Transcribe this page to clean Markdown with all tables and diagram descriptions.",
                "images": [image_b64],
            },
        ],
        "options": {
            "temperature": 0.1,
            "num_predict": 2048,
        },
    }
    resp = requests.post(url, json=payload, timeout=timeout)
    resp.raise_for_status()
    data = resp.json()
    return strip_thinking((data.get("message") or {}).get("content", ""))


def transcribe_page_openai(
    host: str,
    model: str,
    image_b64: str,
    timeout: int,
    api_key: str,
) -> str:
    base = host.rstrip("/")
    url = f"{base}/chat/completions" if base.endswith("/v1") else f"{base}/v1/chat/completions"
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    payload = {
        "model": model,
        "temperature": 0.1,
        "max_tokens": 2048,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": "Transcribe this page to clean Markdown with all tables and diagram descriptions.",
                    },
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/png;base64,{image_b64}"},
                    },
                ],
            },
        ],
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=timeout)
    resp.raise_for_status()
    data = resp.json()
    choices = data.get("choices") or []
    content = (choices[0].get("message") or {}).get("content", "") if choices else ""
    return strip_thinking(content)


def load_existing_pages(out_path: Path) -> set[int]:
    if not out_path.is_file():
        return set()
    text = out_path.read_text(encoding="utf-8")
    return {int(m.group(1)) for m in re.finditer(r"<!--\s*page:(\d+)\s*-->", text)}


def main() -> None:
    parser = argparse.ArgumentParser(description="Convert PDF pages to Markdown using a local VLM.")
    parser.add_argument("input_pdf", help="Path to source PDF file")
    parser.add_argument("output_md", help="Path to write output Markdown file")
    parser.add_argument("--api", choices=["auto", "openai", "ollama"], default="auto", help="Backend API format")
    parser.add_argument("--model", default="qwen/qwen3.5-9b", help="VLM model ID")
    parser.add_argument("--host", default="http://127.0.0.1:1234/v1", help="API base URL")
    parser.add_argument("--api-key", default="", help="Optional Bearer token for OpenAI-compatible endpoints")
    parser.add_argument("--dpi", type=int, default=160, help="Render DPI (default: 160)")
    parser.add_argument("--start-page", type=int, default=1, help="1-based start page")
    parser.add_argument("--end-page", type=int, default=0, help="1-based end page (0 = last page)")
    parser.add_argument("--timeout", type=int, default=180, help="Per-page timeout seconds")
    parser.add_argument("--resume", action="store_true", help="Skip pages already present in output_md")
    args = parser.parse_args()

    api_mode = args.api
    if api_mode == "auto":
        api_mode = "openai" if args.host.rstrip("/").endswith("/v1") else "ollama"

    pdf_path = Path(args.input_pdf).expanduser().resolve()
    out_path = Path(args.output_md).expanduser().resolve()
    if not pdf_path.is_file():
        print(f"PDF not found: {pdf_path}", file=sys.stderr)
        sys.exit(1)

    doc = fitz.open(str(pdf_path))
    total = len(doc)
    start_idx = max(0, args.start_page - 1)
    end_idx = total if args.end_page <= 0 else min(total, args.end_page)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    done_pages = load_existing_pages(out_path) if args.resume else set()
    if not args.resume and out_path.exists():
        out_path.write_text("", encoding="utf-8")

    print(
        f"Converting {pdf_path.name} pages {start_idx + 1}-{end_idx}/{total} "
        f"via {api_mode} ({args.model} @ {args.host})..."
    )
    if done_pages:
        print(f"  Resuming: skipping {len(done_pages)} already-transcribed page(s).")

    t0 = time.time()
    for idx in range(start_idx, end_idx):
        page_num = idx + 1
        if page_num in done_pages:
            continue

        tp0 = time.time()
        img_b64 = render_page_png_base64(doc[idx], args.dpi)
        if api_mode == "openai":
            md = transcribe_page_openai(args.host, args.model, img_b64, args.timeout, args.api_key)
        else:
            md = transcribe_page_ollama(args.host, args.model, img_b64, args.timeout)

        block = f"<!-- page:{page_num} -->\n\n{md}\n\n---\n\n"
        with out_path.open("a", encoding="utf-8") as fh:
            fh.write(block)

        elapsed = time.time() - tp0
        print(f"  Page {page_num}/{end_idx} done ({len(md)} chars, {elapsed:.1f}s)", flush=True)

    print(f"Saved Markdown to {out_path} in {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
