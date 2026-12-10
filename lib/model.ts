// Token Radar's model, radar-3-fitted: a peer-fitted implied value for every pre-token protocol.
//
// The snapshot is the only input. The model never special-cases a name: the same functions score
// every row, and every number on a row can be traced back to the snapshot's own figures.
//
//   size curve      log(mcap) ~ a + b·log(tvl) + c·age_years + d·growth, fitted by Huber-IRLS on
//                   the live-token peers (a market cap on record). The curve is the value model:
//                   a protocol's implied value is exp(the curve's prediction). The old peer-median
//                   multiple survives as the starter — the naive estimate the curve must beat in
//                   held-out tests — and as the fallback when the curve cannot be fit.
//   held-out test   5-fold cross-validation over the live peers (deterministic folds by slug):
//                   the curve's median multiplicative miss against the starter's. Plus a
//                   walk-forward split by listing date (fit before 2025-01-01, test after it).
//   token odds      a logistic model, fitted by IRLS on the snapshot itself: the label is whether
//                   a protocol records a token, the drivers are its category's token share, its
//                   scale, its growth and its age. The 0-100 score is 100 × the fitted probability.
//                   Validated by 5-fold CV with out-of-fold category shares (the share is computed
//                   from the train fold only, so the label cannot leak through it), reported as
//                   AUC and Brier against the old hand-weighted score on the same folds, plus a
//                   label-shuffle placebo that must come back near 0.5.
//   bootstrap       200 resamples of the live peers (fixed-seed mulberry32), the curve refit each
//                   time: every row's implied range is the p10–p90 of its bootstrap values.
//   coverage        every rankable protocol is ranked: the watchlist (40) plus every other
//                   rankable protocol, below the floor (138) and above it (60) — 198 rows. The
//                   ledger accounts for all 758 protocols: ranked, excluded with a reason, or
//                   live-token and set aside as the peer set.
//   farm verdict    Farm / Watch / Low priority, from the odds score and the implied value against
//                   the cost of farming: capital by TVL tier plus gas over the hold window. A big
//                   implied value with weak launch signal is a Watch, not a Farm.
//
// The board covers the whole watchlist (the floor, never a ceiling) plus every other rankable
// pre-token protocol: not a CEX, Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking or
// Restaked BTC category, not a versioned pool name, no whole word wrapped / staked / staking in
// the name, and not named after an exchange. Those are wrapped, staked or bridged products of a
// token that already trades, so they are not launch candidates. A protocol above the floor that the
// watchlist leaves out is still ranked when it passes every test the snapshot carries: the
// snapshot holds no parentProtocol record, so the board says why each protocol is in or out in its
// ledger and integrity strip, and never pretends to know a parent it cannot see.
// The live-token protocols are kept apart and shown as the market's own values, never mixed in.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  min_peers: number;
  odds_weights: { category: number; scale: number; growth: number; age: number };
  farm_threshold: number;
  watch_threshold: number;
  watch_implied_usd: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  min_peers: 3,
  odds_weights: { category: 40, scale: 25, growth: 20, age: 15 },
  farm_threshold: 50,
  watch_threshold: 35,
  watch_implied_usd: 25_000_000,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3-fitted';

/** Validation settings: fixed, never tuned to the snapshot at hand. */
export const VALIDATION = {
  folds: 5,
  walkforward_cutoff: '2025-01-01',
  bootstrap_resamples: 200,
  bootstrap_seed: 20261210,
  placebo_seed: 20261211,
  curve_placebo_seed: 20261212,
};

/** One live peer as the size curve sees it. */
export interface CurvePeer {
  slug: string;
  log_tvl: number;
  age_years: number;
  growth: number;
  log_mcap: number;
  listed_at: string | null;
}

/** A fitted size curve: log(mcap) ~ intercept + log_tvl·log(tvl) + age_years·age + growth·growth. */
export interface SizeCurve {
  intercept: number;
  log_tvl: number;
  age_years: number;
  growth: number;
  n: number;
  scale: number;
}

/** A fitted token-odds model: logit = intercept + share·share + scale·scale + growth·growth + age·age + chains·chains. */
export interface OddsFit {
  intercept: number;
  share: number;
  scale: number;
  growth: number;
  age: number;
  chains: number;
}

/** The validation the program computed on this snapshot, shown on the dashboard. */
export interface Validation {
  curve: {
    peers: number;
    heldout_folds: number;
    features: string;
    term_misses: { features: string; miss: number }[];
    curve_miss: number;
    starter_miss: number;
    placebo_miss: number;
    walkforward_cutoff: string;
    walkforward_train: number;
    walkforward_test: number;
    walkforward_curve_miss: number;
    walkforward_starter_miss: number;
    coefficients: { intercept: number; log_tvl: number; age_years: number; growth: number };
    bootstrap_resamples: number;
    bootstrap_log_tvl: [number, number];
    bootstrap_age_years: [number, number];
    bootstrap_growth: [number, number];
  };
  odds: {
    n: number;
    positives: number;
    folds: number;
    features: string;
    term_aucs: { features: string; auc: number }[];
    auc_fitted: number;
    brier_fitted: number;
    auc_hand: number;
    brier_hand: number;
    placebo_auc: number;
    weights: { intercept: number; share: number; scale: number; growth: number; age: number; chains: number };
  };
}

