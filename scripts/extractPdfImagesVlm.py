#!/usr/bin/env python3
"""
Selective Hybrid PDF Extractor (native text verbatim + VLM descriptions ONLY for
meaningful embedded diagrams/charts/screenshots).

Why this beats full-page VLM on long guides (e.g., 118-page BGS Complete Guide v4):
  - Keeps native PDF prose/numbers/tables 100% verbatim (zero OCR typos, instant)
  - Skips tiny logos/icons (< 200x200 px) and repeated images (appearing > 3 pages)
  - Saves unique visual assets under `data/kb_assets/<docId>/page-<N>-img-<M>.png`
    (resized to max 1280px wide) so Discord `/ask` can attach the actual diagram!
  - Calls your local VLM (OpenAI-compatible LM Studio `/v1` or Ollama `/api/chat`)
    ONLY on unique meaningful images to generate concise searchable descriptions.
  - Emits Markdown with `[ImageAsset: <docId>/page-<N>-img-<M>.png]` markers that
    `utils/ai/ingest.ts` automatically indexes into the `imagePaths` LanceDB column.

Prerequisites (workstation / MacBook only — NOT needed on the Linux server):
    pip install pymupdf pillow requests

Example (LM Studio on this laptop):
    python3 scripts/extractPdfImagesVlm.py \
      "docs/guides/The Complete BGS Guide v4.pdf" \
      docs/guides/bgs-guide-v4.md \
      --doc-id bgs-complete-guide-v4 \
      --host http://127.0.0.1:1234/v1 \
      --model qwen/qwen3.5-9b \
      --resume
"""

import argparse
import base64
import hashlib
import io
import re
import sys
import time
from collections import Counter
from pathlib import Path

try:
    import pymupdf as fitz  # PyMuPDF
except ImportError:
    print("Missing dependency: pip install pymupdf", file=sys.stderr)
    sys.exit(1)

try:
    from PIL import Image
except ImportError:
    print("Missing dependency: pip install pillow", file=sys.stderr)
    sys.exit(1)

try:
    import requests
except ImportError:
    print("Missing dependency: pip install requests", file=sys.stderr)
    sys.exit(1)


IMAGE_PROMPT = """Describe this diagram, chart, table, or screenshot from an Elite Dangerous BGS guide for semantic search.
Include:
- Exact title, labels, axes, thresholds, percentages, arrows, or state transitions shown
- Key numbers/values verbatim
- One concise sentence summarizing what a player learns from this image

Output ONLY the description text (no markdown code fences, no fluff)."""


def strip_thinking(text: str) -> str:
    return re.sub(r"<think>[\s\S]*?</think>", "", text, flags=re.IGNORECASE).strip()


def normalize_image_png(raw_bytes: bytes, max_width: int) -> tuple[bytes, int, int]:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = img.convert("RGB")
        if img.width > max_width:
            ratio = max_width / float(img.width)
            img = img.resize((max_width, max(1, int(img.height * ratio))), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="PNG", optimize=True)
        return buf.getvalue(), img.width, img.height


