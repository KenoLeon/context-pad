#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.CONTEXT_PAD_PORT) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8'
};

// ── Agent-docs config (whether/where show_doc pushes get saved) ────────────
const CONTEXT_PAD_DIR = path.join(os.homedir(), '.context-pad');
const CONFIG_PATH = path.join(CONTEXT_PAD_DIR, 'config.json');
const DEFAULT_SAVE_DIR = path.join(CONTEXT_PAD_DIR, 'docs');

function expandHome(p) {
  if (p.startsWith('~')) return path.join(os.homedir(), p.slice(1));
  return p;
}

function loadConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return {
      saveDocs: raw.saveDocs !== false,
      saveDir: typeof raw.saveDir === 'string' && raw.saveDir.trim() ? raw.saveDir : DEFAULT_SAVE_DIR
    };
  } catch {
    return { saveDocs: true, saveDir: DEFAULT_SAVE_DIR };
  }
}

function persistConfig() {
  try {
    fs.mkdirSync(CONTEXT_PAD_DIR, { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  } catch (err) {
    console.error('[context-pad-mcp] Could not persist config:', err.message);
  }
}

let config = loadConfig();

function slugify(title) {
  const slug = (title || 'doc')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'doc';
}

function timestampedFilename(title) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${date}-${time}-${slugify(title)}.md`;
}

// The browser sends every notes tab (up to 4) plus which one is active.
// An older page sends only `content`; that reads as a single tab.
let currentNotes = { content: '', tabs: [], active: 0 };
const clients = new Set();

function parseNotesMessage(msg) {
  const tabs = Array.isArray(msg.tabs)
    ? msg.tabs
        .filter((t) => t && typeof t.content === 'string')
        .slice(0, 8)
        .map((t, i) => ({ name: typeof t.name === 'string' && t.name.trim() ? t.name.trim() : `Notes ${i + 1}`, content: t.content }))
    : [];
  const active = Number.isInteger(msg.active) && msg.active >= 0 && msg.active < tabs.length ? msg.active : 0;
  return { content: msg.content, tabs, active };
}

// Pick the tab read_note should return: the active one, or `tab` given as a
// 1-based number (1 = the first "Notes" tab) or a name (case-insensitive).
function pickNoteTab(notes, tab) {
  const tabs = notes.tabs && notes.tabs.length ? notes.tabs : [{ name: 'Notes', content: notes.content || '' }];
  const active = notes.tabs && notes.tabs.length ? notes.active || 0 : 0;
  const list = () => tabs.map((t, i) => `${i + 1}. "${t.name}"`).join(', ');

  let index = active;
  if (tab !== undefined && String(tab).trim() !== '') {
    const wanted = String(tab).trim();
    if (/^\d+$/.test(wanted)) {
      index = Number(wanted) - 1;
    } else {
      index = tabs.findIndex((t) => t.name.toLowerCase() === wanted.toLowerCase());
    }
    if (index < 0 || index >= tabs.length) {
      return { error: `No notes tab "${wanted}". Open notes tabs: ${list()}.` };
    }
  }

  const picked = tabs[index];
  let header = '';
  if (tabs.length > 1) {
    header = `[Notes tab ${index + 1} of ${tabs.length}: "${picked.name}"${index === active ? ' (the one the user has open)' : ''}. ` +
      `All tabs: ${list()}. Pass \`tab\` to read another.]\n\n`;
  }
  return { name: picked.name, content: picked.content, header };
}

function broadcast(message) {
  const payload = JSON.stringify(message);
  let sent = 0;
  for (const ws of clients) {
    if (ws.readyState === ws.OPEN) {
      ws.send(payload);
      sent++;
    }
  }
  return sent;
}

function configMessage() {
  return { type: 'config', saveDocs: config.saveDocs, saveDir: config.saveDir };
}

// Shared by the in-process MCP tool call (when this instance owns the port)
// and the /internal/show_doc route (when another instance forwards to us
// because we're the one that owns the port — see the primary/secondary
// section below).
async function handleShowDoc(content, title) {
  const sent = broadcast({ type: 'show_doc', content, title: title || 'From agent' });
  const lines = [];

  if (sent === 0) {
    lines.push(`No Context Pad tab is currently connected at http://localhost:${PORT}. Ask the user to open it, then try again.`);
  } else {
    lines.push(`Pushed to ${sent} connected Context Pad tab(s).`);
  }

  if (config.saveDocs) {
    try {
      fs.mkdirSync(config.saveDir, { recursive: true });
      const filePath = path.join(config.saveDir, timestampedFilename(title));
      fs.writeFileSync(filePath, content);
      lines.push(`Saved to ${filePath}.`);
    } catch (err) {
      lines.push(`Could not save to disk (${config.saveDir}): ${err.message}`);
    }
  }

  return { text: lines.join(' ') };
}

// ── Static file server + WS upgrade + internal proxy routes ────────────────
const httpServer = http.createServer((req, res) => {
  const urlPath = req.url === '/' ? '/index.html' : req.url.split('?')[0];

  if (req.method === 'GET' && urlPath === '/internal/notes') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(currentNotes));
    return;
  }

  if (req.method === 'POST' && urlPath === '/internal/show_doc') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', async () => {
      let parsed;
      try { parsed = JSON.parse(body); } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON body' }));
        return;
      }
      const result = await handleShowDoc(parsed.content, parsed.title);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    });
    return;
  }

  const filePath = path.join(REPO_ROOT, urlPath);

  // Don't serve anything outside the repo root (path traversal guard)
  const relative = path.relative(REPO_ROOT, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath);
    // no-cache: the browser re-checks on every load, so edits show up on refresh
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
// ws re-emits the underlying HTTP server's bind failure as its own 'error'
// event; without a listener here that's a second unhandled-error crash on
// top of httpServer's — the real handling happens below.
wss.on('error', () => {});

