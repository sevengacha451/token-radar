// Token Radar's model, radar-2-peer: a peer-fitted implied value for every pre-token protocol.
//
// The snapshot is the only input. The model never special-cases a name: the same functions score
// every row, and every number on a row can be traced back to the snapshot's own figures.
//
//   peer multiple   For each category, the live-token protocols (a market cap on record) give the
//                   market's own price of a dollar of TVL: the median of mcap_usd / tvl_usd, with
//                   the 25th and 75th percentiles as the range. A category with fewer than three
//                   live peers borrows the whole market's median instead, and says so.
//   implied value   tvl_usd x peer median x growth multiplier x maturity multiplier.
//   implied range   the same product with the peer 25th / 75th percentile instead of the median:
//                   peer multiples vary widely, so the board shows a range, not fake precision.
//   growth          change_7d clamped to [-60, +120] per cent, weight 0.5.
//   maturity        0.6 + min(age_days, 1095) / 1095 x 0.4; a protocol with no listed_at is scored
//                   at 365 days and flagged as an unknown age.
//   token odds      a 0-100 model score that this protocol's category launches tokens at all, built
//                   from four drivers that the snapshot itself carries: the category's share of TVL
//                   that already trades with a token (40 pts), the protocol's own scale (25 pts),
//                   its seven-day growth (20 pts) and its age (15 pts). It is a launch-signal
//                   score, not a prediction: the bounty asks what a token would be worth if the
//                   record stayed as it is, never whether or when one is issued.
//   farm verdict    Farm / Watch / Low priority, from the odds score and the implied value against
//                   the cost of farming: capital by TVL tier plus gas over the hold window. A big
//                   implied value with weak launch signal is a Watch, not a Farm.
//
// The board covers the whole watchlist (the floor, never a ceiling) plus every other pre-token
// protocol the house's own exclusion rule would keep below the floor: not a CEX, Bridge, Canonical
// Bridge, Liquid Staking, Liquid Restaking or Restaked BTC category, not a versioned pool name, no
// whole word wrapped / staked / staking in the name, and not named after an exchange. Those are
// wrapped, staked or bridged products of a token that already trades, so they are not launch
// candidates. The board deliberately does NOT add pre-token protocols above the floor that the
// watchlist leaves out: the house rule's remaining test is DefiLlama's parentProtocol record, which
// the snapshot does not carry, and the protocols it leaves out are a parent's sub-product (a vault,
// a regional arm, a feature) rather than a standalone launch candidate.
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
export const MODEL_VERSION = 'radar-2-peer';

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
    peer_category: string;
    peer_count: number;
    peer_category_count: number;
    peer_median: number;
    peer_low: number;
    peer_high: number;
    peer_fallback: boolean;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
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

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const table = peerTable(snapshot);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other launch candidate below the watchlist floor, by TVL.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const peers = peersFor(p, table, model);
    const ownPeers = table.byCategory.get(p.category ?? 'Uncategorized');
    const ownPeerCount = ownPeers === undefined ? 0 : ownPeers.count;
    const rawGrowth = finite(p.change_7d, 0);
    const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
    const growthMult = 1 + (growthPct / 100) * model.growth_weight;
    const ageForModel = age ?? model.unknown_age_days;
    const maturityMult = model.maturity_floor + (clamp(ageForModel, 0, model.maturity_days) / model.maturity_days) * model.maturity_range;
    const implied = Math.max(1, Math.round(p.tvl_usd * peers.peer_median * growthMult * maturityMult));
    const low = Math.max(1, Math.round(p.tvl_usd * peers.peer_low * growthMult * maturityMult));
    const high = Math.max(1, Math.round(p.tvl_usd * peers.peer_high * growthMult * maturityMult));
    const odds = tokenOdds(p, age, snapshot, model);
    const farm = farmVerdict(odds.score, implied, p, age, model);
    return { p, age, peers, ownPeerCount, growthPct, growthMult, maturityMult, implied, low, high, odds, farm };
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
      peer_category: s.peers.peer_category,
      peer_count: s.peers.peer_count,
      peer_category_count: s.ownPeerCount,
      peer_median: round4(s.peers.peer_median),
      peer_low: round4(s.peers.peer_low),
      peer_high: round4(s.peers.peer_high),
      peer_fallback: s.peers.peer_fallback,
      growth_pct: round4(s.growthPct),
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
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
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const table = peerTable(snapshot);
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
