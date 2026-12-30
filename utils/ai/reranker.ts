/**
 * Pluggable reranker layer for Hybrid RAG candidates.
 *
 * Defaults to `NoopReranker` (uses LanceDB RRF scores with zero extra RAM).
 * Set `AI_RERANKER=onnx` (with `@huggingface/transformers` installed) to run
 * a lightweight local CPU cross-encoder such as `Xenova/ms-marco-MiniLM-L-6-v2`.
 */

export interface RerankCandidate {
  id: string;
  text: string;
  searchText?: string;
  rrfScore?: number;
  distance?: number;
  [key: string]: unknown;
}

export interface ScoredCandidate<T extends RerankCandidate = RerankCandidate> {
  item: T;
  /** Normalized relevance score in [0, 1]. Higher is better. */
  score: number;
  /** Raw logit / pre-normalization score when available. */
  rawScore: number;
  source: "rrf" | "onnx";
}

export interface Reranker {
  readonly name: string;
  rerank<T extends RerankCandidate>(
    query: string,
    candidates: T[],
    topK: number,
  ): Promise<ScoredCandidate<T>[]>;
}

export function sigmoid(x: number): number {
  if (!Number.isFinite(x)) return 0;
  if (x >= 20) return 1;
  if (x <= -20) return 0;
  return 1 / (1 + Math.exp(-x));
}

/**
 * Computes a normalized [0, 1] score for RRF / distance candidates when no
 * cross-encoder is enabled.
 */
function fallbackCandidateScore(
  candidate: RerankCandidate,
  rankIndex: number,
  total: number,
): number {
  if (typeof candidate.rrfScore === "number" && Number.isFinite(candidate.rrfScore)) {
    // LanceDB RRFReranker scores typically sit around 0.01–0.033 (k=60).
    // Scale smoothly without clipping multiple top hits to 1.000 so priority,
    // recency, and cross-subquery bonuses can differentiate them cleanly.
    return Math.min(0.95, Math.max(0, candidate.rrfScore * 20));
  }
  if (typeof candidate.distance === "number" && Number.isFinite(candidate.distance)) {
    // L2/cosine distance: lower is better. Map [0, 2] -> [1, 0].
    return Math.min(1, Math.max(0, 1 - candidate.distance / 2));
  }
  if (total <= 1) return 1;
  return Math.max(0, 1 - rankIndex / total);
}

/**
 * Pass-through reranker preserving LanceDB RRF fusion order (zero extra RAM).
 */
export class NoopReranker implements Reranker {
  readonly name = "noop-rrf";

  async rerank<T extends RerankCandidate>(
    _query: string,
    candidates: T[],
    topK: number,
  ): Promise<ScoredCandidate<T>[]> {
    const scored = candidates.map((item, idx) => {
      const score = fallbackCandidateScore(item, idx, candidates.length);
      return {
        item,
        score,
        rawScore: item.rrfScore ?? score,
        source: "rrf" as const,
      };
    });
    return scored.slice(0, Math.max(0, topK));
  }
}

/**
 * Optional local CPU cross-encoder reranker via `@huggingface/transformers`.
 * Dynamically imported so the dependency stays strictly opt-in for tight RAM servers.
 */
export class LocalOnnxReranker implements Reranker {
  readonly name: string;
  private readonly modelId: string;
  private tokenizer: any = null;
  private model: any = null;
  private loadPromise: Promise<void> | null = null;

  constructor(
    modelId: string = process.env.AI_RERANKER_MODEL ??
      "Xenova/ms-marco-MiniLM-L-6-v2",
  ) {
    this.modelId = modelId;
    this.name = `onnx:${modelId}`;
  }

  private async ensureLoaded(): Promise<void> {
    if (this.model && this.tokenizer) return;
    if (this.loadPromise) return this.loadPromise;

    this.loadPromise = (async () => {
      // Dynamic import avoids hard dependency when AI_RERANKER=none
      const moduleName = "@huggingface/transformers";
      const transformers: any = await import(moduleName);
      const { AutoTokenizer, AutoModelForSequenceClassification } = transformers;

      console.log(`[Reranker] Loading local ONNX model: ${this.modelId}...`);
      this.tokenizer = await AutoTokenizer.from_pretrained(this.modelId);
      this.model = await AutoModelForSequenceClassification.from_pretrained(
        this.modelId,
        {
          device: "cpu",
          dtype: "q8",
        },
      );
      console.log(`[Reranker] Loaded ${this.modelId} on CPU.`);
    })().catch((err) => {
      this.loadPromise = null;
      throw err;
    });

    return this.loadPromise;
  }

