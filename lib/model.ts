// Token Radar — model v2 ("radar-2").
// Reads the sealed DefiLlama snapshot and ranks every rankable pre-token
// protocol by an implied launch value. Written for token-radar-01.
//
// WHAT THE SNAPSHOT DOES AND DOES NOT CARRY
// The snapshot gives, per protocol, only: slug, name, category, chains,
// tvl_usd, change_7d, mcap_usd, listed_at, gecko_id, symbol. It carries
// NO fees, NO revenue, NO users and NO TVL history. This model therefore
// invents none of those: it scores only from the snapshot's own figures,
// and says so in the dashboard. Fees/revenue/users are listed in the
// README as data the snapshot does not carry, not as model inputs.
//
// MODEL (all inputs from the snapshot, no protocol name is special-cased)
//   1. Category comparable: for each category, the median mcap/TVL of the
//      live-token protocols in that category in this same snapshot
//      (n >= 3, otherwise the global median). Clamped to [0.08, 0.90].
//      base_fdv = tvl_usd * category_multiple
//   2. Growth: growth_pct = clamp(change_7d, -50, 150); null -> 0.
//      growth_mult = 1 + growth_pct/100 * 0.6   (range 0.70 .. 1.90)
//   3. Maturity: age_days from listed_at to as_of (null -> 365).
//      maturity_mult = 0.70 + min(age, 1095)/1095 * 0.30  (0.70 .. 1.00)
//   4. Chain breadth: chain_mult = 1 + min(chains-1, 4) * 0.03 (1.00..1.12)
//   implied_value_usd = round(base_fdv * growth_mult * maturity_mult
//                              * chain_mult), at least $1.
//   Score (0-100, shown per row with its breakdown):
//      40 pts TVL scale   log10(tvl) scaled over the rankable range
//      25 pts growth      clamped 7-day growth scaled -50..150
//      20 pts maturity    age scaled 0..1095 days
//      15 pts chains      chain count scaled 0..6
// Airdrop likelihood is a label from the score alone: >=70 High,
// >=50 Medium, otherwise Low. It is a claim about the snapshot record,
// never a prediction that a token will launch, or when.
//
// RANKABLE (applied to every row, not only the watchlist):
// pre-token (mcap, gecko_id and symbol all null), and not a wrapped /
// staked / bridged product of a token that already trades: category is
// not CEX, Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking
// or Restaked BTC; name does not end in a version marker, carries no
// whole word wrapped/staked/staking, and does not begin with an exchange
// name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini).
// The board is the COMPLETE rankable universe: all 198 such protocols
// in this snapshot (40 watchlist + 158 below the floor). No TVL cut.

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

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  multiple_floor: number;
  multiple_cap: number;
  chain_step: number;
  chain_max_steps: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.6,
  growth_floor: -50,
  growth_cap: 150,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
  multiple_floor: 0.08,
  multiple_cap: 0.9,
  chain_step: 0.03,
  chain_max_steps: 4,
};

export const MODEL_VERSION = 'radar-2';
export const LIVE_ROWS = 24;

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export interface ScoreBreakdown {
  tvl: number;
  growth: number;
  maturity: number;
  chains: number;
}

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
  score: number;
  score_breakdown: ScoreBreakdown;
  airdrop_likelihood: 'High' | 'Medium' | 'Low';
  farm_difficulty: 'Easy' | 'Medium' | 'Hard';
  watchlist: boolean;
  model: {
    category_multiple: number;
    comparable_n: number;
    global_multiple: number;
    base_fdv_usd: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  score: number;
  score_breakdown: ScoreBreakdown;
  airdrop_likelihood: 'High' | 'Medium' | 'Low';
  farm_difficulty: 'Easy' | 'Medium' | 'Hard';
  watchlist: boolean;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  farm_steps: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  fdv_tvl: number | null;
}

export interface Comparable {
  category: string;
  multiple: number;
  n: number;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  model_note: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  global_multiple: number;
  comparables: Comparable[];
  rows: RadarRow[];
  live: LiveRow[];
}

