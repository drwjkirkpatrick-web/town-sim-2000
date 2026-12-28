// The Town Crier: a period newspaper generated from live city statistics,
// delivered annually or as an extra when something big happens.
import { formatGameDate } from './clock.js';
import { approvalMood } from './approval.js';

export const MASTHEAD = 'The Town Crier';
const MAX_ISSUES = 12;

const fmt = n => Number(n || 0).toLocaleString('en-US');
const money = n => `${n < 0 ? '-$' : '$'}${fmt(Math.abs(Math.round(n || 0)))}`;
const pick = (arr, seed) => arr[Math.abs(Math.floor(seed)) % arr.length];

function leadStory(state, date, seed) {
  const s = state.stats || {};
  const pop = s.population || 0;
  const approval = s.approval ?? 68;
  const mood = approvalMood(approval);
  if (s.bankrupt || state.money < -5000) return {
    headline: 'TREASURY IN THE RED', deck: 'City Hall vows to steady the books',
    body: `With the treasury at ${money(state.money)}, the mayor faces hard choices. Advisors point to tax rates averaging ${(((state.taxRates?.R || 0) + (state.taxRates?.C || 0) + (state.taxRates?.I || 0)) / 3).toFixed(1)}% and urge a careful look at every department line.`,
  };
  if (approval < 38) return {
    headline: 'MAYOR ON THE ROPES', deck: `Approval slumps to ${approval}% — "${mood.label}"`,
    body: `A restive town is asking hard questions. With ${fmt(pop)} residents and ${fmt(s.jobs || 0)} jobs, the lowest grumble appears to be ${lowestIssueName(state)}. The City Hall switchboard has been busy all week.`,
  };
  if (state.lastDisaster && state.monthIndex - state.lastDisaster.monthIndex <= 1) {
    const kind = state.lastDisaster.type.toUpperCase();
    return {
      headline: `${kind} STRIKES ${state.name.toUpperCase()}`, deck: 'Residents count the cost and begin to rebuild',
      body: `A ${state.lastDisaster.type} tore through town this month, leaving ${state.lastDisaster.destroyed ?? 0} buildings destroyed and ${state.lastDisaster.damaged ?? 0} condemned. Crews worked through the night.`,
    };
  }
  if (pop >= 5000) return {
    headline: `${state.name.toUpperCase()} COMES OF AGE`, deck: `Population reaches ${fmt(pop)}`,
    body: `What began as a quiet valley is now a proper city. Officials celebrated at the newly lit town hall, praising ${fmt(s.jobs || 0)} jobs and a liveability score of ${s.landValue ?? 50}.`,
  };
  if ((state.demand?.R ?? 0) > 50) return {
    headline: 'HOUSING BOOM IN THE VALLEY', deck: 'Builders scramble for road-connected lots',
    body: `Residential demand is sizzling at ${state.demand.R}. Families are arriving faster than roofs can be raised. Planners remind readers that new zones still need power and water before they can grow.`,
  };
  if ((state.demand?.C ?? 0) > 45) return {
    headline: 'SHOPS REPORT BRISK TRADE', deck: 'Commercial demand climbs',
    body: `Storefronts along the main streets are filling up as commercial demand reaches ${state.demand.C}. Shopkeepers credit ${fmt(pop)} residents with loosened purse strings.`,
  };
  return {
    headline: pick(['A TOWN WITH PLANS', 'THE QUIET BOOM', 'CIVIC PRIDE ON THE RISE', 'VALLEY LOOKS AHEAD'], seed),
    deck: `${date.label} edition · ${mood.label} mood in City Hall`,
    body: `Residents of ${state.name} woke to another clear morning in the valley. With ${fmt(pop)} people, ${fmt(s.jobs || 0)} jobs and ${money(state.money)} in the treasury, attention turns to the next subdivision, the next service and the next budget.`,
  };
}

function lowestIssueName(state) {
  const s = state.stats || {};
  const issues = [
    ['taxes', Math.max(0, ((state.taxRates?.R || 7) - 7) * 3)],
    ['power', state._power?.shortage ? 40 : (state._power?.plantCount === 0 ? 30 : 0)],
    ['water', state._water?.shortage ? 35 : 0],
    ['unemployment', s.unemployment || 0],
    ['pollution', (s.pollution || 0) * 0.5],
    ['crime', (s.crime || 0) * 0.5],
    ['services', Math.max(0, 40 - (s.serviceCoverage || 0))],
  ];
  issues.sort((a, b) => b[1] - a[1]);
  return issues[0][0];
}

