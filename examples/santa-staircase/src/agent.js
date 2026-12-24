// Floor with the agent SDK, running in the visitor's page. The answers are prepared ones: no AI model is called.
// @a2ui/agent compiles the prepared Express text into A2UI messages, checks them and streams them.
import * as ag from '@a2ui/agent';
import * as wcV1 from '@a2ui/web_core/v1_0';
import { z } from 'zod';
import basicCatalogDocument from 'basic-catalog-json';

export const CUSTOM_CATALOG_ID = 'https://a2uicatalog.ai/demos/santa-staircase/catalog.json';

const ALLOWED_MOODS = new Set(['aurora', 'blizzard', 'starlight']);
const ALLOWED_AUDIO_URLS = new Set(['./track_g.mp3', './track_c.mp3']);
const ALLOWED_SKY_DROPS = new Set(['snow', 'chocolates', 'candy', 'candycane', 'sweets', 'gifts', 'stars', 'gingerbread']);
const ALLOWED_ARRANGEMENTS = new Set(['classic', 'musicbox', 'jazz']);
const ALLOWED_STAGE_PATHS = new Set([
  '/stage/mood',
  '/stage/houses',
  '/stage/audioUrl',
  '/stage/note',
  '/stage/pendingBar',
  '/stage/pendingLabel',
  '/stage/skyDrops',
  '/stage/dropDensity',
  '/stage/bannerText',
  '/stage/arrangement',
]);

const PRESETS = {
  victorian: { label: 'Victorian Classic', mood: 'aurora', houses: 6, key: 'G', style: 'victorian' },
  blizzard:  { label: 'North Pole Express', mood: 'blizzard', houses: 8, key: 'C', style: 'express' },
  starlight: { label: 'Midnight Starlight', mood: 'starlight', houses: 4, key: 'G', style: 'calm' },
};

const SantaReactiveStageApi = {
  name: 'SantaReactiveStage',
  schema: z
    .object({
      audioUrl: wcV1.CommonSchemas.DynamicString,
      mood: wcV1.CommonSchemas.DynamicString.optional(),
      houseCount: wcV1.CommonSchemas.DynamicNumber.optional(),
      title: wcV1.CommonSchemas.DynamicString.optional(),
      accentNote: wcV1.CommonSchemas.DynamicString.optional(),
      enableStressTelemetry: wcV1.CommonSchemas.DynamicBoolean.optional(),
      pendingBar: wcV1.CommonSchemas.DynamicNumber.optional(),
      pendingLabel: wcV1.CommonSchemas.DynamicString.optional(),
      skyDrops: wcV1.CommonSchemas.DynamicString.optional(),
      dropDensity: wcV1.CommonSchemas.DynamicNumber.optional(),
      bannerText: wcV1.CommonSchemas.DynamicString.optional(),
      arrangement: wcV1.CommonSchemas.DynamicString.optional(),
      loop: wcV1.CommonSchemas.DynamicBoolean.optional(),
    })
    .strict(),
};

const customCatalog = new ag.Catalog(CUSTOM_CATALOG_ID, '1.0', [SantaReactiveStageApi], []);

const planBarTransitionFn = new ag.AgentFunction({
  name: 'planBarTransition',
  returnType: 'string',
  schema: z.object({
    brief: z.string().min(1).max(200),
    currentBar: z.number().int().min(0).max(8),
    isPlaying: z.boolean(),
  }),
  handler: async ({ brief, currentBar, isPlaying }) => {
    if (!isPlaying) return `Immediate apply: "${brief}" (playback paused)`;
    const nextBar = currentBar >= 8 ? 1 : currentBar + 1;
    return `Bar-quantised: "${brief}" scheduled cleanly for Bar ${nextBar} downbeat`;
  },
});

const loadedBasicCatalog = ag.Catalog.fromJson(basicCatalogDocument, 'v1.0', basicCatalogDocument.catalogId);
const basicWithAgentFns = loadedBasicCatalog.copyWith({
  agentFunctions: [planBarTransitionFn],
});

const generator = new ag.A2uiGenerator(
  [new ag.CatalogConfig(basicWithAgentFns), new ag.CatalogConfig(customCatalog)],
  undefined,
  new ag.ExpressFormatFactory(),
);