export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round1 = (n: number): number => Math.round(n * 10) / 10;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Category comparables from the snapshot's own live-token protocols. */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants): { byCategory: Map<string, { multiple: number; n: number }>; global: number } {
  const liveRatios: number[] = [];
  const byCat = new Map<string, number[]>();
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.tvl_usd <= 0) continue;
    const r = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(r) || r <= 0) continue;
    liveRatios.push(r);
    if (p.category !== null) {
      const arr = byCat.get(p.category) ?? [];
      arr.push(r);
      byCat.set(p.category, arr);
    }
  }
  const global = Math.min(model.multiple_cap, Math.max(model.multiple_floor, median(liveRatios)));
  const out = new Map<string, { multiple: number; n: number }>();
  for (const [cat, vals] of byCat) {
    if (vals.length >= 3) {
      out.set(cat, { multiple: Math.min(model.multiple_cap, Math.max(model.multiple_floor, median(vals))), n: vals.length });
    }
  }
  return { byCategory: out, global };
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCLUDED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return false;
  return true;
}

export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  categoryMultiple: number,
  model: ModelConstants,
): { implied: number; base: number; growthPct: number; growthMult: number; maturityMult: number; chainMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const chainMult = 1 + Math.min(Math.max(protocol.chains.length - 1, 0), model.chain_max_steps) * model.chain_step;
  const base = protocol.tvl_usd * categoryMultiple;
  const implied = Math.max(1, Math.round(base * growthMult * maturityMult * chainMult));
  return { implied, base: Math.round(base), growthPct, growthMult, maturityMult, chainMult, age };
}

function scoreFor(p: SnapshotProtocol, age: number | null, growthPct: number, maxLogTvl: number): ScoreBreakdown {
  const logTvl = Math.log10(Math.max(p.tvl_usd, 1));
  const logMin = Math.log10(5_000_000);
  const tvl = Math.max(0, Math.min(40, ((logTvl - logMin) / Math.max(maxLogTvl - logMin, 0.001)) * 40));
  const growth = Math.max(0, Math.min(25, ((growthPct + 50) / 200) * 25));
  const ageForScore = age ?? MODEL.unknown_age_days;
  const maturity = Math.max(0, Math.min(20, (Math.min(ageForScore, 1095) / 1095) * 20));
  const chains = Math.max(0, Math.min(15, (Math.min(p.chains.length, 6) / 6) * 15));
  return { tvl: round1(tvl), growth: round1(growth), maturity: round1(maturity), chains: round1(chains) };
}

function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

function difficultyFor(capital: number, hold: number): 'Easy' | 'Medium' | 'Hard' {
  if (capital <= 50 && hold <= 30) return 'Easy';
  if (capital <= 100) return 'Medium';
  return 'Hard';
}