wss.on('connection', (ws) => {
  clients.add(ws);
  // Send the last known notes + current agent-docs config so a freshly
  // opened tab is in sync
  ws.send(JSON.stringify({ type: 'notes', content: currentNotes.content }));
  ws.send(JSON.stringify(configMessage()));

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === 'notes' && typeof msg.content === 'string') {
      currentNotes = parseNotesMessage(msg);
    } else if (msg.type === 'config') {
      config = {
        saveDocs: !!msg.saveDocs,
        saveDir: typeof msg.saveDir === 'string' && msg.saveDir.trim() ? expandHome(msg.saveDir.trim()) : DEFAULT_SAVE_DIR
      };
      persistConfig();
      broadcast(configMessage()); // keep any other open tabs in sync
    }
  });

  ws.on('close', () => clients.delete(ws));
});

function openBrowser(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] :
    process.platform === 'darwin' ? ['open', [url]] :
    ['xdg-open', [url]];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', (err) => {
    console.error(`[context-pad-mcp] Could not auto-open browser: ${err.message}`);
  });
  child.unref();
}

// ── Primary/secondary: multiple Claude Code sessions can each have
// context-pad registered and each spawns its own server.js. Only one can
// actually bind the port — that one ("primary") runs the real HTTP+WS
// server. Every other instance ("secondary") notices the bind failed and
// forwards its tool calls to the primary over local HTTP instead of
// crashing, so read_note/show_doc keep working no matter which session
// you're in.
let resolveIsPrimary;
const isPrimaryPromise = new Promise((resolve) => { resolveIsPrimary = resolve; });

httpServer.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[context-pad-mcp] Port ${PORT} is already in use by another context-pad instance — running as a proxy to it instead.`);
  } else {
    console.error('[context-pad-mcp] HTTP server error:', err.message);
  }
  resolveIsPrimary(false);
});

httpServer.listen(PORT, '127.0.0.1', () => {
  console.error(`[context-pad-mcp] Serving Context Pad on http://localhost:${PORT}`);
  // Opt-in, not opt-out: this fires once per machine, on whichever Claude
  // Code session happens to win the port first — with -s user registration
  // that's essentially any session you start, anywhere. Auto-popping a
  // browser tab on that is more surprising than convenient by default.
  if (process.env.CONTEXT_PAD_AUTO_OPEN) {
    openBrowser(`http://localhost:${PORT}`);
  }
  resolveIsPrimary(true);
});

