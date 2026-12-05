// Magnet Madness client.
// Works two ways: inside Discord (Embedded App SDK, room = activity instance)
// or in a plain browser (room code). Game state comes from the server.

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let ws = null;
let state = null;
let myAnswer = []; // words I have placed, in order
let lastTrayKey = "";
let timerInt = null;

const screens = ["screen-join", "screen-lobby", "screen-build", "screen-show", "screen-scores", "screen-final"];
function show(id) {
  for (const s of screens) $(s).classList.toggle("hidden", s !== id);
  if (id !== "screen-build" && id !== "screen-show" && timerInt) { clearInterval(timerInt); timerInt = null; }
}
function setStatus(t) { $("status").textContent = t; }

function randomCode() {
  const words = ["PLUM", "GOAT", "MOON", "SOUP", "FROG", "CAKE", "WOLF", "BEAN", "DICE", "KITE"];
  return words[Math.floor(Math.random() * words.length)] + Math.floor(Math.random() * 90 + 10);
}

// --- Discord SDK (optional; game runs fine without it) ---
let discordRoom = null;
async function initDiscord() {
  if (!params.get("frame_id")) return; // not inside Discord
  try {
    const cfg = await (await fetch("/api/config")).json();
    if (!cfg.clientId) return;
    const { DiscordSDK } = await import("https://cdn.jsdelivr.net/npm/@discord/embedded-app-sdk@1.4.0/+esm");
    const sdk = new DiscordSDK(cfg.clientId);
    await sdk.ready();
    discordRoom = String(sdk.instanceId);
    try {
      const parts = await sdk.commands.getInstanceConnectedParticipants();
      const me = parts?.participants?.[0];
      if (me?.username && !$("nameInput").value) $("nameInput").value = me.username;
    } catch { /* names are a nice-to-have */ }
  } catch { /* fall through to browser mode */ }
}