/** The ledger: every protocol in the snapshot, accounted for. */
export interface Ledger {
  total: number;
  ranked: number;
  watchlist: number;
  below_floor: number;
  above_floor: number;
  excluded_pre_token: { total: number; by_category: number; versioned: number; wrapped_word: number; exchange_name: number };
  live_token: number;
  live_with_mcap: number;
  pricing_peers: number;
}

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  token_odds: number;
  token_odds_band: 'Strong' | 'Possible' | 'Long shot';
  token_odds_drivers: string;
  farm_verdict: 'Farm' | 'Watch' | 'Low priority';
  farm_cost_usd: number;
  farm_verdict_reason: string;
  model: {
    curve_intercept: number;
    curve_log_tvl: number;
    curve_age_years: number;
    curve_growth: number;
    log_tvl: number;
    age_years: number;
    growth_pct: number;
    peer_category: string;
    peer_count: number;
    peer_category_count: number;
    peer_median: number;
    peer_low: number;
    peer_high: number;
    peer_fallback: boolean;
    starter_implied_usd: number;
    odds_intercept: number;
    odds_share: number;
    odds_scale: number;
    odds_growth: number;
    odds_age: number;
    odds_chains: number;
    odds_logit: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's view of one row: the whole row, farm plan included. */
export type RadarRow = BoardRow;

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  peer_global: { median: number; low: number; high: number; count: number };
  watchlist_slugs: string[];
  rows: RadarRow[];
  live: LiveRow[];
  validation: Validation;
  ledger: Ledger;
  integrity: string[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** The house's exchange-name rule: a protocol named after an exchange is that exchange's product. */
const EXCHANGES = new Set(['binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini']);
/** Categories whose protocols are wrapped, staked or bridged products of a token that trades. */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/**
 * Whether a pre-token protocol is a launch candidate at all: not a wrapped, staked or bridged
 * product of a token that already trades, by the house rule's own tests.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  const words = p.name.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.some((w) => w === 'wrapped' || w === 'staked' || w === 'staking')) return false;
  if (words.length > 0 && EXCHANGES.has(words[0]!)) return false;
  return true;
}

/** The median and quartiles of a sorted list of numbers. */
function quartiles(sorted: number[]): { median: number; low: number; high: number } {
  const n = sorted.length;
  const at = (q: number): number => sorted[clamp(Math.floor(q * (n - 1)), 0, n - 1)]!;
  return { median: at(0.5), low: at(0.25), high: at(0.75) };
}

/** The peer multiples: per category, and the whole market's as the fallback. */
export interface PeerTable {
  byCategory: Map<string, { median: number; low: number; high: number; count: number }>;
  global: { median: number; low: number; high: number; count: number };
}

export function peerTable(snapshot: Snapshot): PeerTable {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (isPreToken(p) || p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    all.push(ratio);
    const key = p.category ?? 'Uncategorized';
    const list = byCategory.get(key) ?? [];
    list.push(ratio);
    byCategory.set(key, list);
  }
  const table = new Map<string, { median: number; low: number; high: number; count: number }>();
  for (const [key, list] of byCategory) {
    list.sort((a, b) => a - b);
    table.set(key, { ...quartiles(list), count: list.length });
  }
  all.sort((a, b) => a - b);
  return { byCategory: table, global: { ...quartiles(all), count: all.length } };
}

/** The peer set one protocol is priced against: its category's, or the market's when too thin. */
export function peersFor(p: SnapshotProtocol, table: PeerTable, model: ModelConstants): {
  peer_category: string;
  peer_count: number;
  peer_median: number;
  peer_low: number;
  peer_high: number;
  peer_fallback: boolean;
} {
  const key = p.category ?? 'Uncategorized';
  const own = table.byCategory.get(key);
  if (own !== undefined && own.count >= model.min_peers) {
    return { peer_category: key, peer_count: own.count, peer_median: own.median, peer_low: own.low, peer_high: own.high, peer_fallback: false };
  }
  return {
    peer_category: 'All live-token protocols',
    peer_count: table.global.count,
    peer_median: table.global.median,
    peer_low: table.global.low,
    peer_high: table.global.high,
    peer_fallback: true,
  };
}

/** The category's launch signal: the share of its TVL that already trades with a token. */
export function categoryTokenShare(snapshot: Snapshot, category: string | null): number {
  let total = 0;
  let withToken = 0;
  for (const p of snapshot.protocols) {
    if (p.category !== category) continue;
    total += p.tvl_usd;
    if (!isPreToken(p)) withToken += p.tvl_usd;
  }
  return total > 0 ? withToken / total : 0;
}

/** A deterministic PRNG (mulberry32) for the bootstrap and the placebo: a fixed seed, never Math.random. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Solve A·x = b by Gauss-Jordan with partial pivoting; null when singular. */
function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[piv]![col]!)) piv = r;
    if (Math.abs(m[piv]![col]!) < 1e-12) return null;
    const tmp = m[col]!;
    m[col] = m[piv]!;
    m[piv] = tmp;
    const d = m[col]![col]!;
    for (let c = col; c <= n; c++) m[col]![c]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = m[r]![col]!;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) m[r]![c]! -= f * m[col]![c]!;
    }
  }
  return m.map((row) => row[n]!);
}

/** Weighted least squares for X·w ≈ y; null when the normal equations are singular. */
function weightedLeastSquares(x: number[][], y: number[], w: number[]): number[] | null {
  const p = x[0]!.length;
  const a: number[][] = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const b: number[] = new Array<number>(p).fill(0);
  for (let i = 0; i < x.length; i++) {
    const xi = x[i]!;
    const yi = y[i]!;
    const wi = w[i]!;
    for (let j = 0; j < p; j++) {
      b[j]! += wi * xi[j]! * yi;
      for (let k = 0; k < p; k++) a[j]![k]! += wi * xi[j]! * xi[k]!;
    }
  }
  return solveLinear(a, b);
}

/** The sigmoid, guarded against overflow. */
function sigmoid(z: number): number {
  if (z > 35) return 1;
  if (z < -35) return 0;
  return 1 / (1 + Math.exp(-z));
}

/** The q-quantile of a sorted list, nearest rank. */
function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return NaN;
  return sorted[clamp(Math.floor(q * (sorted.length - 1)), 0, sorted.length - 1)]!;
}

/** The median of a list of numbers. */
function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return quantile(s, 0.5);
}