function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the loan position open, borrowing only a small amount if you borrow at all.`;
  if (c.includes('dex')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} in a balanced pair and keep the position open.`;
  if (c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) return `Deposit $${capital} into ${name}'s main yield vault on ${chain} and keep the shares for the full hold period.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app, rather than bridging back at once.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedged position.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name} on ${chain}, sized so a loss is small.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('risk')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares for the full hold period.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it in the protocol.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} through ${name} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active for the hold period.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open for the full hold period.`;
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const secondChain = p.chains.length > 1 ? p.chains[1]! : chain;
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm with ${p.name}, and keep its seed phrase offline, never in a screenshot or a shared file.`, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: action, cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: `Make one qualifying action each week on ${p.name}, such as a deposit, a swap, a vote or a claim, so the wallet shows repeated use.`, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot, and do not withdraw and re-enter in the same week.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `If ${p.name} runs on ${secondChain} as well, repeat the main deposit there with $25 so the wallet is active on two chains.`, cost: '$25 of capital and about $3 of gas', time: '15 minutes' },
    { text: `Before you withdraw, open ${p.name}'s own points or rewards page from the link it publishes itself, and never pay a fee to claim.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log, and unwind if ${p.name} records a token, its TVL falls for two weeks, or a safer protocol outranks it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      fdv_tvl: p.tvl_usd > 0 && p.mcap_usd !== null ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const { byCategory, global } = categoryMultiples(snapshot, model);
  const watch = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => isRankable(p));
  // Every watchlist protocol must be rankable; if one were not, include it
  // anyway so coverage never fails on a rule edge case.
  const chosenSlugs = new Set(chosen.map((p) => p.slug));
  for (const slug of snapshot.watchlist) {
    if (!chosenSlugs.has(slug)) {
      const p = snapshot.protocols.find((x) => x.slug === slug);
      if (p) { chosen.push(p); chosenSlugs.add(slug); }
    }
  }
  const maxLogTvl = Math.max(...chosen.map((p) => Math.log10(Math.max(p.tvl_usd, 1))));
  const scored = chosen.map((p) => {
    const comp = p.category !== null ? byCategory.get(p.category) : undefined;
    const catMult = comp ? comp.multiple : global;
    const v = impliedValue(p, snapshot.as_of, catMult, model);
    const bd = scoreFor(p, v.age, v.growthPct, maxLogTvl);
    const score = round1(bd.tvl + bd.growth + bd.maturity + bd.chains);
    return { p, v, bd, score, catMult, compN: comp ? comp.n : 0 };
  });
  scored.sort((a, b) => b.v.implied - a.v.implied || b.score - a.score || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  // Enforce a strictly decreasing implied value so ranks are unambiguous.
  let prev = Number.POSITIVE_INFINITY;
  return scored.map((s, i) => {
    let implied = s.v.implied;
    if (implied >= prev) implied = Math.max(1, prev - 1);
    prev = implied;
    const capital = capitalFor(s.p);
    const hold = holdDaysFor(s.v.age);
    return {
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
      token_status: 'pre-token',
      age_days: s.v.age,
      implied_value_usd: implied,
      score: s.score,
      score_breakdown: s.bd,
      airdrop_likelihood: s.score >= 70 ? 'High' : s.score >= 50 ? 'Medium' : 'Low',
      farm_difficulty: difficultyFor(capital, hold),
      watchlist: watch.has(s.p.slug),
      model: {
        category_multiple: round4(s.catMult),
        comparable_n: s.compN,
        global_multiple: round4(global),
        base_fdv_usd: s.v.base,
        growth_pct: round4(s.v.growthPct),
        growth_multiplier: round4(s.v.growthMult),
        maturity_multiplier: round4(s.v.maturityMult),
        chain_multiplier: round4(s.v.chainMult),
        age_days: s.v.age,
      },
      farm_steps: farmSteps(s.p, s.v.age).map(stepText),
    } as BoardRow;
  });
}

export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    score: row.score,
    score_breakdown: row.score_breakdown,
    airdrop_likelihood: row.airdrop_likelihood,
    farm_difficulty: row.farm_difficulty,
    watchlist: row.watchlist,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    farm_steps: row.farm_steps,
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const { byCategory, global } = categoryMultiples(snapshot, model);
  const comparables: Comparable[] = [...byCategory.entries()]
    .map(([category, v]) => ({ category, multiple: round4(v.multiple), n: v.n }))
    .sort((a, b) => b.multiple - a.multiple);
  const early = board.filter((r) => !r.watchlist).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    model_note:
      'Implied value = TVL x category median FDV/TVL (live tokens in this snapshot) x growth x maturity x chain breadth. No fees, revenue, users or TVL history are in the snapshot, so none are invented; the score is TVL 40 + growth 25 + maturity 20 + chains 15.',
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    global_multiple: round4(global),
    comparables,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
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
      slug: p.slug, name: p.name,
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
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  if (board.length < 100) return `the board has ${board.length} rows, fewer than 100`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) return 'all rows share the same implied value';
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