const processor = generator.createProcessor({
  '1.0': { supportedCatalogIds: [basicWithAgentFns.id, customCatalog.id] },
});

const rpcProcessor = new ag.RendererToAgentMessageProcessor({
  catalogs: [basicWithAgentFns, customCatalog],
  onAction: () => false,
});

// Per-session state store (bounded to 64 sessions): holds RendererState, conversation history,
// live stage snapshot, persistent SSE subscribers, and sequential turn queue.
const sessions = new Map();

function defaultStageSnapshot() {
  return {
    mood: 'aurora',
    houses: 6,
    key: 'G',
    audioUrl: './track_g.mp3',
    skyDrops: 'snow',
    dropDensity: 1.0,
    bannerText: '',
    arrangement: 'classic',
  };
}

export function getOrCreateSession(sessionId = 'default') {
  const key = String(sessionId || 'default').slice(0, 64);
  if (sessions.has(key)) {
    const s = sessions.get(key);
    s.lastUsed = Date.now();
    return s;
  }
  if (sessions.size >= 64) {
    let oldestKey = null;
    let oldestTs = Infinity;
    for (const [k, v] of sessions.entries()) {
      if (v.subscribers.size === 0 && v.lastUsed < oldestTs) {
        oldestTs = v.lastUsed;
        oldestKey = k;
      }
    }
    if (oldestKey) sessions.delete(oldestKey);
  }
  const entry = {
    id: key,
    state: new ag.RendererState([basicWithAgentFns, customCatalog], { assumeUnknownSurfaces: true }),
    history: [], // [{ role: 'user'|'assistant', content: string }], capped at 12 messages (6 turns)
    stageSnapshot: defaultStageSnapshot(),
    turnCount: 0,
    subscribers: new Set(),
    queueTail: Promise.resolve(),
    pendingCount: 0,
    lastUsed: Date.now(),
  };
  sessions.set(key, entry);
  return entry;
}

export function resetSession(sessionId = 'default') {
  const s = getOrCreateSession(sessionId);
  s.state = new ag.RendererState([basicWithAgentFns, customCatalog], { assumeUnknownSurfaces: true });
  s.history = [];
  s.stageSnapshot = defaultStageSnapshot();
  s.turnCount = 0;
  s.lastUsed = Date.now();
  broadcastSession(s, 'session_reset', { sessionId: s.id, turnCount: 0 });
  return { sessionId: s.id, reset: true };
}

export function subscribeSession(sessionId, listener) {
  const s = getOrCreateSession(sessionId);
  s.subscribers.add(listener);
  return () => {
    s.subscribers.delete(listener);
  };
}

function broadcastSession(session, event, data) {
  for (const fn of session.subscribers) {
    try { fn(event, data); } catch {}
  }
}

export function enqueueSessionTurn(input = {}, options = {}) {
  const session = getOrCreateSession(input.sessionId);
  session.pendingCount += 1;
  const turnSeq = session.turnCount + session.pendingCount;
  const run = session.queueTail.then(async () => {
    try {
      return await streamFestiveTurn(
        { ...input, sessionId: session.id },
        (ev, payload) => broadcastSession(session, ev, payload),
        options
      );
    } finally {
      session.pendingCount = Math.max(0, session.pendingCount - 1);
    }
  });
  session.queueTail = run.catch(() => {});
  return { sessionId: session.id, queuedTurn: turnSeq, queueDepth: session.pendingCount, promise: run };
}