/** The live peers as the size curve sees them, sorted by slug. */
export function curvePeers(snapshot: Snapshot): CurvePeer[] {
  const withAge = snapshot.protocols.filter(
    (p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.listed_at !== null,
  );
  const ages = withAge.map((p) => ageDays(snapshot.as_of, p.listed_at)! / 365).sort((a, b) => a - b);
  const medianAge = ages.length > 0 ? quantile(ages, 0.5) : 1;
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => {
      const age = ageDays(snapshot.as_of, p.listed_at);
      return {
        slug: p.slug,
        log_tvl: Math.log(p.tvl_usd),
        age_years: age === null ? medianAge : age / 365,
        growth: clamp(finite(p.change_7d, 0), MODEL.growth_floor, MODEL.growth_cap) / 100,
        log_mcap: Math.log(p.mcap_usd!),
        listed_at: p.listed_at,
      };
    })
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** A protocol's size-curve features: log TVL, age in years, growth as a fraction. */
export function curveFeatures(
  p: SnapshotProtocol,
  asOf: string,
  medianAgeYears: number,
): { log_tvl: number; age_years: number; growth: number } {
  const age = ageDays(asOf, p.listed_at);
  return {
    log_tvl: Math.log(Math.max(p.tvl_usd, 1)),
    age_years: age === null ? medianAgeYears : age / 365,
    growth: clamp(finite(p.change_7d, 0), MODEL.growth_floor, MODEL.growth_cap) / 100,
  };
}

/** The median age in years of the peers that carry a listing date. */
export function medianPeerAgeYears(peers: CurvePeer[]): number {
  const ages = peers.filter((p) => p.listed_at !== null).map((p) => p.age_years);
  return ages.length > 0 ? medianOf(ages) : 1;
}

/** The size curve's selectable terms; log_tvl is always in. */
export type CurveFeature = 'log_tvl' | 'age_years' | 'growth';

/**
 * Fit log(mcap) ~ intercept + the selected terms by Huber-IRLS (k = 1.345, scale = 1.4826 × MAD).
 * Null when too few peers or the fit is singular. Excluded terms come back as zero slopes.
 */
export function fitSizeCurve(peers: CurvePeer[], features: CurveFeature[] = ['log_tvl', 'age_years', 'growth']): SizeCurve | null {
  if (peers.length < 12) return null;
  const x = peers.map((p) => [1, ...features.map((f) => p[f])]);
  const y = peers.map((p) => p.log_mcap);
  let w = new Array<number>(peers.length).fill(1);
  let coef = weightedLeastSquares(x, y, w);
  if (coef === null) return null;
  for (let iter = 0; iter < 50; iter++) {
    const resid = peers.map((p, i) => y[i]! - coef!.reduce((s, v, j) => s + v * x[i]![j]!, 0));
    const s = 1.4826 * medianOf(resid.map(Math.abs));
    if (!(s > 1e-9)) break;
    const k = 1.345;
    const w2 = resid.map((r) => Math.min(1, (k * s) / Math.abs(r)));
    const next = weightedLeastSquares(x, y, w2);
    if (next === null) break;
    const delta = Math.max(...next.map((v, i) => Math.abs(v - coef![i]!)));
    coef = next;
    w = w2;
    if (delta < 1e-10) break;
  }
  const resid = peers.map((p, i) => y[i]! - coef!.reduce((s, v, j) => s + v * x[i]![j]!, 0));
  const out: SizeCurve = {
    intercept: coef[0]!,
    log_tvl: 0,
    age_years: 0,
    growth: 0,
    n: peers.length,
    scale: 1.4826 * medianOf(resid.map(Math.abs)),
  };
  features.forEach((f, i) => {
    out[f] = coef[i + 1]!;
  });
  return out;
}

/**
 * Keep a curve term only if it earns its place: try each feature set by 5-fold held-out
 * miss and take the simplest set within 2% of the best miss. Terms that do not help are
 * dropped and named in the validation, not silently kept.
 */
export function selectCurveFeatures(peers: CurvePeer[]): { features: CurveFeature[]; misses: { features: string; miss: number }[] } {
  const candidates: CurveFeature[][] = [['log_tvl'], ['log_tvl', 'age_years'], ['log_tvl', 'growth'], ['log_tvl', 'age_years', 'growth']];
  const sorted = [...peers].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const folds = VALIDATION.folds;
  const results = candidates.map((features) => {
    const errs: number[] = [];
    for (let f = 0; f < folds; f++) {
      const test = sorted.filter((_, i) => i % folds === f);
      const train = sorted.filter((_, i) => i % folds !== f);
      const curve = fitSizeCurve(train, features);
      if (curve === null) continue;
      for (const t of test) errs.push(Math.abs(Math.log(curveImplied(curve, t) / Math.exp(t.log_mcap))));
    }
    return { features, miss: errs.length > 0 ? Math.exp(medianOf(errs)) : NaN };
  });
  const finite = results.filter((r) => Number.isFinite(r.miss));
  const best = finite.length > 0 ? Math.min(...finite.map((r) => r.miss)) : NaN;
  const selected = finite.find((r) => r.miss <= best * 1.02) ?? { features: ['log_tvl'] as CurveFeature[] };
  return {
    features: selected.features,
    misses: results.map((r) => ({ features: r.features.join('+'), miss: round4(r.miss) })),
  };
}

/** The curve's implied value for one protocol: exp(the fitted log market cap), at least $1. */
export function curveImplied(
  curve: SizeCurve,
  f: { log_tvl: number; age_years: number; growth: number },
): number {
  return Math.max(1, Math.round(Math.exp(curve.intercept + curve.log_tvl * f.log_tvl + curve.age_years * f.age_years + curve.growth * f.growth)));
}

/** The old peer-median implied value (the starter the curve must beat), with its range. */
export function starterImplied(
  p: SnapshotProtocol,
  age: number | null,
  table: PeerTable,
  model: ModelConstants,
): { implied: number; low: number; high: number } {
  const peers = peersFor(p, table, model);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor + (clamp(ageForModel, 0, model.maturity_days) / model.maturity_days) * model.maturity_range;
  return {
    implied: Math.max(1, Math.round(p.tvl_usd * peers.peer_median * growthMult * maturityMult)),
    low: Math.max(1, Math.round(p.tvl_usd * peers.peer_low * growthMult * maturityMult)),
    high: Math.max(1, Math.round(p.tvl_usd * peers.peer_high * growthMult * maturityMult)),
  };
}

/** The starter's median multiple over a peer set: the naive estimate the curve must beat. */
function starterMultiple(train: CurvePeer[]): number {
  const ratios = train.map((p) => Math.exp(p.log_mcap - p.log_tvl)).sort((a, b) => a - b);
  return quantile(ratios, 0.5);
}

/** Held-out and walk-forward misses for the curve (selected terms) against the starter, on the live peers. */
export function validateCurve(
  peers: CurvePeer[],
  features: CurveFeature[],
  termMisses: { features: string; miss: number }[],
): {
  features: string;
  term_misses: { features: string; miss: number }[];
  heldout_curve_miss: number;
  heldout_starter_miss: number;
  placebo_miss: number;
  walkforward_cutoff: string;
  walkforward_train: number;
  walkforward_test: number;
  walkforward_curve_miss: number;
  walkforward_starter_miss: number;
} {
  const sorted = [...peers].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const folds = VALIDATION.folds;
  const starterErrs: number[] = [];
  for (let f = 0; f < folds; f++) {
    const test = sorted.filter((_, i) => i % folds === f);
    const train = sorted.filter((_, i) => i % folds !== f);
    const starter = starterMultiple(train);
    for (const t of test) {
      const actual = Math.exp(t.log_mcap);
      starterErrs.push(Math.abs(Math.log(Math.max(1, Math.round(Math.exp(t.log_tvl) * starter)) / actual)));
    }
  }
  const selected = termMisses.find((m) => m.features === features.join('+'));
  // Placebo: the same curve fit on shuffled log market caps (fixed seed) must miss far
  // worse than the real fit — otherwise the curve's signal is in the fit, not the snapshot.
  const rng = mulberry32(VALIDATION.curve_placebo_seed);
  const shuffledY = sorted.map((p) => p.log_mcap);
  for (let i = shuffledY.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffledY[i]!;
    shuffledY[i] = shuffledY[j]!;
    shuffledY[j] = tmp;
  }
  const placeboErrs: number[] = [];
  for (let f = 0; f < folds; f++) {
    const testIdx = sorted.map((_, i) => i).filter((i) => i % folds === f);
    const trainIdx = sorted.map((_, i) => i).filter((i) => i % folds !== f);
    const train = trainIdx.map((i) => ({ ...sorted[i]!, log_mcap: shuffledY[i]! }));
    const curve = fitSizeCurve(train, features);
    if (curve === null) continue;
    for (const i of testIdx) {
      const t = sorted[i]!;
      placeboErrs.push(Math.abs(Math.log(curveImplied(curve, t) / Math.exp(t.log_mcap))));
    }
  }
  const placeboMiss = placeboErrs.length > 0 ? Math.exp(medianOf(placeboErrs)) : NaN;
  // Walk-forward: fit on protocols listed before the cutoff, test on those listed after it.
  // If either side is too thin, fall back to the median listing date so both sides are real.
  let cutoff = VALIDATION.walkforward_cutoff;
  let train = sorted.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
  let test = sorted.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
  if (train.length < 12 || test.length < 12) {
    const dates = sorted
      .filter((p) => p.listed_at !== null)
      .map((p) => p.listed_at!)
      .sort();
    cutoff = dates[Math.floor(dates.length / 2)]!;
    train = sorted.filter((p) => p.listed_at !== null && p.listed_at < cutoff);
    test = sorted.filter((p) => p.listed_at !== null && p.listed_at >= cutoff);
  }
  const wfCurve = fitSizeCurve(train, features);
  const wfStarter = starterMultiple(train);
  const wfCurveErrs: number[] = [];
  const wfStarterErrs: number[] = [];
  for (const t of test) {
    const actual = Math.exp(t.log_mcap);
    if (wfCurve !== null) wfCurveErrs.push(Math.abs(Math.log(curveImplied(wfCurve, t) / actual)));
    wfStarterErrs.push(Math.abs(Math.log(Math.max(1, Math.round(Math.exp(t.log_tvl) * wfStarter)) / actual)));
  }
  return {
    features: features.join('+'),
    term_misses: termMisses,
    heldout_curve_miss: selected === undefined ? NaN : selected.miss,
    heldout_starter_miss: starterErrs.length > 0 ? Math.exp(medianOf(starterErrs)) : NaN,
    placebo_miss: placeboMiss,
    walkforward_cutoff: cutoff,
    walkforward_train: train.length,
    walkforward_test: test.length,
    walkforward_curve_miss: wfCurveErrs.length > 0 ? Math.exp(medianOf(wfCurveErrs)) : NaN,
    walkforward_starter_miss: wfStarterErrs.length > 0 ? Math.exp(medianOf(wfStarterErrs)) : NaN,
  };
}

/** Category token shares over a protocol subset (train-fold only, in cross-validation). */
export function categoryShares(protocols: SnapshotProtocol[]): Map<string | null, number> {
  const total = new Map<string | null, number>();
  const live = new Map<string | null, number>();
  for (const p of protocols) {
    const k = p.category;
    total.set(k, (total.get(k) ?? 0) + p.tvl_usd);
    if (!isPreToken(p)) live.set(k, (live.get(k) ?? 0) + p.tvl_usd);
  }
  const out = new Map<string | null, number>();
  for (const [k, t] of total) out.set(k, t > 0 ? (live.get(k) ?? 0) / t : 0);
  return out;
}

/** The odds model's five drivers, each in [0, 1]: category share, log-TV L scale, growth, age, chain count. */
export function oddsFeatures(
  p: SnapshotProtocol,
  age: number | null,
  share: number,
): [number, number, number, number, number] {
  const scale = clamp(
    (Math.log10(Math.max(p.tvl_usd, 1)) - Math.log10(5_000_000)) / (Math.log10(3_000_000_000) - Math.log10(5_000_000)),
    0,
    1,
  );
  const growth =
    p.change_7d === null
      ? 0.5
      : (clamp(p.change_7d, MODEL.growth_floor, MODEL.growth_cap) - MODEL.growth_floor) / (MODEL.growth_cap - MODEL.growth_floor);
  const ageF = age === null ? 0.5 : Math.min(age, MODEL.maturity_days) / MODEL.maturity_days;
  const chains = clamp(p.chains.length, 0, 5) / 5;
  return [clamp(share, 0, 1), scale, growth, ageF, chains];
}

/**
 * Fit a logistic regression by IRLS (Newton steps on the Fisher information, tiny ridge).
 * Null when the fit is singular or the weights run away.
 */
export function fitLogistic(x: number[][], y: number[], cols: number[] = [0, 1, 2, 3, 4]): OddsFit | null {
  const n = x.length;
  if (n < 20 || cols.length === 0) return null;
  const X = x.map((r) => [1, ...cols.map((c) => r[c]!)]);
  const base = (y.reduce((a, b) => a + b, 0) + 0.5) / (n + 1);
  let w = [Math.log(base / (1 - base)), ...cols.map(() => 0)];
  const lambda = 1e-4;
  for (let iter = 0; iter < 100; iter++) {
    const p = X.map((row) => sigmoid(row.reduce((s, v, j) => s + v * w[j]!, 0)));
    const d = X[0]!.length;
    const H: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    const g: number[] = new Array<number>(d).fill(0);
    for (let i = 0; i < n; i++) {
      const wi = Math.max(p[i]! * (1 - p[i]!), 1e-9);
      for (let j = 0; j < d; j++) {
        g[j]! += X[i]![j]! * (y[i]! - p[i]!);
        for (let k = 0; k < d; k++) H[j]![k]! += wi * X[i]![j]! * X[i]![k]!;
      }
    }
    for (let j = 1; j < d; j++) {
      H[j]![j]! += lambda;
      g[j]! -= lambda * w[j]!;
    }
    const step = solveLinear(H, g);
    if (step === null) return null;
    const next = w.map((v, i) => v + step[i]!);
    if (!next.every(Number.isFinite) || next.some((v) => Math.abs(v) > 50)) return null;
    const delta = Math.max(...next.map((v, i) => Math.abs(v - w[i]!)));
    w = next;
    if (delta < 1e-8) break;
  }
  const out: OddsFit = { intercept: w[0]!, share: 0, scale: 0, growth: 0, age: 0, chains: 0 };
  const names: (keyof Omit<OddsFit, 'intercept'>)[] = ['share', 'scale', 'growth', 'age', 'chains'];
  cols.forEach((c, i) => {
    out[names[c]!] = w[i + 1]!;
  });
  return out;
}

/** The fitted odds probability for one protocol. */
export function oddsProbability(fit: OddsFit, f: [number, number, number, number, number]): number {
  return sigmoid(fit.intercept + fit.share * f[0] + fit.scale * f[1] + fit.growth * f[2] + fit.age * f[3] + fit.chains * f[4]);
}

/** The area under the ROC curve (Mann-Whitney, ties count half). */
export function auc(scores: number[], labels: number[]): number {
  const pos = scores.filter((_, i) => labels[i] === 1);
  const neg = scores.filter((_, i) => labels[i] === 0);
  if (pos.length === 0 || neg.length === 0) return 0.5;
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

/** The Brier score: the mean squared error of the predicted probabilities. */
export function brier(scores: number[], labels: number[]): number {
  if (scores.length === 0) return NaN;
  return scores.reduce((s, v, i) => s + (v - labels[i]!) ** 2, 0) / scores.length;
}

/** The odds model's driver names, in feature order: share, scale, growth, age, chains. */
export const ODDS_FEATURE_NAMES = ['share', 'scale', 'growth', 'age', 'chains'] as const;

/**
 * Keep an odds driver only if it earns its place: try each driver set by 5-fold out-of-fold
 * AUC and take the simplest set within 0.01 of the best AUC. Drivers that do not help are
 * dropped and named in the validation, not silently kept.
 */
export function selectOddsFeatures(snapshot: Snapshot): {
  cols: number[];
  name: string;
  aucs: { features: string; auc: number }[];
} {
  const candidates: number[][] = [[0, 1], [0, 1, 3], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4]];
  const all = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const folds = VALIDATION.folds;
  const results = candidates.map((cols) => {
    const scores: number[] = [];
    const labels: number[] = [];
    for (let f = 0; f < folds; f++) {
      const test = all.filter((_, i) => i % folds === f);
      const train = all.filter((_, i) => i % folds !== f);
      const shares = categoryShares(train);
      const xTrain = train.map((p) => oddsFeatures(p, ageDays(snapshot.as_of, p.listed_at), shares.get(p.category) ?? 0));
      const yTrain = train.map((p) => (isPreToken(p) ? 0 : 1));
      const fit = fitLogistic(xTrain, yTrain, cols);
      for (const p of test) {
        const feat = oddsFeatures(p, ageDays(snapshot.as_of, p.listed_at), shares.get(p.category) ?? 0);
        scores.push(fit === null ? 0.5 : oddsProbability(fit, feat));
        labels.push(isPreToken(p) ? 0 : 1);
      }
    }
    return { cols, name: cols.map((c) => ODDS_FEATURE_NAMES[c]!).join('+'), auc: auc(scores, labels) };
  });
  const best = Math.max(...results.map((r) => r.auc));
  const selected = results.find((r) => r.auc >= best - 0.01) ?? results[0]!;
  return {
    cols: selected.cols,
    name: selected.name,
    aucs: results.map((r) => ({ features: r.name, auc: round4(r.auc) })),
  };
}

/**
 * Validate the odds model by 5-fold CV with out-of-fold category shares, against the old
 * hand-weighted score on the same folds, plus a label-shuffle placebo. The label is whether
 * the protocol records a token; the fitted score and the hand score are both probabilities.
 */
export function validateOdds(snapshot: Snapshot, cols: number[], termAucs: { features: string; auc: number }[]): {
  n: number;
  positives: number;
  folds: number;
  features: string;
  term_aucs: { features: string; auc: number }[];
  auc_fitted: number;
  brier_fitted: number;
  auc_hand: number;
  brier_hand: number;
  placebo_auc: number;
  weights: OddsFit | null;
} {
  const all = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const folds = VALIDATION.folds;
  const fittedScores: number[] = [];
  const handScores: number[] = [];
  const labels: number[] = [];
  for (let f = 0; f < folds; f++) {
    const test = all.filter((_, i) => i % folds === f);
    const train = all.filter((_, i) => i % folds !== f);
    const shares = categoryShares(train);
    const xTrain = train.map((p) => oddsFeatures(p, ageDays(snapshot.as_of, p.listed_at), shares.get(p.category) ?? 0));
    const yTrain = train.map((p) => (isPreToken(p) ? 0 : 1));
    const fit = fitLogistic(xTrain, yTrain, cols);
    for (const p of test) {
      const age = ageDays(snapshot.as_of, p.listed_at);
      const share = shares.get(p.category) ?? 0;
      const feat = oddsFeatures(p, age, share);
      fittedScores.push(fit === null ? 0.5 : oddsProbability(fit, feat));
      const hw = MODEL.odds_weights;
      handScores.push(clamp(hw.category * feat[0] + hw.scale * feat[1] + hw.growth * feat[2] + hw.age * feat[3], 0, 100) / 100);
      labels.push(isPreToken(p) ? 0 : 1);
    }
  }
  const fullShares = categoryShares(all);
  const xAll = all.map((p) => oddsFeatures(p, ageDays(snapshot.as_of, p.listed_at), fullShares.get(p.category) ?? 0));
  const yAll = all.map((p) => (isPreToken(p) ? 0 : 1));
  const fullFit = fitLogistic(xAll, yAll, cols);
  // Placebo: the same fit on shuffled labels (fixed seed) must come back near 0.5.
  const rng = mulberry32(VALIDATION.placebo_seed);
  const shuffled = [...yAll];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i]!;
    shuffled[i] = shuffled[j]!;
    shuffled[j] = tmp;
  }
  const placeboFit = fitLogistic(xAll, shuffled, cols);
  const placeboScores = placeboFit === null ? xAll.map(() => 0.5) : xAll.map((f) => oddsProbability(placeboFit, f));
  return {
    n: all.length,
    positives: yAll.reduce((a, b) => a + b, 0),
    folds,
    features: cols.map((c) => ODDS_FEATURE_NAMES[c]!).join('+'),
    term_aucs: termAucs,
    auc_fitted: auc(fittedScores, labels),
    brier_fitted: brier(fittedScores, labels),
    auc_hand: auc(handScores, labels),
    brier_hand: brier(handScores, labels),
    placebo_auc: auc(placeboScores, yAll),
    weights: fullFit,
  };
}