// --- Connection ---
function connect(room, name) {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/`);
  ws.onopen = () => ws.send(JSON.stringify({ type: "join", room, name }));
  ws.onmessage = (ev) => { state = JSON.parse(ev.data); render(); };
  ws.onclose = () => setStatus("Disconnected. Refresh to rejoin.");
  setStatus("Connected to room " + room);
}
function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

// --- Rendering ---
function render() {
  if (!state) return;
  const me = state.players.find(p => p.id === state.you);
  setStatus(`Room ${state.room} · You are ${me ? me.name : "…"}`);
  if (state.phase === "lobby") return renderLobby();
  if (state.phase === "build") return renderBuild();
  if (state.phase === "reveal" || state.phase === "vote") return renderShow();
  if (state.phase === "scores") return renderScores();
  if (state.phase === "final") return renderFinal();
}

function playerLi(p, extra) {
  const li = document.createElement("li");
  if (!p.connected) li.className = "off";
  li.innerHTML = `<span>${escapeHtml(p.name)}${extra || ""}</span><span>${p.score} pts</span>`;
  return li;
}
function renderLobby() {
  show("screen-lobby");
  $("lobbyRoom").textContent = "· room " + state.room;
  const ul = $("playerList");
  ul.innerHTML = "";
  for (const p of state.players) ul.appendChild(playerLi(p, p.id === state.you ? '<span class="tag">you</span>' : ""));
  $("startBtn").classList.toggle("hidden", !state.isHost);
  $("lobbyHint").textContent = state.players.filter(p => p.connected).length < 2
    ? "Waiting for at least one more player. Share the room code (or launch the Activity together in Discord)."
    : state.isHost ? "Ready when you are." : "Waiting for the host to start.";
}

function startTimer(fillEl) {
  if (timerInt) clearInterval(timerInt);
  const total = fillEl === "timerFill" ? 75000 : 40000;
  timerInt = setInterval(() => {
    if (!state?.deadline) { $(fillEl).style.width = "100%"; return; }
    const left = Math.max(0, state.deadline - Date.now());
    $(fillEl).style.width = Math.min(100, (left / total) * 100) + "%";
  }, 250);
}

function renderBuild() {
  show("screen-build");
  $("roundNum").textContent = state.round + " of " + state.roundsTotal;
  $("promptText").textContent = state.prompt || "";
  startTimer("timerFill");
  const trayKey = (state.tray || []).join("|") + "#" + state.round;
  if (trayKey !== lastTrayKey) {
    lastTrayKey = trayKey;
    myAnswer = state.myAnswer ? [...state.myAnswer] : [];
    buildTray();
  }
  const submitted = !!state.myAnswer;
  $("buildStatus").textContent = submitted
    ? "Answer in. Waiting for everyone else…"
    : state.players.filter(p => p.connected && state.players.find(q => q.id === p.id)).length + " players in";
  $("submitBtn").textContent = submitted ? "Update answer" : "Submit answer";
  renderAnswerZone();
}
function buildTray() {
  const tray = $("tray");
  tray.innerHTML = "";
  (state.tray || []).forEach((word, i) => {
    const b = document.createElement("button");
    b.className = "magnet" + (myAnswer.includes(word) && countIn(myAnswer, word) >= countIn(state.tray.slice(0, i + 1), word) ? " used" : "");
    b.textContent = word;
    b.style.transform = `rotate(${(Math.sin(i * 7.3) * 2).toFixed(1)}deg)`;
    b.addEventListener("click", () => {
      if (b.classList.contains("used")) return;
      b.classList.add("used");
      myAnswer.push(word);
      renderAnswerZone();
    });
    tray.appendChild(b);
  });
  renderAnswerZone();
}
function countIn(arr, w) { return arr.filter(x => x === w).length; }
function renderAnswerZone() {
  const zone = $("answerZone");
  zone.innerHTML = "";
  if (myAnswer.length === 0) {
    zone.innerHTML = '<span class="hint">Tap words below to build your answer…</span>';
    return;
  }
  myAnswer.forEach((word, idx) => {
    const m = document.createElement("button");
    m.className = "magnet in-answer";
    m.textContent = word;
    m.addEventListener("click", () => {
      myAnswer.splice(idx, 1);
      lastTrayKey = ""; // force tray rebuild to un-grey the word
      buildTray();
    });
    zone.appendChild(m);
  });
}

function renderShow() {
  show("screen-show");
  const voting = state.phase === "vote";
  $("showLabel").textContent = voting ? "Vote for the funniest" : "The answers";
  $("showPrompt").textContent = state.prompt || "";
  startTimer("timerFill2");
  const list = $("answersList");
  list.innerHTML = "";
  for (const a of state.answers) {
    const div = document.createElement("div");
    div.className = "answer-card" + (voting && !a.mine ? " votable" : "") + (a.mine ? " mine" : "") + (state.myVote === a.id ? " picked" : "");
    div.textContent = a.words.join(" ");
    if (a.author) {
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = `by ${a.author} · ${a.votes} vote${a.votes === 1 ? "" : "s"}`;
      div.appendChild(meta);
    }
    if (voting && !a.mine) div.addEventListener("click", () => send({ type: "vote", answerId: a.id }));
    list.appendChild(div);
  }
  $("voteHint").textContent = voting
    ? (state.myVote ? "Vote locked in. Waiting for everyone else…" : "Tap an answer to vote. You cannot vote for your own.")
    : "Revealing answers…";
}

function renderScores() {
  show("screen-scores");
  $("scoresTitle").textContent = "Round " + state.round + " results";
  const rr = $("roundResults");
  rr.innerHTML = "";
  const list = $("answersList"); // not on this screen; answers shown below via results only
  const resDiv = document.createElement("div");
  resDiv.className = "answers";
  for (const a of state.answers) {
    const div = document.createElement("div");
    div.className = "answer-card";
    div.textContent = a.words.join(" ");
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = `by ${a.author || "someone"} · ${a.votes} vote${a.votes === 1 ? "" : "s"}`;
    div.appendChild(meta);
    resDiv.appendChild(div);
  }
  rr.appendChild(resDiv);
  const ul = $("standings");
  ul.innerHTML = "";
  [...state.players].sort((a, b) => b.score - a.score).forEach(p => ul.appendChild(playerLi(p)));
  $("nextBtn").classList.toggle("hidden", !state.isHost);
  $("nextBtn").textContent = state.round >= state.roundsTotal ? "Finish game" : "Next round";
}
function renderFinal() {
  show("screen-final");
  const sorted = [...state.players].sort((a, b) => b.score - a.score);
  $("finalTitle").textContent = sorted.length ? `🏆 ${sorted[0].name} wins` : "Game over";
  const ul = $("finalStandings");
  ul.innerHTML = "";
  sorted.forEach(p => ul.appendChild(playerLi(p)));
  $("againBtn").classList.toggle("hidden", !state.isHost);
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// --- Wire up ---
$("submitBtn").addEventListener("click", () => {
  if (myAnswer.length === 0) return;
  send({ type: "submit", words: myAnswer });
});
$("startBtn").addEventListener("click", () => send({ type: "start" }));
$("nextBtn").addEventListener("click", () => send({ type: "next" }));
$("againBtn").addEventListener("click", () => send({ type: "again" }));

function joinFromForm(roomOverride) {
  const name = $("nameInput").value.trim() || "Player";
  localStorage.setItem("mm-name", name);
  const room = (roomOverride || $("roomInput").value.trim() || randomCode()).toUpperCase();
  connect(room, name);
}
$("joinBtn").addEventListener("click", () => joinFromForm());
$("createBtn").addEventListener("click", () => joinFromForm(randomCode()));

(async function boot() {
  $("nameInput").value = localStorage.getItem("mm-name") || "";
  await initDiscord();
  const roomParam = params.get("room");
  if (discordRoom || roomParam) {
    $("roomLabel").classList.add("hidden");
    const name = $("nameInput").value.trim();
    if (name) { connect((discordRoom || roomParam).toUpperCase(), name); return; }
    $("joinBtn").addEventListener("click", () => joinFromForm((discordRoom || roomParam).toUpperCase()), { once: true });
  }
  show("screen-join");
})();