async function proxyGetNotes() {
  const res = await fetch(`http://127.0.0.1:${PORT}/internal/notes`);
  if (!res.ok) throw new Error(`primary responded ${res.status}`);
  return res.json();
}

async function proxyShowDoc(content, title) {
  const res = await fetch(`http://127.0.0.1:${PORT}/internal/show_doc`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, title })
  });
  if (!res.ok) throw new Error(`primary responded ${res.status}`);
  return res.json();
}

// ── MCP tools ────────────────────────────────────────────────────────────────
const mcp = new McpServer({ name: 'context-pad', version: '0.1.0' });

mcp.registerTool(
  'read_note',
  {
    title: 'Read Context Pad note',
    description:
      "Read the user's Context Pad notes (open at " +
      `http://localhost:${PORT}). Use this when the user refers to ` +
      '"my context pad", "my notes", or "my scratchpad". The user can have up to ' +
      '4 notes tabs; by default this returns the one they have open, and when ' +
      'there are several it lists them all so you can ask for another by `tab`.',
    inputSchema: {
      tab: z.string().optional().describe(
        'Which notes tab to read: its name (e.g. "Notes 2") or its number, ' +
        '1 being the first "Notes" tab. Omit for the tab the user has open.'
      )
    }
  },
  async ({ tab }) => {
    const isPrimary = await isPrimaryPromise;

    let notes;
    if (isPrimary) {
      notes = currentNotes;
    } else {
      try {
        const data = await proxyGetNotes();
        // An older primary answers with just { content }
        notes = typeof data.content === 'string' && !Array.isArray(data.tabs) ? { content: data.content, tabs: [], active: 0 } : data;
      } catch (err) {
        return { content: [{ type: 'text', text: `Could not reach the running context-pad server on port ${PORT}: ${err.message}` }] };
      }
    }

    const picked = pickNoteTab(notes, tab);
    if (picked.error) {
      return { content: [{ type: 'text', text: picked.error }] };
    }
    if (!picked.content || !picked.content.trim()) {
      return { content: [{ type: 'text', text: `${picked.header}(Context Pad notes tab "${picked.name}" is empty.)` }] };
    }
    return { content: [{ type: 'text', text: picked.header + picked.content }] };
  }
);

mcp.registerTool(
  'show_doc',
  {
    title: 'Show a document in Context Pad',
    description:
      'Push a markdown document into the Reader of the user\'s open ' +
      `Context Pad tab (http://localhost:${PORT}) so they can read it formatted ` +
      'instead of as raw chat text. It opens in a new reader tab while there is room ' +
      '(4 max); after that it replaces the oldest doc without unsaved changes. Requires a Context Pad tab to be open at that ' +
      'URL — if zero tabs are connected, tell the user to open it first. Unless the ' +
      'user has turned it off in Settings, the document is also saved to disk.',
    inputSchema: {
      content: z.string().describe('The markdown content to display'),
      title: z.string().optional().describe('A short title for the document')
    }
  },
  async ({ content, title }) => {
    const isPrimary = await isPrimaryPromise;

    if (isPrimary) {
      const result = await handleShowDoc(content, title);
      return { content: [{ type: 'text', text: result.text }] };
    }

    try {
      const result = await proxyShowDoc(content, title);
      return { content: [{ type: 'text', text: result.text || 'Unknown response from the running context-pad server.' }] };
    } catch (err) {
      return { content: [{ type: 'text', text: `Could not reach the running context-pad server on port ${PORT}: ${err.message}` }] };
    }
  }
);

const transport = new StdioServerTransport();
await mcp.connect(transport);