/** The fitted size curve refit on bootstrap resamples of the peers (fixed seed). */
export function bootstrapCurves(peers: CurvePeer[], resamples: number, seed: number, features: CurveFeature[] = ['log_tvl', 'age_years', 'growth']): SizeCurve[] {
  const rng = mulberry32(seed);
  const out: SizeCurve[] = [];
  for (let b = 0; b < resamples; b++) {
    const sample: CurvePeer[] = [];
    for (let i = 0; i < peers.length; i++) sample.push(peers[Math.floor(rng() * peers.length)]!);
    const fit = fitSizeCurve(sample, features);
    if (fit !== null) out.push(fit);
  }
  return out;
}

/** Why a pre-token protocol is excluded from the board, by the first house test it fails. */
export function exclusionReason(p: SnapshotProtocol): 'by_category' | 'versioned' | 'wrapped_word' | 'exchange_name' | null {
  if (!isPreToken(p)) return null;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'by_category';
  if (VERSIONED.test(p.name)) return 'versioned';
  const words = p.name.toLowerCase().match(/[a-z]+/g) ?? [];
  if (words.some((w) => w === 'wrapped' || w === 'staked' || w === 'staking')) return 'wrapped_word';
  if (words.length > 0 && EXCHANGES.has(words[0]!)) return 'exchange_name';
  return null;
}