function adviceFor(state) {
  const issue = lowestIssueName(state);
  const s = state.stats || {};
  switch (issue) {
    case 'taxes': return 'Dear Mayor: when the tax rate climbs, demand cools. Trim a point or two and let the RCI gauge breathe before the next election.';
    case 'power': return 'Dear Mayor: a zone without a live wire is just a coloured patch of grass. Check the power overlay in the HUD and string those lines.';
    case 'water': return 'Dear Mayor: dense districts are thirsty. A powered pump on the shore plus a line of mains works wonders.';
    case 'unemployment': return `Dear Mayor: ${s.unemployment || 0}% of workers lack a job. Zone commercial or industrial land with road and power access — the shops will do the rest.`;
    case 'pollution': return 'Dear Mayor: factories pay taxes but their smoke drives down land values. Put a park belt between industry and homes, or pass Pollution Controls.';
    case 'crime': return 'Dear Mayor: a police station or a Neighborhood Watch is cheaper than a nervous town. Coverage radius is eight tiles.';
    default: return 'Dear Mayor: your town is growing steadily. Keep funding the schools and clinics, plant a few trees, and don\'t forget to read your budget.';
  }
}

function briefsFor(state, date, seed) {
  const s = state.stats || {};
  const rng = (i) => seed + i * 977;
  const b = [];
  b.push({ head: 'BUSINESS', text: pick([
    `Property tax receipts stand at ${money(state.finance?.ytd?.revenue?.total || 0)} so far this year.`,
    `Job count holds at ${fmt(s.jobs || 0)} across shops and factories.`,
    `Unemployment is ${s.unemployment || 0}%; the help-wanted board is ${(s.unemployment || 0) > 12 ? 'quiet' : 'busy'}.`,
  ], rng(1)) });
  b.push({ head: 'PUBLIC WORKS', text: pick([
    `The grid carries ${state._power?.capacity || 0} MW against ${Math.round(state._power?.load || 0)} MW of demand.`,
    `Waterworks report ${state._water?.capacity || 0} gallons of capacity and ${state._water?.activePipes || 0} live mains.`,
    `Road crews patched ${state._power?.wireCount ?? 0} pylon stretches this month.`,
  ], rng(2)) });
  b.push({ head: 'SOCIETY', text: pick([
    `Approval of the mayor sits at ${s.approval ?? 68}%. Neighbours describe the mood as "${approvalMood(s.approval ?? 68).label.toLowerCase()}".`,
    `Land values average ${s.landValue ?? 50}. Real estate agents smile for the first time this season.`,
    `The Thursday garden club will meet beside the newest park, weather permitting.`,
  ], rng(3)) });
  b.push({ head: 'SPORTS', text: pick([
    `The Valley Kickers practise on the municipal pitch and welcome new players.`,
    `Rumours suggest a stadium could be on the council agenda if the population keeps climbing.`,
    `Fishing at the lake is reported "excellent, if you ask the fish."`,
  ], rng(4)) });
  b.push({ head: 'WEATHER', text: pick([
    `Fair skies over ${state.name}; a light breeze from the lake.`,
    `Scattered clouds and a chance of civic optimism by midweek.`,
    `Warm afternoon, cool evening — perfect weather for a walk to the shops.`,
  ], rng(5)) });
  return b;
}

export function generateIssue(state, { reason = 'annual', extra = null, seed = (state.seed || 2000) + (state.monthIndex || 0) * 131 } = {}) {
  const date = formatGameDate(state.startYear, state.monthIndex);
  const s = state.stats || {};
  const prev = state.newspaper?.issues || [];
  const id = (prev[prev.length - 1]?.id || 0) + 1;
  let lead;
  if (extra) lead = { headline: extra.headline || 'EXTRA! EXTRA!', deck: extra.deck || 'Special edition', body: extra.body || '' };
  else lead = leadStory(state, date, seed);
  const briefs = briefsFor(state, date, seed);
  return {
    id, reason, date: date.label, monthIndex: state.monthIndex, city: state.name,
    masthead: MASTHEAD, headline: lead.headline, deck: lead.deck, lead: lead.body,
    briefs,
    advice: { column: 'Miss Sim Says', text: adviceFor(state) },
    snapshot: {
      population: Math.round(s.population || 0), approval: Math.round(s.approval ?? 68),
      money: Math.round(state.money), jobs: Math.round(s.jobs || 0), demand: { ...(state.demand || {}) },
    },
  };
}

export function publishIssue(state, opts = {}) {
  if (!state.newspaper) state.newspaper = { issues: [], lastRead: null };
  const issue = generateIssue(state, opts);
  state.newspaper.issues.push(issue);
  if (state.newspaper.issues.length > MAX_ISSUES) state.newspaper.issues.splice(0, state.newspaper.issues.length - MAX_ISSUES);
  return issue;
}

export function publishExtra(state, headline, body, deck = 'Special edition') {
  const issue = publishIssue(state, { reason: 'extra', extra: { headline, body, deck }, seed: (state.seed || 2000) + state.monthIndex * 131 + 7 });
  return issue;
}

export function ensureIssue(state) {
  if (!state.newspaper?.issues?.length) publishIssue(state, { reason: 'annual' });
  return state.newspaper.issues[state.newspaper.issues.length - 1];
}

export function latestIssue(state) {
  const issues = state.newspaper?.issues || [];
  return issues[issues.length - 1] || null;
}
