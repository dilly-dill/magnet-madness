// Magnet Madness client.
// Works two ways: inside Discord (Embedded App SDK, room = activity instance)
// or in a plain browser (room code). Game state comes from the server.
//
// Build-phase rule that fixes the old bugs: during a round, the tray and the
// answer area are rendered ONLY from the local `placed` model (tray slot
// indices). Server state updates refresh status text and the timer, never the
// tray DOM, so another player submitting can no longer disturb your answer.
// After your first submit, every edit auto-resubmits, so what you see is
// always what the server has.

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
let ws = null;
let state = null;
let placed = []; // tray slot indices, in answer order
let submittedOnce = false;
let builtForKey = ""; // "round|tray..." the tray DOM was built for
let timerInt = null;
let myName = "";
let myRoom = "";
let resendTimer = null;
let reconnectTries = 0;

const FRAGMENTS = new Set(["n't", "'s", "'ll", "'re", "'ve", "ing", "ed", "ly", "s", "er", "est", "un", "re", "!", "?", "..."]);
function smartJoin(words) {
  let out = "";
  for (const w of words) {
    if (!out) out = w;
    else if (FRAGMENTS.has(w)) out += w;
    else out += " " + w;
  }
  return out;
}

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
  myRoom = room; myName = name;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/`);
  ws.onopen = () => {
    reconnectTries = 0;
    const resumeId = sessionStorage.getItem("mm-player-" + room);
    ws.send(JSON.stringify({ type: "join", room, name, resumeId: resumeId ? Number(resumeId) : undefined }));
  };
  ws.onmessage = (ev) => {
    state = JSON.parse(ev.data);
    if (state.you) sessionStorage.setItem("mm-player-" + room, String(state.you));
    render();
  };
  ws.onclose = () => {
    if (reconnectTries < 5) {
      reconnectTries += 1;
      setStatus("Connection wobbled. Rejoining your seat…");
      setTimeout(() => connect(myRoom, myName), 2000);
    } else {
      setStatus("Disconnected. Refresh to rejoin.");
    }
  };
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

function startTimer(fillEl, totalMs) {
  if (timerInt) clearInterval(timerInt);
  timerInt = setInterval(() => {
    if (!state?.deadline) { $(fillEl).style.width = "100%"; return; }
    const left = Math.max(0, state.deadline - Date.now());
    $(fillEl).style.width = Math.min(100, (left / totalMs) * 100) + "%";
  }, 250);
}

// --- Build phase ---
function renderBuild() {
  show("screen-build");
  $("roundNum").textContent = state.round + " of " + state.roundsTotal;
  $("promptText").textContent = state.prompt || "";
  startTimer("timerFill", 75000);
  const key = state.round + "|" + (state.tray || []).join("|");
  if (key !== builtForKey) {
    // New round (or first sight of this tray): reset the local model.
    builtForKey = key;
    placed = [];
    submittedOnce = false;
    if (state.myAnswer && state.tray) {
      // We already have an answer on the server (e.g. after a reconnect):
      // rebuild `placed` from it so the screen matches the server.
      const pool = state.tray.map((w, i) => ({ w, i }));
      for (const w of state.myAnswer) {
        const slot = pool.find(s => s.w === w);
        if (slot) { placed.push(slot.i); pool.splice(pool.indexOf(slot), 1); }
      }
      submittedOnce = placed.length > 0;
    }
    buildTrayDom();
    renderAnswerZone();
  }
  // Status text only from here on; the tray DOM is left alone.
  const submittedCount = state.players.filter(p => p.connected && state.players.find(q => q.id === p.id) && p.submitted).length;
  const totalCount = state.players.filter(p => p.connected).length;
  $("buildStatus").textContent = submittedOnce
    ? "Answer locked in. Keep editing if you like, it updates automatically."
    : `${submittedCount} of ${totalCount} answers in`;
  $("submitBtn").classList.toggle("hidden", submittedOnce);
}
function buildTrayDom() {
  const tray = $("tray");
  tray.innerHTML = "";
  (state.tray || []).forEach((word, i) => {
    const b = document.createElement("button");
    b.className = "magnet";
    b.textContent = word;
    b.dataset.slot = i;
    b.style.transform = `rotate(${(Math.sin(i * 7.3) * 2).toFixed(1)}deg)`;
    b.addEventListener("click", () => {
      if (placed.includes(i)) return;
      placed.push(i);
      refreshTrayMarks();
      renderAnswerZone();
      queueResubmit();
    });
    tray.appendChild(b);
  });
  refreshTrayMarks();
}
function refreshTrayMarks() {
  $("tray").querySelectorAll(".magnet").forEach(b => {
    b.classList.toggle("used", placed.includes(Number(b.dataset.slot)));
  });
}
function renderAnswerZone() {
  const zone = $("answerZone");
  zone.innerHTML = "";
  if (placed.length === 0) {
    zone.innerHTML = '<span class="hint">Tap words below to build your answer…</span>';
    return;
  }
  placed.forEach((slot, pos) => {
    const m = document.createElement("button");
    m.className = "magnet in-answer";
    m.textContent = state.tray[slot];
    m.addEventListener("click", () => {
      placed.splice(pos, 1);
      refreshTrayMarks();
      renderAnswerZone();
      queueResubmit();
    });
    zone.appendChild(m);
  });
}
function currentWords() { return placed.map(slot => state.tray[slot]); }
function queueResubmit() {
  if (!submittedOnce) return;
  clearTimeout(resendTimer);
  resendTimer = setTimeout(() => {
    const words = currentWords();
    if (words.length) send({ type: "submit", words });
  }, 300);
}

// --- Reveal / vote ---
function renderShow() {
  show("screen-show");
  const voting = state.phase === "vote";
  $("showLabel").textContent = voting ? "Vote for the funniest" : "The answers";
  $("showPrompt").textContent = state.prompt || "";
  startTimer("timerFill2", 40000);
  const list = $("answersList");
  list.innerHTML = "";
  for (const a of state.answers) {
    const div = document.createElement("div");
    div.className = "answer-card" + (voting && !a.mine ? " votable" : "") + (a.mine ? " mine" : "") + (state.myVote === a.id ? " picked" : "");
    div.textContent = smartJoin(a.words);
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
  const resDiv = document.createElement("div");
  resDiv.className = "answers";
  for (const a of state.answers) {
    const div = document.createElement("div");
    div.className = "answer-card";
    div.textContent = smartJoin(a.words);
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
  const words = currentWords();
  if (words.length === 0) return;
  submittedOnce = true;
  send({ type: "submit", words });
  renderBuild();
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