/** The ledger: every protocol in the snapshot, accounted for. */
export function buildLedger(snapshot: Snapshot): Ledger {
  const rankable = snapshot.protocols.filter(isRankable);
  const excluded = { total: 0, by_category: 0, versioned: 0, wrapped_word: 0, exchange_name: 0 };
  let live = 0;
  let liveWithMcap = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) {
      live++;
      if (p.mcap_usd !== null) liveWithMcap++;
      continue;
    }
    const reason = exclusionReason(p);
    if (reason !== null) {
      excluded.total++;
      excluded[reason]++;
    }
  }
  const peers = curvePeers(snapshot);
  return {
    total: snapshot.protocols.length,
    ranked: rankable.length,
    watchlist: snapshot.watchlist.length,
    below_floor: rankable.filter((p) => p.tvl_usd < snapshot.floor_usd).length,
    above_floor: rankable.filter((p) => p.tvl_usd >= snapshot.floor_usd).length,
    excluded_pre_token: excluded,
    live_token: live,
    live_with_mcap: liveWithMcap,
    pricing_peers: peers.length,
  };
}

/** The token-odds score (0-100) and the sentence that explains it. */
export function tokenOdds(
  p: SnapshotProtocol,
  age: number | null,
  snapshot: Snapshot,
  model: ModelConstants,
): { score: number; band: 'Strong' | 'Possible' | 'Long shot'; drivers: string } {
  const w = model.odds_weights;
  const share = categoryTokenShare(snapshot, p.category);
  const categoryPts = share * w.category;
  const scalePts = clamp((Math.log10(Math.max(p.tvl_usd, 1)) - Math.log10(5_000_000)) / (Math.log10(3_000_000_000) - Math.log10(5_000_000)), 0, 1) * w.scale;
  const growth = p.change_7d === null ? 0 : clamp(p.change_7d, model.growth_floor, model.growth_cap);
  const growthPts = p.change_7d === null ? w.growth / 2 : ((growth - model.growth_floor) / (model.growth_cap - model.growth_floor)) * w.growth;
  const agePts = age === null ? w.age / 2 : (Math.min(age, model.maturity_days) / model.maturity_days) * w.age;
  const score = Math.round(clamp(categoryPts + scalePts + growthPts + agePts, 0, 100));
  const band = score >= 65 ? 'Strong' : score >= 40 ? 'Possible' : 'Long shot';
  const sharePct = Math.round(share * 100);
  // Scale, stated as this protocol's actual TVL rank among pre-token protocols,
  // never as "top of the set" for every row: the old sentence said that for all rows.
  const preToken = snapshot.protocols.filter(isPreToken);
  const tvlRank = 1 + preToken.filter((q) => q.tvl_usd > p.tvl_usd).length;
  const drivers =
    `Category ${p.category ?? 'Uncategorized'} has ${sharePct}% of its TVL in protocols that already trade a token; ` +
    `TVL $${Math.round(p.tvl_usd / 1_000_000)}M ranks #${tvlRank} of ${preToken.length} pre-token protocols by TVL; ` +
    (p.change_7d === null
      ? 'no seven-day growth reported; '
      : `seven-day TVL ${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}%; `) +
    (age === null ? 'tracked since an unknown date.' : `tracked for ${age} days.`);
  return { score, band, drivers };
}

