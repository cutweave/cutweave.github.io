// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Generate src/data/mcp-tools.ts from the product repo's generated files (GAP-08, catalog part).
 *
 * Usage (read the product repo without checking it out):
 *   git -C <product repo> show <sha>:schema/mcp-tools.json              > mcp-tools.json
 *   git -C <product repo> show <sha>:docs/reference/commands.md         > commands.md
 *   git -C <product repo> show <sha>:docs/reference/mcp-core-tools.md   > mcp-core-tools.md
 *   node scripts/gen-mcp-tools.mjs --schema mcp-tools.json --commands commands.md --core-tools mcp-core-tools.md --commit <sha>
 *
 * What is generated:
 *   - the listed tools: schema/mcp-tools.json (name, command, description), checked against the core tool table of
 *     mcp-core-tools.md, which also has the tools the engine registers only with a renderer (`render_frame`,
 *     `render_contact_sheet`: the schema file and commands.md leave them out, so their description is the table's),
 *     the tools marked to load first, and every profile's size and budget;
 *   - the commands reached through `cutweave_execute` (the `catalog` rows of commands.md), the ones only the app may run
 *     (`ui-only`), the hidden ones, and their counts.
 * What is written here, because no generated file has it:
 *   - the groups and the order of the listed tools,
 *   - the minimal profile (MINIMAL_CORE in crates/cutweave-api/src/mcp/catalog.rs: project.info, media.list,
 *     timeline.get, render.frame, job.wait, edit.undo, plus the four generic tools); its size is checked against the table,
 *   - the four generic tools' wording, and the planned tools with the work package that adds them (the `[[pending]]`
 *     table of crates/cutweave-api/mcp_core.toml and docs/wbs/*.md).
 * It stops if a tool has no group, or if the schema file and the core tool table disagree, so nothing goes missing silently.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const schemaPath = arg('schema');
const commandsPath = arg('commands');
const coreToolsPath = arg('core-tools');
const commit = arg('commit');
if (!schemaPath || !commandsPath || !coreToolsPath || !commit) {
  console.error('usage: node scripts/gen-mcp-tools.mjs --schema <mcp-tools.json> --commands <commands.md> --core-tools <mcp-core-tools.md> --commit <sha>');
  process.exit(2);
}
const fail = (msg) => {
  console.error(`gen-mcp-tools: ${msg}`);
  process.exit(1);
};

const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
const byName = new Map(schema.tools.map((t) => [t.name, t.description]));

// mcp-core-tools.md: | `tool` | `command` | hints | description | example |, the generic table, and the profile lines.
const coreDoc = readFileSync(coreToolsPath, 'utf8').replace(/\r\n/g, '\n');
const tableTools = new Map();
const alwaysLoad = new Set();
for (const line of coreDoc.split('\n')) {
  const m = line.match(/^\| `(\w+)` \| `([\w.]+)` \| ([^|]*) \| (.*) \| `.*` \|$/);
  if (m) {
    tableTools.set(m[1], m[4].trim());
    if (m[3].includes('**always**')) alwaysLoad.add(m[1]);
    continue;
  }
  const g = line.match(/^\| `(cutweave_\w+)` \(\*\*always\*\*\) \|/);
  if (g) alwaysLoad.add(g[1]);
}
// Tools the engine lists only with its renderer: in the table, not in the schema file.
const RENDERER = new Set(['render_frame', 'render_contact_sheet']);
for (const n of tableTools.keys()) {
  if (byName.has(n)) continue;
  if (!RENDERER.has(n)) fail(`${n} is in mcp-core-tools.md but not in the schema file, and is not a renderer tool`);
  byName.set(n, tableTools.get(n));
}
for (const n of byName.keys()) if (!tableTools.has(n)) fail(`${n} is in the schema file but not in mcp-core-tools.md`);
for (const n of RENDERER) if (!byName.has(n)) fail(`renderer tool ${n} is not in mcp-core-tools.md`);

const num = (s) => Number(s.replace(/,/g, ''));
const listed = coreDoc.match(/\*\*Listed:\*\* (\d+) tools .*?about (\d+) tokens .*?The budget is (\d+) tools and (\d+) tokens/);
const profileLine = (name) => coreDoc.match(new RegExp(`\\(\`--profile ${name}\`\\): (\\d+) tools of (\\d+), about (\\d+) tokens of (\\d+)`));
if (!listed) fail('no "Listed:" line in mcp-core-tools.md');
const profiles = { standard: [listed[1], listed[3], listed[2], listed[4]] };
for (const p of ['minimal', 'full', 'described']) {
  const m = profileLine(p);
  if (!m) fail(`no line for the ${p} profile in mcp-core-tools.md`);
  profiles[p] = m.slice(1, 5);
}

const MINIMAL = new Set(['project_info', 'media_list', 'timeline_get', 'render_frame', 'job_wait', 'edit_undo']);
if (MINIMAL.size + 4 !== num(profiles.minimal[0])) fail(`the minimal profile lists ${profiles.minimal[0]} tools, the script names ${MINIMAL.size} + 4`);
const IMAGE = new Set(['render_frame', 'render_contact_sheet']);
const GROUPS = [
  ['project', 'Project', ['project_open', 'project_info']],
  ['media', 'Media', ['media_import', 'media_list']],
  ['timeline', 'Timeline and clips', ['timeline_get', 'timeline_insert', 'track_add', 'clip_split', 'clip_trim', 'clip_set_speed', 'item_move', 'item_delete', 'item_set_props', 'timeline_add_marker']],
  ['sequences', 'Sequences', ['sequence_create', 'sequence_set_format']],
  ['motion', 'Keyframes and audio', ['keyframe_set', 'audio_set']],
  ['see', 'See the result', ['render_frame', 'render_contact_sheet']],
  ['export', 'Export', ['export_start']],
  ['jobs', 'Jobs', ['job_status', 'job_wait']],
  ['history', 'History and checkpoints', ['edit_undo', 'edit_redo', 'edit_checkpoint', 'edit_restore']],
  ['view', 'What the person sees in the app', ['view_get', 'view_set']],
];
const grouped = new Set(GROUPS.flatMap((g) => g[2]));
const missing = [...byName.keys()].filter((n) => !grouped.has(n));
if (missing.length) fail(`no group for ${missing.join(', ')}; add it to GROUPS`);
for (const n of grouped) if (!byName.has(n)) fail(`${n} is not in the schema file or the core tool table`);
for (const n of ['cutweave_search_commands', 'cutweave_describe_command', 'cutweave_execute', 'cutweave_query']) {
  if (!coreDoc.includes(`| \`${n}\``)) fail(`generic tool ${n} is not in mcp-core-tools.md`);
}

// commands.md rows: | ns | `cmd` | summary | flags | mcp |. A `ui-only` command is in the catalog but refused to an agent's
// credential (the settings only the app may change), so it is listed apart from what an agent can run.
const catalogByNs = new Map();
const uiOnly = [];
const hidden = [];
let catalogCount = 0;
let totalCommands = 0;
const commandsDoc = readFileSync(commandsPath, 'utf8').replace(/\r\n/g, '\n');
for (const line of commandsDoc.split('\n')) {
  const m = line.match(/^\| (\w+) \| `([\w.]+)` \| .*? \| ([^|]*) \| (core|catalog|hidden) \|$/);
  if (!m) continue;
  totalCommands++;
  if (m[4] === 'hidden') {
    hidden.push(m[2]);
    continue;
  }
  if (m[4] !== 'catalog') continue;
  if (m[3].split(',').map((f) => f.trim()).includes('ui-only')) {
    uiOnly.push(m[2]);
    continue;
  }
  if (!catalogByNs.has(m[1])) catalogByNs.set(m[1], []);
  catalogByNs.get(m[1]).push(m[2]);
  catalogCount++;
}
const header = commandsDoc.match(/\((\d+) in total\)/);
if (!header || num(header[1]) !== totalCommands) fail(`commands.md has ${totalCommands} rows, its header says ${header?.[1]}`);
const NS_TITLES = {
  audio: 'Audio',
  clip: 'Clips',
  compound: 'Compound clips',
  edit: 'History, checkpoints and transactions',
  export: 'Export, presets and queue',
  font: 'Fonts',
  item: 'Items',
  job: 'Jobs',
  keyframe: 'Keyframes',
  media: 'Media',
  plugin: 'Plugins',
  project: 'Project',
  sequence: 'Sequences',
  text: 'Text',
  timeline: 'Timeline',
  track: 'Tracks',
  view: 'View state',
};
for (const ns of catalogByNs.keys()) if (!NS_TITLES[ns]) fail(`no title for namespace ${ns}`);

const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
// Plain text on the page: typographic apostrophes, no Markdown code marks.
const clean = (s) => s.replace(/'/g, '’').replace(/`/g, '');
const toolLine = (n) => {
  const parts = [`name: ${q(n)}`, `does: ${q(clean(byName.get(n)))}`];
  if (MINIMAL.has(n)) parts.push('minimal: true');
  if (IMAGE.has(n)) parts.push('image: true');
  if (alwaysLoad.has(n)) parts.push('alwaysLoad: true');
  return `      { ${parts.join(', ')} },`;
};
const profileTs = (name, route, use) => {
  const [tools, maxTools, tokens, maxTokens] = profiles[name].map(num);
  return `  { name: ${q(name)}, route: ${q(route)}, tools: ${tools}, maxTools: ${maxTools}, tokens: ${tokens}, maxTokens: ${maxTokens}, use: ${q(use)} },`;
};

const groupsTs = GROUPS.map(
  ([id, title, tools]) => `  {\n    id: ${q(id)},\n    title: ${q(title)},\n    tools: [\n${tools.map(toolLine).join('\n')}\n    ],\n  },`,
).join('\n');
const catalogTs = [...catalogByNs.entries()]
  .map(([ns, cmds]) => `  { id: ${q(ns)}, title: ${q(NS_TITLES[ns])}, commands: [${cmds.map(q).join(', ')}] },`)
  .join('\n');
const listedCount = grouped.size;

const out = `// SPDX-License-Identifier: GPL-3.0-or-later
// GENERATED by scripts/gen-mcp-tools.mjs. Do not edit by hand: change the script and run it again.
// Source: the product repo at origin/main ${commit}: schema/mcp-tools.json (the tools), docs/reference/mcp-core-tools.md
// (the core tool table: the renderer tools render_frame and render_contact_sheet, the tools loaded first, the profile
// sizes), docs/reference/commands.md (the commands reached through cutweave_execute), crates/cutweave-api/src/mcp/catalog.rs
// (the minimal profile). Planned tools are named in the script, with the work package from docs/wbs/ that adds them.

export interface McpTool {
  name: string;
  /** One line, plain. The engine's own description. */
  does: string;
  /** Also listed on the minimal profile (\`--profile minimal\`). */
  minimal?: boolean;
  /** Returns an image block plus structured metadata. */
  image?: boolean;
  /** Marked to load at the start for clients that defer tool definitions (\`anthropic/alwaysLoad\`). */
  alwaysLoad?: boolean;
  /** Planned tools: the work package or phase that adds them. */
  when?: string;
}