def describe_image(
    api_mode: str,
    host: str,
    model: str,
    png_bytes: bytes,
    timeout: int,
    api_key: str,
    retries: int = 3,
) -> str:
    b64 = base64.b64encode(png_bytes).decode("ascii")
    last_error: Exception | None = None

    for attempt in range(1, max(1, retries) + 1):
        try:
            if api_mode == "openai":
                base = host.rstrip("/")
                url = f"{base}/chat/completions" if base.endswith("/v1") else f"{base}/v1/chat/completions"
                headers = {"Content-Type": "application/json"}
                if api_key:
                    headers["Authorization"] = f"Bearer {api_key}"
                # Grow max_tokens on retry so reasoning models finish thinking + emit content
                max_tokens = [2048, 3584, 4096][min(attempt - 1, 2)]
                prompt_text = (
                    IMAGE_PROMPT
                    if attempt == 1
                    else f"{IMAGE_PROMPT}\n\n(Be concise — avoid long reasoning and output the final description directly.)"
                )
                payload = {
                    "model": model,
                    "temperature": 0.1 if attempt == 1 else 0.2,
                    "max_tokens": max_tokens,
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": prompt_text},
                                {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}},
                            ],
                        }
                    ],
                }
                resp = requests.post(url, headers=headers, json=payload, timeout=timeout)
                resp.raise_for_status()
                choice = (resp.json().get("choices") or [{}])[0]
                msg = choice.get("message") or {}
                content = strip_thinking(msg.get("content") or "")
                if not content:
                    reason = choice.get("finish_reason") or "unknown"
                    raise RuntimeError(
                        f"Model returned empty content (finish_reason={reason}; max_tokens={max_tokens})."
                    )
                return content

            url = f"{host.rstrip('/')}/api/chat"
            payload = {
                "model": model,
                "stream": False,
                "think": False,
                "messages": [{"role": "user", "content": IMAGE_PROMPT, "images": [b64]}],
                "options": {"temperature": 0.1 if attempt == 1 else 0.2, "num_predict": 1024},
            }
            resp = requests.post(url, json=payload, timeout=timeout)
            resp.raise_for_status()
            content = strip_thinking((resp.json().get("message") or {}).get("content") or "")
            if not content:
                raise RuntimeError("Ollama returned empty content.")
            return content
        except Exception as exc:
            last_error = exc
            if attempt < retries:
                backoff = 3 * (2 ** (attempt - 1))
                print(
                    f"    Attempt {attempt}/{retries} failed ({exc}); retrying in {backoff}s...",
                    flush=True,
                )
                time.sleep(backoff)

    raise last_error or RuntimeError("Image description failed.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Hybrid PDF extractor: native text + selective VLM image captioning.")
    parser.add_argument("input_pdf", help="Path to source PDF")
    parser.add_argument("output_md", help="Path to output Markdown")
    parser.add_argument("--doc-id", required=True, help="Logical document ID (used for asset folder name)")
    parser.add_argument("--assets-root", default="data/kb_assets", help="Root assets folder (default: data/kb_assets)")
    parser.add_argument("--api", choices=["auto", "openai", "ollama"], default="auto")
    parser.add_argument("--host", default="http://127.0.0.1:1234/v1")
    parser.add_argument("--model", default="qwen/qwen3.5-9b")
    parser.add_argument("--api-key", default="")
    parser.add_argument("--min-size", type=int, default=200, help="Skip images smaller than NxN px")
    parser.add_argument("--max-width", type=int, default=1280, help="Resize saved assets to max width")
    parser.add_argument("--max-repeat-pages", type=int, default=3, help="Skip images repeated on >N pages (logos/headers)")
    parser.add_argument("--timeout", type=int, default=180)
    parser.add_argument("--retries", type=int, default=3, help="Retry count per image (default: 3)")
    parser.add_argument("--no-vlm", action="store_true", help="Extract text & images without calling VLM yet")
    parser.add_argument(
        "--recaption-empty",
        action="store_true",
        help="Re-caption ONLY empty '> [Diagram: ]' blocks in existing output_md using already-saved assets",
    )
    args = parser.parse_args()

    api_mode = args.api
    if api_mode == "auto":
        api_mode = "openai" if args.host.rstrip("/").endswith("/v1") else "ollama"

    out_md = Path(args.output_md).expanduser().resolve()
    assets_root = Path(args.assets_root).expanduser().resolve()

    if args.recaption_empty:
        if not out_md.is_file():
            print(f"Markdown file not found: {out_md}", file=sys.stderr)
            sys.exit(1)
        md_text = out_md.read_text(encoding="utf-8")
        pattern = re.compile(r"(\[ImageAsset:\s*([^\]]+?)\s*\]\n> \[Diagram:\s*\])")
        matches = list(pattern.finditer(md_text))
        print(f"Found {len(matches)} empty diagram block(s) in {out_md.name}.")
        if not matches:
            return

        cache: dict[str, str] = {}
        replaced = 0
        t0 = time.time()

        for match in matches:
            rel = match.group(2).strip()
            target_block = match.group(1)
            if rel in cache:
                desc = cache[rel]
            else:
                img_path = assets_root / rel
                if not img_path.is_file():
                    print(f"  Missing asset: {img_path}", flush=True)
                    continue
                tp0 = time.time()
                try:
                    desc = describe_image(
                        api_mode,
                        args.host,
                        args.model,
                        img_path.read_bytes(),
                        args.timeout,
                        args.api_key,
                        retries=args.retries,
                    )
                    desc_one_line = " ".join(desc.split())
                    cache[rel] = desc_one_line
                    desc = desc_one_line
                    print(f"  Captioned {rel} ({len(desc)} chars, {time.time() - tp0:.1f}s)", flush=True)
                except Exception as exc:
                    print(f"  Failed {rel}: {exc}", flush=True)
                    continue

            replacement = f"[ImageAsset: {rel}]\n> [Diagram: {desc}]"
            if target_block in md_text:
                md_text = md_text.replace(target_block, replacement, 1)
                # Save incrementally so progress is never lost if interrupted
                out_md.write_text(md_text, encoding="utf-8")
                replaced += 1

        print(f"Done in {time.time() - t0:.1f}s — filled {replaced}/{len(matches)} caption(s) in {out_md}")
        return

    pdf_path = Path(args.input_pdf).expanduser().resolve()
    assets_dir = assets_root / args.doc_id
    assets_dir.mkdir(parents=True, exist_ok=True)
    out_md.parent.mkdir(parents=True, exist_ok=True)

    doc = fitz.open(str(pdf_path))
    total_pages = len(doc)

    # Pass 1: count image xrefs across pages to skip repeating headers/logos
    xref_page_counts: Counter[int] = Counter()
    for page in doc:
        seen_on_page = set()
        for info in page.get_images(full=True):
            xref = info[0]
            if xref not in seen_on_page:
                seen_on_page.add(xref)
                xref_page_counts[xref] += 1

    print(f"Scanning {pdf_path.name} ({total_pages} pages)...")
    t0 = time.time()
    seen_hashes: dict[str, tuple[str, str]] = {}
    caption_count = 0
    saved_count = 0

    parts: list[str] = []
    for p_idx, page in enumerate(doc):
        page_num = p_idx + 1
        page_text = (page.get_text("text") or "").strip()
        page_blocks = [f"<!-- page:{page_num} -->"]
        if page_text:
            page_blocks.append(page_text)

        img_num = 0
        for info in page.get_images(full=True):
            xref = info[0]
            if xref_page_counts[xref] > args.max_repeat_pages:
                continue
            try:
                extracted = doc.extract_image(xref)
            except Exception:
                continue
            w = int(extracted.get("width", 0))
            h = int(extracted.get("height", 0))
            if w < args.min_size or h < args.min_size:
                continue

            raw_bytes = extracted.get("image") or b""
            digest = hashlib.sha256(raw_bytes).hexdigest()
            if digest in seen_hashes:
                rel_path, desc = seen_hashes[digest]
            else:
                img_num += 1
                png_bytes, out_w, out_h = normalize_image_png(raw_bytes, args.max_width)
                filename = f"page-{page_num}-img-{img_num}.png"
                dest = assets_dir / filename
                dest.write_bytes(png_bytes)
                rel_path = f"{args.doc_id}/{filename}"
                saved_count += 1

                if args.no_vlm:
                    desc = f"Embedded figure ({out_w}x{out_h}px) on page {page_num}."
                else:
                    tp0 = time.time()
                    try:
                        desc = describe_image(
                            api_mode, args.host, args.model, png_bytes, args.timeout, args.api_key, retries=args.retries
                        )
                        caption_count += 1
                        print(f"  Captioned {rel_path} ({out_w}x{out_h}, {time.time() - tp0:.1f}s)", flush=True)
                    except Exception as exc:
                        print(f"  Warning: VLM caption failed for {rel_path}: {exc}", flush=True)
                        desc = f"Embedded figure ({out_w}x{out_h}px) on page {page_num}."

                seen_hashes[digest] = (rel_path, desc)

            page_blocks.append(f"[ImageAsset: {rel_path}]\n> [Diagram: {desc}]")

        parts.append("\n\n".join(page_blocks))

    out_md.write_text("\n\n---\n\n".join(parts) + "\n", encoding="utf-8")
    print(
        f"Done in {time.time() - t0:.1f}s — saved {saved_count} unique image(s) to {assets_dir}, "
        f"captioned {caption_count} via VLM, wrote {out_md}"
    )


if __name__ == "__main__":
    main()