/**
 * The fitted token-odds score (0-100) and the sentence that explains it: the score is
 * 100 × the fitted probability, and the drivers name each term's log-odds contribution,
 * so a reader can see what moved the score.
 */
export function tokenOddsFitted(
  p: SnapshotProtocol,
  age: number | null,
  share: number,
  fit: OddsFit,
  snapshot: Snapshot,
): { score: number; band: 'Strong' | 'Possible' | 'Long shot'; drivers: string; logit: number } {
  const feat = oddsFeatures(p, age, share);
  const logit = fit.intercept + fit.share * feat[0] + fit.scale * feat[1] + fit.growth * feat[2] + fit.age * feat[3] + fit.chains * feat[4];
  const prob = sigmoid(logit);
  const score = Math.round(clamp(prob * 100, 0, 100));
  const band = score >= 65 ? 'Strong' : score >= 40 ? 'Possible' : 'Long shot';
  const fmt = (v: number): string => (v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2));
  const preToken = snapshot.protocols.filter(isPreToken);
  const tvlRank = 1 + preToken.filter((q) => q.tvl_usd > p.tvl_usd).length;
  // Only the drivers the term selection kept are listed; a dropped driver contributes
  // nothing and is named in the validation panel, not repeated as (+0.00) on every row.
  const parts: string[] = [];
  if (fit.share !== 0) parts.push(`category share ${Math.round(share * 100)}% (${fmt(fit.share * feat[0])})`);
  if (fit.scale !== 0)
    parts.push(`scale $${Math.round(p.tvl_usd / 1_000_000)}M, TVL rank #${tvlRank} of ${preToken.length} (${fmt(fit.scale * feat[1])})`);
  if (fit.growth !== 0)
    parts.push(
      p.change_7d === null
        ? `no seven-day growth reported (${fmt(fit.growth * feat[2])})`
        : `seven-day TVL ${p.change_7d >= 0 ? '+' : ''}${p.change_7d.toFixed(1)}% (${fmt(fit.growth * feat[2])})`,
    );
  if (fit.age !== 0) parts.push(age === null ? `age unknown (${fmt(fit.age * feat[3])})` : `tracked for ${age} days (${fmt(fit.age * feat[3])})`);
  if (fit.chains !== 0) parts.push(`${p.chains.length} chain${p.chains.length === 1 ? '' : 's'} (${fmt(fit.chains * feat[4])})`);
  const drivers = `Fitted odds (logit ${logit.toFixed(2)}): ${parts.join('; ')}. Intercept ${fmt(fit.intercept)}.`;
  return { score, band, drivers, logit };
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The weekly qualifying action, specific to the protocol's category, not a generic list. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'repay a small borrow, top up collateral, or open one new supply position';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'make one small swap or rebalance in its main pool';
  if (c.includes('bridge')) return 'bridge a small amount to another chain it supports and use it there';
  if (c.includes('staking') || c.includes('restak')) return 'stake or restake a small amount through its staking flow';
  if (c.includes('perpetual') || c.includes('derivative')) return 'open and close one small hedged position';
  if (c.includes('prediction')) return 'place one small market position';
  if (c.includes('curator') || c.includes('allocator')) return 'deposit a small amount into a different vault it runs';
  if (c.includes('stable')) return 'mint, redeem, or move a small amount of its stable asset';
  if (c.includes('rwa')) return 'mint or transfer a small amount of its yield asset';
  if (c.includes('insurance')) return 'check the cover terms and renew or adjust one policy';
  return 'make one small deposit, swap, or vote in its app';
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list.
 * Only the safety steps are shared in shape; the weekly action, the claim check and the log
 * name this protocol and its chain, so two rows' plans are not word-for-word identical.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Open a fresh wallet on ${chain} that holds only the funds you plan to farm on ${p.name}, and keep its seed phrase offline, never in a screenshot or a chat.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Do one qualifying action each week on ${p.name} — ${weeklyActionFor(p)} — so the wallet reads as active rather than a single deposit.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot window.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open ${p.name}'s own points or rewards page on ${chain} from the link it publishes and claim only there; never pay a fee to claim.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction hash for ${p.name} on ${chain} in a farm log so you can repeat the position, prove the activity, or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The costed farm verdict for one protocol: capital plus gas over the hold window. */
