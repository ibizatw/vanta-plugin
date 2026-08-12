#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const DEFAULT_LOCALE = "en";
const DEFAULT_CONTEXT = 14;
const MAX_CONTEXT = 60;
const MAX_MATCHES = 12;
const TIMEOUT_MS = 15_000;

function usage() {
  console.error(
    "Usage: node search-openapi.mjs <query> [--locale en|zh] [--context 1-60] [--offline]",
  );
}

function parseArgs(argv) {
  const options = { locale: DEFAULT_LOCALE, context: DEFAULT_CONTEXT, offline: false };
  const queryParts = [];

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--locale") {
      options.locale = argv[++index];
    } else if (argument === "--context") {
      options.context = Number.parseInt(argv[++index], 10);
    } else if (argument === "--offline") {
      options.offline = true;
    } else if (argument === "--help" || argument === "-h") {
      usage();
      process.exit(0);
    } else {
      queryParts.push(argument);
    }
  }

  const query = queryParts.join(" ").trim();
  if (!query) throw new Error("A search query is required.");
  if (!new Set(["en", "zh"]).has(options.locale)) {
    throw new Error("--locale must be en or zh.");
  }
  if (!Number.isInteger(options.context) || options.context < 1 || options.context > MAX_CONTEXT) {
    throw new Error(`--context must be an integer from 1 to ${MAX_CONTEXT}.`);
  }

  return {
    query,
    ...options,
    url: `https://app.gowarehouse.ai/openapi/${options.locale}/partners_v1.yml`,
  };
}

function normalize(value) {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function matchingLineIndexes(lines, query) {
  const normalizedQuery = normalize(query);
  const terms = query
    .toLocaleLowerCase()
    .split(/\s+/u)
    .map(normalize)
    .filter(Boolean);

  const exact = [];
  const partial = [];

  lines.forEach((line, index) => {
    const normalizedLine = normalize(line);
    if (normalizedLine.includes(normalizedQuery)) {
      exact.push(index);
    } else if (terms.length > 1 && terms.every((term) => normalizedLine.includes(term))) {
      partial.push(index);
    } else if (terms.length === 1 && normalizedLine.includes(terms[0])) {
      partial.push(index);
    }
  });

  return [...exact, ...partial.filter((index) => !exact.includes(index))].slice(0, MAX_MATCHES);
}

function mergeRanges(indexes, context, lineCount) {
  const ranges = indexes
    .map((index) => [Math.max(0, index - context), Math.min(lineCount - 1, index + context)])
    .sort((left, right) => left[0] - right[0]);

  return ranges.reduce((merged, range) => {
    const previous = merged.at(-1);
    if (!previous || range[0] > previous[1] + 1) {
      merged.push(range);
    } else {
      previous[1] = Math.max(previous[1], range[1]);
    }
    return merged;
  }, []);
}

async function fetchText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: { Accept: "text/yaml, text/plain;q=0.9, */*;q=0.1" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`OpenAPI request failed with HTTP ${response.status}.`);
    const body = await response.text();
    if (!/^openapi:\s*["']?3\./mu.test(body)) {
      throw new Error("The response does not look like a GoWarehouse OpenAPI document.");
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

async function loadDocument(options) {
  const bundledPath = fileURLToPath(
    new URL("../references/partners-v1.yml", import.meta.url),
  );

  if (options.offline) {
    return {
      body: await readFile(bundledPath, "utf8"),
      source: bundledPath,
    };
  }

  try {
    return { body: await fetchText(options.url), source: options.url };
  } catch (error) {
    console.error(`Live OpenAPI unavailable (${error.message}); using bundled snapshot.`);
    return {
      body: await readFile(bundledPath, "utf8"),
      source: bundledPath,
    };
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const { body: document, source } = await loadDocument(options);
  const lines = document.split(/\r?\n/u);
  const matches = matchingLineIndexes(lines, options.query);

  console.log(`Source: ${source}`);
  console.log(`Query: ${options.query}`);

  if (matches.length === 0) {
    console.error("No matching OpenAPI lines found. Try an operationId, schema name, field, enum, or shorter topic.");
    process.exitCode = 2;
    return;
  }

  const ranges = mergeRanges(matches, options.context, lines.length);
  ranges.forEach(([start, end], rangeIndex) => {
    if (rangeIndex > 0) console.log("\n---");
    console.log(`Lines ${start + 1}-${end + 1}`);
    for (let index = start; index <= end; index += 1) {
      console.log(`${String(index + 1).padStart(5, " ")} | ${lines[index]}`);
    }
  });
}

main().catch((error) => {
  console.error(`search-openapi: ${error.message}`);
  process.exitCode = 1;
});
