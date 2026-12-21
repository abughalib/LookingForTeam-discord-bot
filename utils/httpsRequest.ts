import * as http from "http";
import * as https from "https";
import { AppSettings } from "./settings";

export interface HttpResponseLike {
  ok: boolean;
  status: number | undefined;
  statusText: string | undefined;
  text: () => Promise<string>;
  json: () => Promise<any>;
}

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  maxRetries?: number;
  maxBytes?: number;
}

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function executeSingleRequest(
  url: string,
  options: HttpRequestOptions,
): Promise<HttpResponseLike> {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const isHttp = parsedUrl.protocol === "http:";
    const transport = isHttp ? http : https;
    const timeoutMs = options.timeoutMs ?? AppSettings.DEFAULT_HTTP_TIMEOUT_MS;
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    const port = parsedUrl.port
      ? Number(parsedUrl.port)
      : isHttp
        ? 80
        : 443;

    const reqOptions: https.RequestOptions = {
      hostname: parsedUrl.hostname,
      path: parsedUrl.pathname + parsedUrl.search,
      port,
      method: options.method || "GET",
      headers: options.headers || AppSettings.BOT_HEADER,
    };

    let settled = false;
    const rejectOnce = (error: Error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };

    const req = transport.request(reqOptions, (res) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;

      res.on("data", (chunk: Buffer | string) => {
        const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        totalBytes += bufferChunk.length;
        if (totalBytes > maxBytes) {
          req.destroy();
          rejectOnce(
            new Error(`Response exceeded max size limit (${maxBytes} bytes)`),
          );
          return;
        }
        chunks.push(bufferChunk);
      });

      res.on("end", () => {
        if (settled) return;
        settled = true;
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const ok = res.statusCode
          ? res.statusCode >= 200 && res.statusCode < 300
          : false;
        resolve({
          ok,
          status: res.statusCode,
          statusText: res.statusMessage,
          text: async () => rawBody,
          json: async () => JSON.parse(rawBody),
        });
      });

      res.on("error", (err) => rejectOnce(err));
    });

    req.setTimeout(timeoutMs, () => {
      req.destroy();
      rejectOnce(new Error(`Request timed out after ${timeoutMs}ms: ${url}`));
    });

    req.on("error", (err) => rejectOnce(err));

    if (options.body) {
      req.write(options.body);
    }

    req.end();
  });
}

/**
 * Drop-in http/https.request wrapper that mimics curl's minimal request format,
 * bypassing Cloudflare TLS/bot fingerprint detection that blocks Node's native fetch (undici).
 * Includes timeout, safe UTF-8 decoding, response size guard, and optional transient retries.
 */
export async function httpsRequest(
  url: string,
  options: HttpRequestOptions = {},
): Promise<HttpResponseLike> {
  const method = (options.method || "GET").toUpperCase();
  const maxRetries = options.maxRetries ?? (method === "GET" ? 1 : 0);

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await executeSingleRequest(url, options);
      if (
        response.status !== undefined &&
        RETRYABLE_STATUS_CODES.has(response.status) &&
        attempt < maxRetries
      ) {
        await delay(250 * (attempt + 1));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        await delay(250 * (attempt + 1));
        continue;
      }
    }
  }

  throw lastError;
}