export function farmVerdict(
  odds: number,
  implied: number,
  p: SnapshotProtocol,
  age: number | null,
  model: ModelConstants,
): { verdict: 'Farm' | 'Watch' | 'Low priority'; costUsd: number; reason: string } {
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  const gas = (capital >= 150 ? 8 : 4) + weeks * 2 + 3;
  const costUsd = capital + gas;
  let verdict: 'Farm' | 'Watch' | 'Low priority';
  let reason: string;
  if (odds >= model.farm_threshold && implied >= 10_000_000) {
    verdict = 'Farm';
    reason = `Launch signal ${odds}/100 with $${Math.round(implied / 1_000_000)}M implied against about $${costUsd} to farm: the position pays for itself many times over if a token ever lands.`;
  } else if (odds >= model.watch_threshold || implied >= model.watch_implied_usd) {
    verdict = 'Watch';
    reason =
      implied >= model.watch_implied_usd && odds < model.watch_threshold
        ? `Implied value is $${Math.round(implied / 1_000_000)}M but the launch signal is only ${odds}/100, so watch it and farm only if the signal strengthens.`
        : `Launch signal ${odds}/100 is real but not strong; farm cheaply at about $${costUsd} and keep the position small.`;
  } else {
    verdict = 'Low priority';
    reason = `Launch signal ${odds}/100 and implied value $${Math.round(implied / 1_000_000)}M do not justify the about $${costUsd} it costs to farm; revisit if its TVL or growth jumps.`;
  }
  return { verdict, costUsd, reason };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** Fitted pieces buildRadar computes once and hands to buildBoard, so nothing is fit twice. */
export interface FittedModel {
  table: PeerTable;
  peers: CurvePeer[];
  curve: SizeCurve | null;
  curveFeatures: CurveFeature[];
  curveTermMisses: { features: string; miss: number }[];
  medianAge: number;
  shares: Map<string | null, number>;
  oddsFit: OddsFit | null;
  oddsCols: number[];
  oddsTermAucs: { features: string; auc: number }[];
  boot: SizeCurve[];
}

/** Fit everything the board needs from the snapshot, once. */
export function fitModel(snapshot: Snapshot): FittedModel {
  const table = peerTable(snapshot);
  const peers = curvePeers(snapshot);
  const curveSel = selectCurveFeatures(peers);
  const curve = fitSizeCurve(peers, curveSel.features);
  const medianAge = medianPeerAgeYears(peers);
  const shares = categoryShares(snapshot.protocols);
  const oddsSel = selectOddsFeatures(snapshot);
  const xAll = snapshot.protocols.map((p) => oddsFeatures(p, ageDays(snapshot.as_of, p.listed_at), shares.get(p.category) ?? 0));
  const yAll = snapshot.protocols.map((p) => (isPreToken(p) ? 0 : 1));
  const oddsFit = fitLogistic(xAll, yAll, oddsSel.cols);
  const boot =
    curve === null ? [] : bootstrapCurves(peers, VALIDATION.bootstrap_resamples, VALIDATION.bootstrap_seed, curveSel.features);
  return {
    table,
    peers,
    curve,
    curveFeatures: curveSel.features,
    curveTermMisses: curveSel.misses,
    medianAge,
    shares,
    oddsFit,
    oddsCols: oddsSel.cols,
    oddsTermAucs: oddsSel.aucs,
    boot,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL, fitted?: FittedModel): BoardRow[] {
  const f = fitted ?? fitModel(snapshot);
  const table = f.table;
  // Every rankable protocol is ranked: the watchlist is the floor, never the ceiling.
  // That is 40 watchlist rows plus every other launch candidate, below the floor and above it.
  const chosen = snapshot.protocols.filter(isRankable).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));

  const scored = chosen.map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const feat = curveFeatures(p, snapshot.as_of, f.medianAge);
    const starter = starterImplied(p, age, table, model);
    const implied = f.curve === null ? starter.implied : curveImplied(f.curve, feat);
    // Bootstrap range: the p10–p90 of the refitted curves, clamped to contain the point estimate.
    let low = starter.low;
    let high = starter.high;
    if (f.boot.length > 0 && f.curve !== null) {
      const vals = f.boot.map((c) => curveImplied(c, feat)).sort((a, b) => a - b);
      low = Math.min(quantile(vals, 0.1), implied);
      high = Math.max(quantile(vals, 0.9), implied);
    }
    const share = f.shares.get(p.category) ?? 0;
    const odds =
      f.oddsFit === null
        ? { ...tokenOdds(p, age, snapshot, model), logit: NaN }
        : tokenOddsFitted(p, age, share, f.oddsFit, snapshot);
    const farm = farmVerdict(odds.score, implied, p, age, model);
    const peerInfo = peersFor(p, table, model);
    const ownPeers = table.byCategory.get(p.category ?? 'Uncategorized');
    return {
      p,
      age,
      feat,
      starter,
      implied,
      low,
      high,
      odds,
      farm,
      peerInfo,
      ownPeerCount: ownPeers === undefined ? 0 : ownPeers.count,
    };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token' as const,
    age_days: s.age,
    implied_value_usd: s.implied,
    implied_low_usd: s.low,
    implied_high_usd: s.high,
    token_odds: s.odds.score,
    token_odds_band: s.odds.band,
    token_odds_drivers: s.odds.drivers,
    farm_verdict: s.farm.verdict,
    farm_cost_usd: s.farm.costUsd,
    farm_verdict_reason: s.farm.reason,
    model: {
      curve_intercept: f.curve === null ? 0 : round4(f.curve.intercept),
      curve_log_tvl: f.curve === null ? 0 : round4(f.curve.log_tvl),
      curve_age_years: f.curve === null ? 0 : round4(f.curve.age_years),
      curve_growth: f.curve === null ? 0 : round4(f.curve.growth),
      log_tvl: round4(s.feat.log_tvl),
      age_years: round4(s.feat.age_years),
      growth_pct: round4(s.feat.growth * 100),
      peer_category: s.peerInfo.peer_category,
      peer_count: s.peerInfo.peer_count,
      peer_category_count: s.ownPeerCount,
      peer_median: round4(s.peerInfo.peer_median),
      peer_low: round4(s.peerInfo.peer_low),
      peer_high: round4(s.peerInfo.peer_high),
      peer_fallback: s.peerInfo.peer_fallback,
      starter_implied_usd: s.starter.implied,
      odds_intercept: f.oddsFit === null ? 0 : round4(f.oddsFit.intercept),
      odds_share: f.oddsFit === null ? 0 : round4(f.oddsFit.share),
      odds_scale: f.oddsFit === null ? 0 : round4(f.oddsFit.scale),
      odds_growth: f.oddsFit === null ? 0 : round4(f.oddsFit.growth),
      odds_age: f.oddsFit === null ? 0 : round4(f.oddsFit.age),
      odds_chains: f.oddsFit === null ? 0 : round4(f.oddsFit.chains),
      odds_logit: Number.isFinite(s.odds.logit) ? round4(s.odds.logit) : 0,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const fitted = fitModel(snapshot);
  const board = buildBoard(snapshot, model, fitted);
  const live = liveRows(snapshot);
  const table = fitted.table;
  const peers = fitted.peers;
  const curveValidation = validateCurve(peers, fitted.curveFeatures, fitted.curveTermMisses);
  const oddsValidation = validateOdds(snapshot, fitted.oddsCols, fitted.oddsTermAucs);
  const bootCoef = (key: 'log_tvl' | 'age_years' | 'growth'): [number, number] => {
    if (fitted.boot.length === 0) return [NaN, NaN];
    const vals = fitted.boot.map((c) => c[key]).sort((a, b) => a - b);
    return [round4(quantile(vals, 0.1)), round4(quantile(vals, 0.9))];
  };
  const ow = oddsValidation.weights;
  const validation: Validation = {
    curve: {
      peers: peers.length,
      heldout_folds: VALIDATION.folds,
      features: curveValidation.features,
      term_misses: curveValidation.term_misses,
      curve_miss: round4(curveValidation.heldout_curve_miss),
      starter_miss: round4(curveValidation.heldout_starter_miss),
      placebo_miss: round4(curveValidation.placebo_miss),
      walkforward_cutoff: curveValidation.walkforward_cutoff,
      walkforward_train: curveValidation.walkforward_train,
      walkforward_test: curveValidation.walkforward_test,
      walkforward_curve_miss: round4(curveValidation.walkforward_curve_miss),
      walkforward_starter_miss: round4(curveValidation.walkforward_starter_miss),
      coefficients:
        fitted.curve === null
          ? { intercept: 0, log_tvl: 0, age_years: 0, growth: 0 }
          : {
              intercept: round4(fitted.curve.intercept),
              log_tvl: round4(fitted.curve.log_tvl),
              age_years: round4(fitted.curve.age_years),
              growth: round4(fitted.curve.growth),
            },
      bootstrap_resamples: fitted.boot.length,
      bootstrap_log_tvl: bootCoef('log_tvl'),
      bootstrap_age_years: bootCoef('age_years'),
      bootstrap_growth: bootCoef('growth'),
    },
    odds: {
      n: oddsValidation.n,
      positives: oddsValidation.positives,
      folds: oddsValidation.folds,
      features: oddsValidation.features,
      term_aucs: oddsValidation.term_aucs,
      auc_fitted: round4(oddsValidation.auc_fitted),
      brier_fitted: round4(oddsValidation.brier_fitted),
      auc_hand: round4(oddsValidation.auc_hand),
      brier_hand: round4(oddsValidation.brier_hand),
      placebo_auc: round4(oddsValidation.placebo_auc),
      weights:
        ow === null
          ? { intercept: 0, share: 0, scale: 0, growth: 0, age: 0, chains: 0 }
          : {
              intercept: round4(ow.intercept),
              share: round4(ow.share),
              scale: round4(ow.scale),
              growth: round4(ow.growth),
              age: round4(ow.age),
              chains: round4(ow.chains),
            },
    },
  };
  const ledger = buildLedger(snapshot);
  const ex = ledger.excluded_pre_token;
  const integrity: string[] = [
    `${ledger.total} protocols in the snapshot: ${ledger.ranked} ranked (${ledger.watchlist} on the watchlist, ${ledger.below_floor} below the $${Math.round(snapshot.floor_usd / 1e6)}M floor, ${ledger.above_floor} above it), ${ex.total} pre-token protocols excluded, ${ledger.live_token} already trading and set aside as the peer set.`,
    `Excluded pre-token protocols: ${ex.by_category} by category (Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX), ${ex.versioned} versioned pool names, ${ex.wrapped_word} with a whole word wrapped, staked or staking, ${ex.exchange_name} named after an exchange.`,
    `The snapshot carries no parentProtocol record, so a protocol above the floor that the watchlist leaves out is ranked as a standalone candidate when it passes every test the snapshot carries — never as a parent's sub-product by guesswork.`,
    `${ledger.pricing_peers} live-token protocols carry a market cap and a TVL to price against; ${ledger.live_with_mcap} of the ${ledger.live_token} trading protocols record a market cap at all.`,
  ];
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    peer_global: { median: round4(table.global.median), low: round4(table.global.low), high: round4(table.global.high), count: table.global.count },
    watchlist_slugs: [...snapshot.watchlist],
    rows: board,
    live,
    validation,
    ledger,
    integrity,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board has ${board.length} rows, below the gate's 100-row minimum`;
  const rankableMissing = snapshot.protocols.filter(isRankable).filter((p) => !slugs.has(p.slug));
  if (rankableMissing.length > 0) {
    return `the board misses ${rankableMissing.length} rankable protocol${rankableMissing.length === 1 ? '' : 's'}: ${rankableMissing.slice(0, 5).map((p) => p.slug).join(', ')}`;
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_low_usd > r.implied_value_usd || r.implied_value_usd > r.implied_high_usd) return `${r.slug} has an implied range that does not contain its implied value`;
    if (r.token_odds < 0 || r.token_odds > 100) return `${r.slug} has token odds ${r.token_odds}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