function escapeExpressStr(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

function makeCueRows(housesCount, activeBar = 0) {
  const names = [
    'Bar 1: Sleigh sweep',
    'Bar 2: Downbeat drop 1',
    'Bar 3: Downbeat drop 2',
    'Bar 4: Downbeat drop 3',
    'Bar 5: Chorus lift',
    'Bar 6: Terrace chime',
    'Bar 7: Final street drop',
    'Bar 8: Moonlit finale',
  ];
  return names.map((title, idx) => {
    const barNum = idx + 1;
    const status = activeBar > barNum ? 'Delivered' : activeBar === barNum ? 'ACTIVE' : 'Queued';
    return { bar: `B${barNum}`, title: `${title} (${housesCount} houses)`, status };
  });
}

function resolveBrief(input = {}, prevStage = null) {
  const prev = prevStage || defaultStageSnapshot();
  const hasExplicitBrief = Boolean(String(input.brief || '').trim());
  const baseKey = PRESETS[input.preset] ? input.preset : 'victorian';
  // Preserve prior session stage state on incremental follow-ups unless explicitly overridden!
  const base = hasExplicitBrief && prevStage
    ? { label: PRESETS[baseKey].label, mood: prev.mood, houses: prev.houses, key: prev.key, style: PRESETS[baseKey].style }
    : { ...PRESETS[baseKey] };

  const brief = String(input.brief || '').trim();
  const lower = brief.toLowerCase();

  if (lower.includes('blizzard') || lower.includes('storm') || lower.includes('encore')) base.mood = 'blizzard';
  else if (lower.includes('star') || lower.includes('calm') || lower.includes('quiet') || lower.includes('midnight') || lower.includes('lullaby')) base.mood = 'starlight';
  else if (lower.includes('aurora') || lower.includes('northern')) base.mood = 'aurora';

  if (/\bc\s*major\b|\bkey\s*c\b|\btranspose\s*c\b|\bencore\b/.test(lower)) base.key = 'C';
  else if (/\bg\s*major\b|\bkey\s*g\b|\btranspose\s*g\b|\bcalm\b/.test(lower)) base.key = 'G';

  const houseMatch = lower.match(/\b([3-8])\s*house/);
  if (houseMatch) base.houses = Number(houseMatch[1]);
  else if (!hasExplicitBrief && input.houses != null && Number.isFinite(Number(input.houses))) {
    base.houses = Math.max(3, Math.min(8, Math.round(Number(input.houses))));
  }

  let skyDrops = hasExplicitBrief && prevStage ? prev.skyDrops : 'snow';
  let dropDensity = hasExplicitBrief && prevStage ? prev.dropDensity : 1.0;
  let bannerText = hasExplicitBrief && prevStage ? prev.bannerText : '';
  let arrangement = ALLOWED_ARRANGEMENTS.has(input.arrangement)
    ? input.arrangement
    : (hasExplicitBrief && prevStage ? prev.arrangement : 'classic');

  if (lower.includes('jazz') || lower.includes('swing') || lower.includes('7th') || lower.includes('rhodes')) arrangement = 'jazz';
  else if (lower.includes('music box') || lower.includes('musicbox') || lower.includes('celesta') || lower.includes('delicate')) arrangement = 'musicbox';
  else if (lower.includes('brass') || lower.includes('classic')) arrangement = 'classic';

  const hasChoc = /choc|truffle|cocoa/.test(lower);
  const hasCandy = /candy|sweet|peppermint|cane|loll/.test(lower);
  if (lower.includes('back to snow') || lower.includes('classic snow') || lower.includes('only snow')) {
    skyDrops = 'snow'; dropDensity = 1.0; bannerText = '';
  } else if (hasChoc && hasCandy) { skyDrops = 'sweets'; dropDensity = 1.6; bannerText = 'CHOCOLATE AND CANDY STORM!'; }
  else if (hasChoc) { skyDrops = 'chocolates'; dropDensity = 1.5; bannerText = 'CHOCOLATES FROM THE SKY!'; }
  else if (lower.includes('cane')) { skyDrops = 'candycane'; dropDensity = 1.5; bannerText = 'CANDY CANE FALL!'; }
  else if (hasCandy) { skyDrops = 'candy'; dropDensity = 1.5; bannerText = 'PEPPERMINT CANDY RAIN!'; }
  else if (lower.includes('gingerbread')) { skyDrops = 'gingerbread'; dropDensity = 1.4; bannerText = 'GINGERBREAD PARADE!'; }
  else if (lower.includes('falling star') || lower.includes('gold star') || lower.includes('stardust') || lower.includes('starfall')) { skyDrops = 'stars'; dropDensity = 1.5; bannerText = 'GOLDEN STARFALL!'; }
  else if (lower.includes('raining gift') || lower.includes('raining present') || lower.includes('gift storm')) { skyDrops = 'gifts'; dropDensity = 1.5; bannerText = 'GIFT BOX SHOWER!'; }

  if (lower.includes('heavy') || lower.includes('more ') || lower.includes('max') || lower.includes('double')) {
    dropDensity = Math.min(3.0, Number((dropDensity + 0.6).toFixed(1)));
  }

  let surfaceMode = 'cuesheet';
  if (lower.includes('manifest') || lower.includes('checklist') || lower.includes('checkbox')) {
    surfaceMode = 'manifest';
  } else if (lower.includes('harmony') || lower.includes('music') || lower.includes('bpm') || lower.includes('dashboard') || lower.includes('chords')) {
    surfaceMode = 'harmony';
  } else if (lower.includes('control') || lower.includes('slider') || lower.includes('board') || lower.includes('mixer')) {
    surfaceMode = 'controls';
  } else if (skyDrops !== 'snow' && !lower.includes('cue sheet')) {
    surfaceMode = 'sweets_studio';
  }

  const label = brief ? brief.slice(0, 72) : base.label;
  return { ...base, label, surfaceMode, skyDrops, dropDensity, bannerText, arrangement };
}

function buildDeterministicExpress(plan, isPlaying, targetBar) {
  const audioUrl = plan.key === 'C' ? './track_c.mp3' : './track_g.mp3';
  const noteText = `${plan.label}: ${plan.houses} houses, ${plan.key} major`;
  const summaryText = `Your request: ${plan.label} (${plan.houses} houses, ${plan.key} major).`;

  const stageBlock = [
    `<a2ui>`,
    `surface("f7-stage")`,
    `$/stage/mood = "${escapeExpressStr(plan.mood)}"`,
    `$/stage/houses = ${plan.houses}`,
    `$/stage/audioUrl = "${audioUrl}"`,
    `$/stage/arrangement = "${escapeExpressStr(plan.arrangement || 'classic')}"`,
    `$/stage/skyDrops = "${escapeExpressStr(plan.skyDrops || 'snow')}"`,
    `$/stage/dropDensity = ${plan.dropDensity || 1.0}`,
    `$/stage/bannerText = "${escapeExpressStr(plan.bannerText || '')}"`,
    `$/stage/note = "${escapeExpressStr(noteText)}"`,
    `$/stage/pendingBar = 0`,
    `$/stage/pendingLabel = ""`,
    `</a2ui>`,
  ].join('\n');

  if (plan.surfaceMode === 'sweets_studio') {
    return [
      `Sending ${plan.skyDrops} down from the sky, with a card to match.`,
      stageBlock,
      `<a2ui>`,
      `surface("f7-cuesheet", update=true)`,
      `root = Card(Column([`,
      `  Text("## Sweet sky", variant="body"),`,
      `  Text($/summary, variant="caption"),`,
      `  CheckBox("Chocolates", $/sweets/choc),`,
      `  CheckBox("Candy canes", $/sweets/cane),`,
      `  CheckBox("Peppermints", $/sweets/mint),`,
      `  Divider(),`,
      `  Row([`,
      `    Button(Text("More gingerbread", variant="body"), "primary", Event("agent_followup", {brief: "Rain gingerbread men in C major with 7 houses"})),`,
      `    Button(Text("Falling stars", variant="body"), "default", Event("agent_followup", {brief: "Golden starfall in starlight mood"})),`,
      `    Button(Text("Back to Snow", variant="body"), "default", Event("agent_followup", {brief: "Classic snow and 8-bar cue sheet"}))`,
      `  ], justify="start", align="center")`,
      `]))`,
      `$/summary = "${escapeExpressStr(summaryText)}"`,
      `$/sweets/choc = true`,
      `$/sweets/cane = true`,
      `$/sweets/mint = true`,
      `</a2ui>`,
    ].join('\n');
  }

  if (plan.surfaceMode === 'manifest') {
    const nextMood = plan.mood === 'blizzard' ? 'aurora' : 'blizzard';
    const nextKey = plan.key === 'C' ? 'G' : 'C';
    return [
      `Here is a gift checklist.`,
      stageBlock,
      `<a2ui>`,
      `surface("f7-cuesheet", update=true)`,
      `root = Card(Column([`,
      `  Text("## Gift checklist", variant="body"),`,
      `  Text($/summary, variant="caption"),`,
      `  CheckBox("No. 1 Georgian: Wooden train set", $/manifest/h1),`,
      `  CheckBox("No. 2 Tudor: Hand-knitted scarf", $/manifest/h2),`,
      `  CheckBox("No. 3 Mansard: Brass telescope", $/manifest/h3),`,
      `  CheckBox("No. 4 Bakery: Gingerbread tin", $/manifest/h4),`,
      `  Divider(),`,
      `  Row([`,
      `    Button(Text("Change to ${nextMood}, ${nextKey} major", variant="body"), "primary", Event("agent_followup", {brief: "Switch to ${nextMood} in ${nextKey} major with harmony dashboard", mood: "${nextMood}", key: "${nextKey}"})),`,
      `    Button(Text("Back to the song list", variant="body"), "default", Event("agent_followup", {brief: "Restore the classic 8-bar cue sheet"}))`,
      `  ], justify="start", align="center")`,
      `]))`,
      `$/summary = "${escapeExpressStr(summaryText)}"`,
      `$/manifest/h1 = true`,
      `$/manifest/h2 = true`,
      `$/manifest/h3 = false`,
      `$/manifest/h4 = false`,
      `</a2ui>`,
    ].join('\n');
  }

  if (plan.surfaceMode === 'harmony') {
    const chordSeq = plan.key === 'C' ? 'C -> F -> G7 -> C' : 'G -> C -> D7 -> G';
    const altKey = plan.key === 'C' ? 'G' : 'C';
    return [
      `Here is a card about the music.`,
      stageBlock,
      `<a2ui>`,
      `surface("f7-cuesheet", update=true)`,
      `root = Card(Column([`,
      `  Text("## About the music", variant="body"),`,
      `  Text($/summary, variant="caption"),`,
      `  Text("${plan.key} major (${chordSeq}), 120 beats a minute", variant="body"),`,
      `  Text("Sky: ${plan.mood}. ${plan.houses} houses. Falling: ${plan.skyDrops}.", variant="caption"),`,
      `  Divider(),`,
      `  Row([`,
      `    Button(Text("Change to ${altKey} major and list the gifts", variant="body"), "primary", Event("agent_followup", {brief: "Transpose to ${altKey} major and show interactive gift manifest", key: "${altKey}"})),`,
      `    Button(Text("Chocolate blizzard", variant="body"), "default", Event("agent_followup", {brief: "Add chocolates and candy blizzard in C major with 8 houses"}))`,
      `  ], justify="start", align="center")`,
      `]))`,
      `$/summary = "${escapeExpressStr(summaryText)}"`,
      `</a2ui>`,
    ].join('\n');
  }

  if (plan.surfaceMode === 'controls') {
    return [
      `Here is a sleigh control board.`,
      stageBlock,
      `<a2ui>`,
      `surface("f7-cuesheet", update=true)`,
      `root = Card(Column([`,
      `  Text("## Sleigh controls", variant="body"),`,
      `  Text($/summary, variant="caption"),`,
      `  Slider(label="Sleigh bell sparkle", min=0, max=100, value=$/ctrl/shimmer),`,
      `  CheckBox("Snow sparkle at the end", $/ctrl/sparkle),`,
      `  Divider(),`,
      `  Row([`,
      `    Button(Text("Launch C-Major Blizzard", variant="body"), "primary", Event("agent_followup", {brief: "Blizzard in C major with 8 houses and gift manifest"})),`,
      `    Button(Text("Calm Starlight (4 Houses)", variant="body"), "default", Event("agent_followup", {brief: "Midnight starlight in G major with 4 houses and harmony card"}))`,
      `  ], justify="start", align="center")`,
      `]))`,
      `$/summary = "${escapeExpressStr(summaryText)}"`,
      `$/ctrl/shimmer = 75`,
      `$/ctrl/sparkle = true`,
      `</a2ui>`,
    ].join('\n');
  }

  const cuesExpress = JSON.stringify(makeCueRows(plan.houses, isPlaying ? targetBar : 0));
  return [
    `Updating the scene and the song list.`,
    stageBlock,
    `<a2ui>`,
    `surface("f7-cuesheet", update=true)`,
    `cueRow = Row([Text($bar, variant="caption"), Text($title, variant="caption"), Text($status, variant="caption")], justify="spaceBetween", align="center")`,
    `root = Card(Column([`,
    `  Text("## The song, bar by bar", variant="body"),`,
    `  Text($/summary, variant="caption"),`,
    `  List(_template($/cues, cueRow), direction="vertical"),`,
    `  Button(Text("Ask for a gift checklist", variant="body"), "default", Event("agent_followup", {brief: "Build an interactive gift manifest with delivery checkboxes"}))`,
    `]))`,
    `$/summary = "${escapeExpressStr(summaryText)}"`,
    `$/cues = ${cuesExpress}`,
    `</a2ui>`,
  ].join('\n');
}

export function validateSingleMessage(msg) {
  if (msg.updateDataModel) {
    const { surfaceId, path, value } = msg.updateDataModel;
    if (surfaceId === 'f7-stage') {
      if (!ALLOWED_STAGE_PATHS.has(path)) {
        throw new Error(`Disallowed f7-stage path: ${path}`);
      }
      if (path === '/stage/mood' && !ALLOWED_MOODS.has(value)) {
        throw new Error(`Invalid /stage/mood "${value}". Must be aurora, blizzard, or starlight.`);
      }
      if (path === '/stage/houses' && (!Number.isInteger(value) || value < 3 || value > 8)) {
        throw new Error(`Invalid /stage/houses "${value}". Must be an integer from 3 to 8.`);
      }
      if (path === '/stage/audioUrl' && !ALLOWED_AUDIO_URLS.has(value)) {
        throw new Error(`Disallowed /stage/audioUrl "${value}". Must be "./track_g.mp3" or "./track_c.mp3".`);
      }
      if (path === '/stage/skyDrops' && !ALLOWED_SKY_DROPS.has(value)) {
        throw new Error(`Invalid /stage/skyDrops "${value}". Allowed: ${[...ALLOWED_SKY_DROPS].join(', ')}.`);
      }
      if (path === '/stage/arrangement' && !ALLOWED_ARRANGEMENTS.has(value)) {
        throw new Error(`Invalid /stage/arrangement "${value}". Allowed: classic, musicbox, jazz.`);
      }
      if (path === '/stage/dropDensity' && (typeof value !== 'number' || value < 0.5 || value > 3.0)) {
        throw new Error(`Invalid /stage/dropDensity "${value}". Must be a number from 0.5 to 3.0.`);
      }
      if ((path === '/stage/note' || path === '/stage/pendingLabel' || path === '/stage/bannerText') && (typeof value !== 'string' || value.length > 200)) {
        throw new Error(`Invalid string for ${path} (max 200 chars).`);
      }
    } else if (surfaceId === 'f7-cuesheet') {
      if (JSON.stringify(value ?? null).length > 16_000) {
        throw new Error(`Data value at ${path} exceeds 16 KB limit.`);
      }
    } else {
      throw new Error(`Unknown target surfaceId "${surfaceId}". Use "f7-stage" or "f7-cuesheet".`);
    }
    return;
  }

  if (msg.deleteSurface) {
    if (msg.deleteSurface.surfaceId !== 'f7-cuesheet') {
      throw new Error(`deleteSurface is permitted only on "f7-cuesheet" (got "${msg.deleteSurface.surfaceId}").`);
    }
    return;
  }

  if (msg.createSurface) {
    if (msg.createSurface.surfaceId !== 'f7-cuesheet') {
      throw new Error(`Dynamic createSurface is permitted only on "f7-cuesheet" (got "${msg.createSurface.surfaceId}").`);
    }
    return;
  }

  if (msg.updateComponents) {
    const { surfaceId, components } = msg.updateComponents;
    if (surfaceId !== 'f7-cuesheet') {
      throw new Error(`Dynamic updateComponents is permitted only on surface "f7-cuesheet" (got "${surfaceId}").`);
    }
    if (!Array.isArray(components) || components.length === 0) {
      throw new Error('updateComponents must contain at least one component.');
    }
    return;
  }

  throw new Error('Only updateDataModel (f7-stage, f7-cuesheet) and Surface 3 generative updates are permitted.');
}

export function validateStageMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('Express output compiled to 0 A2UI messages.');
  }
  let sawStageUpdate = false;
  for (const msg of messages) {
    validateSingleMessage(msg);
    if (msg.updateDataModel?.surfaceId === 'f7-stage') sawStageUpdate = true;
  }
  if (!sawStageUpdate) {
    throw new Error('Response must update surface("f7-stage") data paths.');
  }
}