export interface McpProfile {
  name: string;
  /** The HTTP endpoint; on stdio, \`--profile <name>\`. */
  route: string;
  /** Tools listed, with the four generic ones, and the budget. */
  tools: number;
  maxTools: number;
  /** About this many tokens (bytes of the compact tools/list / 4), and the budget. */
  tokens: number;
  maxTokens: number;
  use: string;
}

export interface McpToolGroup {
  id: string;
  title: string;
  tools: McpTool[];
}

/** Source revision of the catalog below. */
export const CATALOG_COMMIT = ${q(commit)};
/** Commands and queries the engine registers (commands.md header total). */
export const REGISTERED_COMMANDS = ${totalCommands};

/** Listed by \`tools/list\` on the standard profile (${listedCount} tools, plus the 4 generic ones). */
export const CORE_TOOL_GROUPS: McpToolGroup[] = [
${groupsTs}
];

/** The four generic tools. Every profile lists all four. */
export const GENERIC_TOOLS: McpTool[] = [
  { name: 'cutweave_search_commands', does: 'Find commands and queries by keyword or by the words a user would say, including ones not listed as tools.', minimal: true${alwaysLoad.has('cutweave_search_commands') ? ', alwaysLoad: true' : ''} },
  { name: 'cutweave_describe_command', does: 'Get the docs, annotations and full input and output schemas of one command, or of up to eight.', minimal: true${alwaysLoad.has('cutweave_describe_command') ? ', alwaysLoad: true' : ''} },
  {
    name: 'cutweave_execute',
    does: 'Run commands as one all-or-nothing transaction and one undo step. Takes dry_run and expected_rev; steps can reference earlier results with $ref.',
    minimal: true,${alwaysLoad.has('cutweave_execute') ? '\n    alwaysLoad: true,' : ''}
  },
  { name: 'cutweave_query', does: 'Run a read-only query by name, such as item.get or edit.history.', minimal: true${alwaysLoad.has('cutweave_query') ? ', alwaysLoad: true' : ''} },
];

