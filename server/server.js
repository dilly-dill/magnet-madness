// Magnet Madness game server.
// Serves the web client and runs authoritative multiplayer rooms over WebSocket.
// Room code comes from the Discord Activity instance id, or a 4 letter code for browser play.

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const { PROMPTS, dealTray } = require("./data");

const PORT = process.env.PORT || 8231;
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const ROUNDS_TOTAL = 8;
const BUILD_SECONDS = 75;
const VOTE_SECONDS = 40;
const REVEAL_MS = 3200;
const SCORES_MS = 12000;

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/config") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ clientId: process.env.DISCORD_CLIENT_ID || null }));
    return;
  }
  let file = url.pathname === "/" ? "/index.html" : url.pathname;
  const full = path.join(PUBLIC_DIR, path.normalize(file));
  if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end("not found"); return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(full)] || "application/octet-stream" });
  fs.createReadStream(full).pipe(res);
});

const wss = new WebSocketServer({ server });
const rooms = new Map();
let nextPlayerId = 1;

function makeRoom(code) {
  return {
    code, players: new Map(), phase: "lobby", round: 0,
    prompt: null, promptDeck: shuffle([...PROMPTS]),
    trays: new Map(), answers: [], votes: new Map(),
    revealIndex: 0, deadline: null, timer: null, lastResults: null
  };
}
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function clearTimer(room) { if (room.timer) { clearTimeout(room.timer); room.timer = null; } }
function setPhaseTimer(room, ms, fn) {
  clearTimer(room);
  room.deadline = Date.now() + ms;
  room.timer = setTimeout(() => { room.timer = null; fn(room); }, ms);
}
function activePlayers(room) { return [...room.players.values()].filter(p => p.connected); }
function hostOf(room) {
  const ps = [...room.players.values()];
  return ps.find(p => p.isHost && p.connected) || ps.find(p => p.connected) || null;
}

function playerView(room, me) {
  const showAuthors = room.phase === "scores" || room.phase === "final";
  return {
    type: "state",
    room: room.code,
    phase: room.phase,
    round: room.round,
    roundsTotal: ROUNDS_TOTAL,
    prompt: room.prompt,
    deadline: room.deadline,
    you: me ? me.id : null,
    isHost: me ? !!(hostOf(room) && hostOf(room).id === me.id) : false,
    players: [...room.players.values()].map(p => ({
      id: p.id, name: p.name, score: p.score, connected: p.connected,
      submitted: room.answers.some(a => a.playerId === p.id),
      voted: room.votes.has(p.id)
    })),
    tray: me ? (room.trays.get(me.id) || null) : null,
    myAnswer: me ? (room.answers.find(a => a.playerId === me.id)?.words || null) : null,
    answers: room.answers.slice(0, room.phase === "reveal" ? room.revealIndex : room.answers.length)
      .map(a => ({
        id: a.id, words: a.words, mine: me ? a.playerId === me.id : false,
        author: showAuthors ? (room.players.get(a.playerId)?.name || "someone") : null,
        votes: showAuthors ? [...room.votes.values()].filter(v => v === a.id).length : null
      })),
    myVote: me ? (room.votes.get(me.id) || null) : null,
    lastResults: showAuthors ? room.lastResults : null
  };
}
function broadcast(room) {
  for (const p of room.players.values()) {
    if (p.connected && p.ws && p.ws.readyState === 1) {
      p.ws.send(JSON.stringify(playerView(room, p)));
    }
  }
}