async function* streamDeterministic(text, chunkSize = 56, delayMs = 0) {
  for (let i = 0; i < text.length; i += chunkSize) {
    yield text.slice(i, i + chunkSize);
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  }
}

let callSeq = 0;

export async function streamFestiveTurn(input = {}, onEvent = () => {}, options = {}) {
  const simulateDelayMs = options.simulateDelayMs ?? 10;
  const session = getOrCreateSession(input.sessionId);
  const state = session.state;

  let inboundActionNote = null;
  if (input.actionMessage) {
    const actionRes = await rpcProcessor.processMessage(input.actionMessage);
    const act = input.actionMessage.action;
    inboundActionNote = `Validated inbound v1.0 action "${act.name}" from ${act.surfaceId}/${act.sourceComponentId} (routed to agent)`;
    if (act.context) {
      if (act.context.brief && !input.brief) input = { ...input, brief: String(act.context.brief) };
      if (act.context.houses && !input.houses) input = { ...input, houses: Number(act.context.houses) };
    }
  }

  const plan = resolveBrief(input, session.turnCount > 0 ? session.stageSnapshot : null);
  const isPlaying = Boolean(input.isPlaying);
  const currentBar = Math.max(0, Math.min(8, Math.round(Number(input.currentBar || 0))));
  const targetBar = isPlaying ? (currentBar >= 8 ? 1 : currentBar + 1) : 0;
  const nextTurnNum = session.turnCount + 1;

  callSeq += 1;
  const rpcResult = await rpcProcessor.processMessage({
    version: '1.0',
    callAgentFunction: {
      functionCallId: `santa-call-${callSeq}`,
      surfaceId: 'f7-director',
      callFunction: {
        '@call': 'planBarTransition',
        catalogId: basicWithAgentFns.id,
        args: { brief: plan.label, currentBar, isPlaying },
      },
    },
  });
  const rpcResp = rpcResult.replies?.[0]?.agentFunctionResponse;
  if (rpcResp?.error) throw new Error(`AgentFunction RPC failed: ${rpcResp.error.message}`);
  const fnReply = rpcResp?.value ?? rpcResp?.result ?? 'Planned';

  onEvent('meta', {
    sdk: '@a2ui/agent@0.4.1',
    sessionId: session.id,
    turnNumber: nextTurnNum,
    historyTurns: Math.floor(session.history.length / 2),
    targetBar,
    plan,
    inboundActionNote,
    agentFunctionRpc: { handled: rpcResult.handled, functionName: 'planBarTransition', reply: fnReply },
  });

  if (input.testInvalid) {
    // 2-layer security showcase: (1) ExpressCompiler blocks <script>/unknown component, (2) Bounds guard blocks houses=999 + evil URL!
    const brokenExpress = `<a2ui>\nsurface("f7-cuesheet", update=true)\nroot = ScriptInjector(html="<script>alert(1)</script>")\n</a2ui>`;
    const errStream = processor.openStream({ state, afterRejectedBlock: 'continue' });
    const errParts = [...errStream.feed(brokenExpress), ...errStream.close()];
    const errPart = errParts.find((p) => p.type === 'error');
    if (!errPart) throw new Error('Expected openStream to emit ErrorPart on ScriptInjector');
    let boundsReason = '';
    try {
      validateSingleMessage({ version: '1.0', updateDataModel: { surfaceId: 'f7-stage', path: '/stage/houses', value: 999 } });
    } catch (bErr) {
      boundsReason = bErr.message;
    }
    const refused = {
      sdkReason: errPart.error.detail || errPart.error.message,
      rangeReason: boundsReason,
    };
    onEvent('refused', refused);
    return refused;
  }

  const runStreamPass = async (chunkIter) => {
    const stream = processor.openStream({ state, afterRejectedBlock: 'continue' });
    let rawText = '';
    const collectedMsgs = [];
    const collectedErrors = [];
    const pendingCompsBySurface = new Map();

    const flushPendingComps = (sid) => {
      const compMap = pendingCompsBySurface.get(sid);
      if (!compMap || compMap.size === 0) return [];
      pendingCompsBySurface.delete(sid);
      const comps = [...compMap.values()];
      if (sid === 'f7-cuesheet' && compMap.has('root')) {
        const delMsg = { version: '1.0', deleteSurface: { surfaceId: sid } };
        const createMsg = {
          version: '1.0',
          createSurface: {
            surfaceId: sid,
            catalogId: basicWithAgentFns.id,
            components: comps,
            dataModel: {},
          },
        };
        validateSingleMessage(delMsg);
        validateSingleMessage(createMsg);
        collectedMsgs.push(delMsg, createMsg);
        return [delMsg, createMsg];
      }
      const merged = { version: '1.0', updateComponents: { surfaceId: sid, components: comps } };
      validateSingleMessage(merged);
      collectedMsgs.push(merged);
      return [merged];
    };

    const handleParts = (parts) => {
      for (const p of parts) {
        if (p.type === 'text') {
          onEvent('text', { text: p.text });
        } else if (p.type === 'error') {
          const msg = p.error?.detail || p.error?.message || 'Express compilation error';
          collectedErrors.push({ name: p.error?.name || 'ErrorPart', message: msg });
          onEvent('error_part', { name: p.error?.name || 'ErrorPart', message: msg });
        } else if (p.type === 'a2ui') {
          const readyToEmit = [];
          for (const m of p.a2ui) {
            validateSingleMessage(m);
            if (m.updateComponents) {
              const sid = m.updateComponents.surfaceId;
              const compMap = pendingCompsBySurface.get(sid) || new Map();
              for (const c of m.updateComponents.components) {
                compMap.set(c.id, c);
              }
              pendingCompsBySurface.set(sid, compMap);
            } else {
              const sid = m.updateDataModel?.surfaceId;
              if (sid && pendingCompsBySurface.has(sid)) {
                readyToEmit.push(...flushPendingComps(sid));
              }
              collectedMsgs.push(m);
              readyToEmit.push(m);
            }
          }
          if (readyToEmit.length > 0) {
            onEvent('a2ui', { messages: readyToEmit });
          }
        }
      }
    };

    for await (const chunk of chunkIter) {
      rawText += chunk;
      onEvent('token', { chunk });
      handleParts(stream.feed(chunk));
    }
    handleParts(stream.close());
    for (const sid of [...pendingCompsBySurface.keys()]) {
      const flushed = flushPendingComps(sid);
      if (flushed.length > 0) onEvent('a2ui', { messages: flushed });
    }
    return { rawText, collectedMsgs, collectedErrors };
  };

  const expressDsl = buildDeterministicExpress(plan, isPlaying, targetBar);
  const { collectedMsgs: messages } = await runStreamPass(streamDeterministic(expressDsl, 56, simulateDelayMs));

  // Update persistent session memory + live stage snapshot for multi-turn continuity!
  session.turnCount = nextTurnNum;
  for (const m of messages) {
    if (m.updateDataModel?.surfaceId === 'f7-stage') {
      const p = m.updateDataModel.path;
      const v = m.updateDataModel.value;
      if (p === '/stage/mood') session.stageSnapshot.mood = v;
      else if (p === '/stage/houses') session.stageSnapshot.houses = v;
      else if (p === '/stage/audioUrl') {
        session.stageSnapshot.audioUrl = v;
        session.stageSnapshot.key = v.includes('track_c') ? 'C' : 'G';
      } else if (p === '/stage/skyDrops') session.stageSnapshot.skyDrops = v;
      else if (p === '/stage/dropDensity') session.stageSnapshot.dropDensity = v;
      else if (p === '/stage/bannerText') session.stageSnapshot.bannerText = v;
      else if (p === '/stage/arrangement') session.stageSnapshot.arrangement = v;
    }
  }

  const resolvedPlan = {
    ...plan,
    ...session.stageSnapshot,
  };

  const donePayload = { turnNumber: session.turnCount, plan: resolvedPlan, targetBar, expressDsl, messages };
  onEvent('done', donePayload);
  return donePayload;
}