  async rerank<T extends RerankCandidate>(
    query: string,
    candidates: T[],
    topK: number,
  ): Promise<ScoredCandidate<T>[]> {
    if (candidates.length === 0 || topK <= 0) return [];
    await this.ensureLoaded();

    const texts = candidates.map((c) =>
      (c.searchText ?? c.text).slice(0, 1500),
    );
    const pairs = texts.map((text) => [query, text]);
    const inputs = await this.tokenizer(pairs, {
      padding: true,
      truncation: true,
      max_length: 512,
    });
    const output = await this.model(inputs);
    const logitsData: Float32Array | number[] = output?.logits?.data ?? [];

    const scored = candidates.map((item, idx) => {
      const rawScore = Number(logitsData[idx] ?? -10);
      return {
        item,
        rawScore,
        score: sigmoid(rawScore),
        source: "onnx" as const,
      };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, Math.max(0, topK));
  }
}

/**
 * Computes a bounded priority/recency multiplier in [0.92, 1.25] so newer or
 * higher-version documents win ties without letting irrelevant new docs beat
 * genuinely relevant older ones.
 */
export function computePriorityRecencyMultiplier(
  item: RerankCandidate,
  nowMs: number = Date.now(),
): number {
  const rawPriority = Number(item.priority ?? 5);
  const clampedPriority = Number.isFinite(rawPriority)
    ? Math.min(10, Math.max(1, rawPriority))
    : 5;
  // Map priority 1..10 -> -0.08..+0.12 (priority 5 = 0.0)
  const priorityBonus = ((clampedPriority - 5) / 5) * 0.12;

  let recencyBonus = 0;
  const pub = typeof item.publishedAt === "string" ? item.publishedAt.trim() : "";
  if (pub) {
    const ts = Date.parse(pub);
    if (Number.isFinite(ts)) {
      const ageDays = Math.max(0, (nowMs - ts) / (24 * 60 * 60 * 1000));
      // Smooth exponential decay (~1.5 year half-life) up to +0.10
      recencyBonus = 0.1 * Math.exp(-ageDays / 540);
    }
  }

  const rawVersion = Number(item.version ?? 1);
  // Tiny monotonic version tie-breaker (up to +0.03)
  const versionBonus =
    Number.isFinite(rawVersion) && rawVersion > 1
      ? Math.min(0.03, Math.log10(rawVersion) * 0.01)
      : 0;

  return Math.min(1.25, Math.max(0.92, 1 + priorityBonus + recencyBonus + versionBonus));
}

/**
 * Re-sorts scored candidates after applying the bounded version/priority/recency
 * multiplier while keeping scores clamped to [0, 1].
 */
export function applyPriorityRecencyBoost<T extends RerankCandidate>(
  scored: ScoredCandidate<T>[],
  nowMs: number = Date.now(),
): ScoredCandidate<T>[] {
  return scored
    .map((entry) => {
      const mult = computePriorityRecencyMultiplier(entry.item, nowMs);
      return {
        ...entry,
        score: Math.min(1, Math.max(0, entry.score * mult)),
      };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Filters out weak candidates below `minScore`.
 * Returns `{ accepted, bestScore }` so callers can gate fallback to web search.
 */
export function applyScoreGate<T extends RerankCandidate>(
  scored: ScoredCandidate<T>[],
  minScore: number,
): { accepted: ScoredCandidate<T>[]; bestScore: number; confident: boolean } {
  if (scored.length === 0) {
    return { accepted: [], bestScore: 0, confident: false };
  }
  const bestScore = scored[0].score;
  const accepted = scored.filter((entry) => entry.score >= minScore);
  return {
    accepted,
    bestScore,
    confident: accepted.length > 0 && bestScore >= minScore,
  };
}

let cachedReranker: Reranker | null = null;

export function getRerankerMinScore(reranker: Reranker): number {
  const configured = Number(process.env.AI_RERANK_MIN_SCORE);
  if (Number.isFinite(configured) && configured >= 0 && configured <= 1) {
    return configured;
  }
  // Default thresholds calibrated per scorer scale
  return reranker.name.startsWith("onnx:") ? 0.35 : 0.3;
}

export function getReranker(): Reranker {
  if (cachedReranker) return cachedReranker;

  const mode = (process.env.AI_RERANKER ?? "none").trim().toLowerCase();
  if (mode === "onnx") {
    cachedReranker = new LocalOnnxReranker();
  } else {
    cachedReranker = new NoopReranker();
  }
  return cachedReranker;
}

/** Resets cached reranker (useful for tests or config reloads). */
export function resetRerankerCache(): void {
  cachedReranker = null;
}
