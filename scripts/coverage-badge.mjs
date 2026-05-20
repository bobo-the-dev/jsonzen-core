#!/usr/bin/env node
/**
 * Read coverage/coverage-summary.json (emitted by vitest's `json-summary`
 * reporter) and write a brand-colored SVG to docs/badges/coverage.svg.
 *
 * No third-party badge service — the SVG lives in the repo and the README
 * references it via a relative path. Always renders, even for private repos.
 *
 * Color thresholds (line coverage):
 *   >=95   -> brand lime  (#d4ff3a)
 *   >=85   -> mid amber   (#facc15)
 *   < 85   -> red         (#f87171)
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SUMMARY = resolve(ROOT, 'coverage/coverage-summary.json');
const OUT = resolve(ROOT, 'docs/badges/coverage.svg');

const LIME = '#d4ff3a';
const AMBER = '#facc15';
const RED = '#f87171';
const BG = '#0a0a0b';
const LABEL_TEXT = '#ededee';

function colorFor(pct) {
  if (pct >= 95) {
    return LIME;
  }
  if (pct >= 85) {
    return AMBER;
  }
  return RED;
}

function readPct() {
  const raw = readFileSync(SUMMARY, 'utf8');
  const data = JSON.parse(raw);
  const pct = data?.total?.lines?.pct;
  if (typeof pct !== 'number') {
    throw new Error(`coverage-summary.json has no total.lines.pct (read: ${SUMMARY})`);
  }
  return Math.round(pct * 10) / 10;
}

function renderSvg(pct) {
  const text = `${pct}%`;
  const color = colorFor(pct);
  // Hand-tuned widths so the badge matches shields.io "for-the-badge" proportions.
  const labelW = 116;
  const valueW = 88;
  const totalW = labelW + valueW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="28" role="img" aria-label="coverage: ${text}">
  <title>coverage: ${text}</title>
  <rect width="${labelW}" height="28" fill="${BG}"/>
  <rect x="${labelW}" width="${valueW}" height="28" fill="${color}"/>
  <g fill="${LABEL_TEXT}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" font-weight="700" text-anchor="middle">
    <text x="${labelW / 2}" y="18" letter-spacing="1.5">COVERAGE</text>
  </g>
  <g fill="${BG}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11" font-weight="700" text-anchor="middle">
    <text x="${labelW + valueW / 2}" y="18">${text}</text>
  </g>
</svg>
`;
}

function main() {
  const pct = readPct();
  const svg = renderSvg(pct);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, svg, 'utf8');
  process.stdout.write(`coverage badge: ${pct}% -> ${OUT}\n`);
}

main();