function startRound(room) {
  room.round += 1;
  if (room.promptDeck.length === 0) room.promptDeck = shuffle([...PROMPTS]);
  room.prompt = room.promptDeck.pop();
  room.trays = new Map();
  room.answers = [];
  room.votes = new Map();
  room.revealIndex = 0;
  room.lastResults = null;
  for (const p of activePlayers(room)) room.trays.set(p.id, dealTray());
  room.phase = "build";
  setPhaseTimer(room, BUILD_SECONDS * 1000, finishBuild);
  broadcast(room);
}
function finishBuild(room) {
  if (room.phase !== "build") return;
  if (room.answers.length === 0) { // nobody answered: skip to a fresh round or end
    if (room.round >= ROUNDS_TOTAL) return endGame(room);
    return startRound(room);
  }
  room.answers = shuffle(room.answers);
  room.phase = "reveal";
  room.revealIndex = 0;
  stepReveal(room);
}
function stepReveal(room) {
  if (room.phase !== "reveal") return;
  room.revealIndex += 1;
  broadcast(room);
  if (room.revealIndex >= room.answers.length) {
    room.phase = "vote";
    setPhaseTimer(room, VOTE_SECONDS * 1000, finishVote);
    broadcast(room);
  } else {
    setPhaseTimer(room, REVEAL_MS, stepReveal);
  }
}
function finishVote(room) {
  if (room.phase !== "vote") return;
  clearTimer(room);
  const possibleVoters = Math.max(0, activePlayers(room).length - 1);
  const gains = new Map();
  for (const a of room.answers) {
    const count = [...room.votes.values()].filter(v => v === a.id).length;
    let gain = count;
    if (possibleVoters > 0 && count === possibleVoters && room.answers.length > 1) gain += 1; // clean sweep bonus
    gains.set(a.playerId, (gains.get(a.playerId) || 0) + gain);
  }
  for (const [pid, gain] of gains) {
    const p = room.players.get(pid);
    if (p) p.score += gain;
  }
  room.lastResults = [...gains.entries()].map(([pid, gain]) => ({
    playerId: pid, name: room.players.get(pid)?.name || "someone", gained: gain
  })).sort((x, y) => y.gained - x.gained);
  room.phase = "scores";
  room.deadline = Date.now() + SCORES_MS;
  broadcast(room);
}
function endGame(room) {
  clearTimer(room);
  room.phase = "final";
  room.deadline = null;
  broadcast(room);
}
function maybeAdvance(room) {
  const act = activePlayers(room);
  if (room.phase === "build" && act.length > 0 && act.every(p => room.answers.some(a => a.playerId === p.id))) finishBuild(room);
  if (room.phase === "vote" && act.length > 0 && act.every(p => room.votes.has(p.id))) finishVote(room);
}

wss.on("connection", (ws) => {
  let me = null, room = null;
  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === "join") {
      const code = String(msg.room || "LOBBY").toUpperCase().slice(0, 64);
      room = rooms.get(code) || makeRoom(code);
      rooms.set(code, room);
      // Resume: a reconnecting client that sends its previous player id gets
      // its seat back (same tray, score and host status), if that seat exists.
      const resumeId = Number(msg.resumeId);
      const existing = Number.isInteger(resumeId) ? room.players.get(resumeId) : null;
      if (existing) {
        me = existing;
        me.ws = ws;
        me.connected = true;
      } else {
        me = { id: nextPlayerId++, name: String(msg.name || "Player").slice(0, 24) || "Player", ws, score: 0, connected: true, isHost: room.players.size === 0 };
        room.players.set(me.id, me);
      }
      broadcast(room);
      return;
    }
    if (!me || !room) return;
    if (msg.type === "start" && hostOf(room)?.id === me.id && room.phase === "lobby" && activePlayers(room).length >= 2) {
      room.round = 0;
      for (const p of room.players.values()) p.score = 0;
      startRound(room);
    }
    if (msg.type === "submit" && room.phase === "build" && Array.isArray(msg.words)) {
      const tray = room.trays.get(me.id) || [];
      const pool = [...tray];
      const words = [];
      for (const w of msg.words.slice(0, 30)) {
        const i = pool.indexOf(w);
        if (i === -1) continue; // word not in tray (or already used): ignore
        pool.splice(i, 1);
        words.push(w);
      }
      if (words.length === 0) return;
      const existing = room.answers.find(a => a.playerId === me.id);
      if (existing) existing.words = words;
      else room.answers.push({ id: "a" + me.id + "-" + room.round, playerId: me.id, words });
      broadcast(room);
      maybeAdvance(room);
    }
    if (msg.type === "vote" && room.phase === "vote") {
      const target = room.answers.find(a => a.id === msg.answerId);
      if (target && target.playerId !== me.id) {
        room.votes.set(me.id, target.id);
        broadcast(room);
        maybeAdvance(room);
      }
    }
    if (msg.type === "next" && hostOf(room)?.id === me.id && room.phase === "scores") {
      clearTimer(room);
      if (room.round >= ROUNDS_TOTAL) endGame(room); else startRound(room);
    }
    if (msg.type === "again" && hostOf(room)?.id === me.id && room.phase === "final") {
      room.round = 0;
      for (const p of room.players.values()) p.score = 0;
      startRound(room);
    }
  });
  ws.on("close", () => {
    if (!me || !room) return;
    if (me.ws !== ws) return; // a newer socket already took over this seat
    me.connected = false;
    me.ws = null;
    if (activePlayers(room).length === 0) {
      clearTimer(room);
      rooms.delete(room.code);
    } else {
      if (me.isHost) { me.isHost = false; const h = activePlayers(room)[0]; if (h) h.isHost = true; }
      broadcast(room);
      maybeAdvance(room);
    }
  });
});

server.listen(PORT, () => console.log("Magnet Madness listening on port " + PORT));
