const socket = io();

const lobbyView = document.getElementById("lobbyView");
const gameView = document.getElementById("gameView");
const playerNameInput = document.getElementById("playerName");
const roomCodeInput = document.getElementById("roomCodeInput");
const connection = document.querySelector(".connection");
const connectionText = document.getElementById("connectionText");
const toast = document.getElementById("toast");

let currentRoom = null;
let myMark = null;
let toastTimer = null;
let localBaseUrl = null;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toast.classList.remove("visible");
  }, 2800);
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch (_error) {
    const field = document.createElement("textarea");
    field.value = value;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand("copy"); } catch (_copyError) {}
    field.remove();
    return copied;
  }
}

async function loadNetworkAddress() {
  try {
    const response = await fetch("/api/network");
    if (!response.ok) return;
    const data = await response.json();
    if (!data.addresses || !data.addresses.length) return;

    if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      localBaseUrl = window.location.origin;
    } else {
      const isPrivate = function (address) {
        const parts = address.ip.split(".").map(Number);
        return parts[0] === 10 ||
          (parts[0] === 192 && parts[1] === 168) ||
          (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31);
      };
      const selected = data.addresses.find(isPrivate) || data.addresses[0];
      localBaseUrl = selected.url;
    }

    document.getElementById("networkUrl").textContent = localBaseUrl;
    document.getElementById("networkAddress").hidden = false;
  } catch (_error) {
    // The game still works when the address helper is unavailable.
  }
}

function playerName() {
  const name = playerNameInput.value.trim();
  return name || "Spieler";
}

function request(eventName, payload, callback) {
  socket.emit(eventName, payload, function (result) {
    if (!result || !result.ok) {
      showToast(result && result.error ? result.error : "Das hat leider nicht funktioniert.");
      return;
    }
    if (callback) callback(result);
  });
}

function enterRoom(room, mark) {
  currentRoom = room;
  myMark = mark;
  lobbyView.hidden = true;
  gameView.hidden = false;
  renderRoom(room);
  const nextUrl = window.location.pathname + "?room=" + encodeURIComponent(room.code);
  window.history.replaceState({}, "", nextUrl);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function returnToLobby() {
  currentRoom = null;
  myMark = null;
  gameView.hidden = true;
  lobbyView.hidden = false;
  window.history.replaceState({}, "", window.location.pathname);
}

function renderRoom(room) {
  if (!room) return;
  currentRoom = room;

  const ownIndex = room.players.findIndex(function (player) {
    return player && player.id === socket.id;
  });
  if (ownIndex !== -1) myMark = ownIndex === 0 ? "X" : "O";

  document.getElementById("roomCode").textContent = room.code;
  const playerX = room.players[0];
  const playerO = room.players[1];

  document.getElementById("playerXName").textContent = playerX ? playerX.name : "Warte auf Spieler…";
  document.getElementById("playerOName").textContent = playerO ? playerO.name : "Warte auf Spieler…";
  document.getElementById("youX").hidden = myMark !== "X";
  document.getElementById("youO").hidden = myMark !== "O";

  const ready = Boolean(playerX && playerO);
  const finished = Boolean(room.winner || room.isDraw);
  const status = document.getElementById("gameStatus");
  const statusText = status.querySelector("strong");
  status.classList.toggle("is-winner", finished);

  if (!ready) {
    statusText.textContent = "Warte auf Mitspieler… Teile den Raumcode.";
  } else if (room.winner) {
    const winner = room.winner === "X" ? playerX : playerO;
    statusText.textContent = (room.winner === myMark ? "Du hast gewonnen!" : "Gewinner: " + winner.name) + " 🎉";
  } else if (room.isDraw) {
    statusText.textContent = "Unentschieden! Gute Runde.";
  } else if (room.turn === myMark) {
    statusText.textContent = "Du bist dran – du spielst " + myMark + ".";
  } else {
    const nextPlayer = room.turn === "X" ? playerX : playerO;
    statusText.textContent = "Warte auf " + nextPlayer.name + " (" + room.turn + ").";
  }

  document.querySelectorAll(".cell").forEach(function (cell) {
    const index = Number(cell.dataset.index);
    const mark = room.board[index];
    cell.textContent = mark || "";
    cell.classList.toggle("mark-x", mark === "X");
    cell.classList.toggle("mark-o", mark === "O");
    cell.disabled = !ready || finished || room.turn !== myMark || Boolean(mark);
    cell.setAttribute("aria-label", "Feld " + (index + 1) + (mark ? ", " + mark : ", frei"));
  });

  document.getElementById("resetButton").disabled = !ready;
}

socket.on("connect", function () {
  connection.classList.add("online");
  connection.classList.remove("offline");
  connectionText.textContent = "Verbunden";
});

socket.on("disconnect", function () {
  connection.classList.remove("online");
  connection.classList.add("offline");
  connectionText.textContent = "Verbindung getrennt";
  showToast("Verbindung zum Spieleserver unterbrochen.");
});

socket.on("connect_error", function () {
  connection.classList.remove("online");
  connection.classList.add("offline");
  connectionText.textContent = "Server nicht erreichbar";
});

socket.on("room:state", function (room) {
  if (currentRoom && currentRoom.code === room.code) {
    renderRoom(room);
  }
});

document.getElementById("createForm").addEventListener("submit", function (event) {
  event.preventDefault();
  request("room:create", { name: playerName() }, function (result) {
    enterRoom(result.room, result.mark);
    showToast("Raum erstellt. Teile den Code mit deinem Mitspieler!");
  });
});

document.getElementById("joinForm").addEventListener("submit", function (event) {
  event.preventDefault();
  const code = roomCodeInput.value.trim().toUpperCase();
  if (code.length !== 5) {
    showToast("Bitte gib einen fünfstelligen Raumcode ein.");
    roomCodeInput.focus();
    return;
  }
  request("room:join", { name: playerName(), code: code }, function (result) {
    enterRoom(result.room, result.mark);
    showToast("Du bist dem Spiel beigetreten.");
  });
});

document.querySelectorAll(".cell").forEach(function (cell) {
  cell.addEventListener("click", function () {
    request("game:move", { index: Number(cell.dataset.index) });
  });
});

document.getElementById("resetButton").addEventListener("click", function () {
  request("game:reset", {});
});

document.getElementById("leaveButton").addEventListener("click", function () {
  socket.emit("room:leave", function () {
    returnToLobby();
  });
});

document.getElementById("copyButton").addEventListener("click", async function () {
  if (!currentRoom) return;
  const baseUrl = localBaseUrl || window.location.origin;
  const link = baseUrl + window.location.pathname + "?room=" + currentRoom.code;
  const copied = await copyText(link);
  showToast(copied ? "Lokaler Raumlink kopiert!" : "Teile stattdessen den Raumcode " + currentRoom.code + ".");
});

document.getElementById("copyNetworkButton").addEventListener("click", async function () {
  const link = localBaseUrl || window.location.origin;
  const copied = await copyText(link);
  showToast(copied ? "Lokale Server-Adresse kopiert!" : "Server-Adresse: " + link);
});

loadNetworkAddress();

const params = new URLSearchParams(window.location.search);
const inviteCode = params.get("room");
if (inviteCode) {
  roomCodeInput.value = inviteCode.toUpperCase().slice(0, 5);
  playerNameInput.focus();
}