/** The tool lists, from mcp-core-tools.md: size and budget of each (budgets: \`[profiles]\` in crates/cutweave-api/mcp_core.toml). */
export const MCP_PROFILES: McpProfile[] = [
${profileTs('standard', '/mcp', 'The default. For clients that load every tool definition at the start: Claude Desktop, Cursor, Codex, Gemini CLI.')}
${profileTs('described', '/mcp/described', 'The same tools with every parameter described. For clients that defer tool definitions: Claude Code, Copilot CLI.')}
${profileTs('minimal', '/mcp/minimal', 'Look, wait, undo and the four generic tools, for small context windows.')}
${profileTs('full', '/mcp/full', 'The same list as standard for now. The long tail is found by search, not listed.')}
];

/** Commands the engine registers that are not tools (\`catalog\` in commands.md, without \`ui-only\`). Run them with \`cutweave_execute\` (or \`cutweave_query\` for reads). */
export const CATALOG_COMMAND_GROUPS: { id: string; title: string; commands: string[] }[] = [
${catalogTs}
];

/** In the catalog but refused to an agent's credential: settings only the app may change (\`ui-only\` in commands.md). */
export const UI_ONLY_COMMANDS: string[] = [${uiOnly.map(q).join(', ')}];

/** Not exposed over MCP (\`hidden\` in commands.md; the reasons are in schema/parity-exempt.toml). */
export const HIDDEN_COMMANDS: string[] = [${hidden.map(q).join(', ')}];

