import { readFileSync } from "node:fs";
import { ctx, DEFAULT_WEIGHTS, resetResumeCache } from "../src/core/ctx.js";
import { parseFloPage } from "../src/core/flo-parser.js";
import { normName } from "../src/core/util.js";

export const fixture = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

// a clean slate for each test: fixed date, default settings, no captured profiles
export function reset(today = "2026-12-21") {
  ctx.today = () => new Date(today);
  ctx.profiles = {};
  ctx.settings = { decay: 0.25 };
  ctx.weights = { ...DEFAULT_WEIGHTS };
  ctx.threshold = 4;
  ctx.board = []; ctx.ballot = [];
  resetResumeCache();
}

export function attach(name, text) {
  ctx.profiles[normName(name)] = { name, parsed: parseFloPage(text).parsed };
  resetResumeCache();
}