/** Named in the architecture or the work breakdown; not in \`tools/list\` yet (the \`[[pending]]\` table of mcp_core.toml). */
export const PLANNED_TOOL_GROUPS: McpToolGroup[] = [
  {
    id: 'text',
    title: 'Text and captions',
    tools: [
      { name: 'text_add', does: 'Add a text item. The text.add command exists and runs through cutweave_execute; the listed tool waits for room in the list.', when: 'Phase 3' },
      { name: 'caption_generate', does: 'Make captions from speech.', when: 'WP-3H.01' },
      { name: 'caption_style', does: 'Style captions.', when: 'WP-3H.01' },
    ],
  },
  {
    id: 'effects',
    title: 'Effects and transitions',
    tools: [
      { name: 'effect_add', does: 'Add an effect to a clip or a track.', when: 'WP-4A.06' },
      { name: 'transition_add', does: 'Add a transition between two clips.', when: 'WP-4A.06' },
    ],
  },
  {
    id: 'ai',
    title: 'AI',
    tools: [
      { name: 'ai_generate', does: 'Generate media. Priced before it runs.', when: 'WP-5A.10' },
      { name: 'ai_models', does: 'List the models the gateway can use.', when: 'WP-5A.10' },
    ],
  },
];

/** Served over MCP: read-only views an agent can read and subscribe to (crates/cutweave-api/src/mcp/resources.rs). */
export const MCP_RESOURCES: string[] = [
  'cutweave://project',
  'cutweave://sequence/{id}/timeline',
  'cutweave://catalog/commands',
  'cutweave://frame/{rev}/{t}',
];

/** Named in the architecture; not served yet. */
export const MCP_RESOURCES_PLANNED: string[] = ['cutweave://transcript/{id}', 'cutweave://catalog/models'];

/** Planned. The engine serves no MCP prompts yet. */
export const MCP_PROMPTS: string[] = [
  'make-short',
  'caption-pass',
  'rough-cut',
  'tighten',
  'add-broll',
  'script-to-video',
  'dub',
  'audio-polish',
  'color-match',
  'review-cut',
  'brand-apply',
  'export-for',
  'explain-project',
];

export interface McpTransport {
  name: string;
  command: string;
  note: string;
}

export const MCP_TRANSPORTS: McpTransport[] = [
  {
    name: 'Streamable HTTP',
    command: 'http://127.0.0.1:<port>/mcp',
    note: 'Served by a running engine on localhost, with an agent token from its run-file. /mcp/described, /mcp/minimal and /mcp/full pick the profile.',
  },
  {
    name: 'Attach to the app',
    command: 'cutweave mcp --attach',
    note: 'A stdio proxy to the running engine, so the agent edits the project you have open and you watch it happen.',
  },
  {
    name: 'Headless',
    command: 'cutweave mcp --headless --allow-root <folder>',
    note: 'An engine inside the MCP process, no GUI. For CI, servers and scripted runs.',
  },
];

export const AGENT_KIT_SKILLS: string[] = [
  'cutweave-basics',
  'transcript-editing',
  'shorts-from-longform',
  'captions-and-styling',
  'b-roll-insertion',
  'script-to-storyboard',
  'generate-shots',
  'dubbing-and-translation',
  'audio-polish',
  'color-and-look-matching',
  'reframe-and-aspect',
  'brand-kit-apply',
  'review-and-critique',
  'export-and-delivery',
];
`;
writeFileSync(resolve(root, 'src/data/mcp-tools.ts'), out);
console.error(
  `gen-mcp-tools: ${listedCount} listed tools (+4 generic), ${catalogCount} catalog commands, ${uiOnly.length} ui-only, ${hidden.length} hidden, of ${totalCommands}`,
);
