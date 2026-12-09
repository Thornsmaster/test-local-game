const express = require("express");
const http = require("http");
const path = require("path");
const os = require("os");
const { Server } = require("socket.io");
const { randomInt } = require("crypto");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

const rooms = new Map();
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/network", function (_req, res) {
  const addresses = [];
  Object.values(os.networkInterfaces()).forEach(function (entries) {
    (entries || []).forEach(function (entry) {
      if (entry && entry.family === "IPv4" && !entry.internal &&
          !addresses.some(function (item) { return item.ip === entry.address; })) {
        addresses.push({
          ip: entry.address,
          url: "http://" + entry.address + ":" + PORT
        });
      }
    });
  });
  res.json({ port: PORT, addresses: addresses });
});

app.get("/health", function (_req, res) {
  res.json({ ok: true, service: "test-local-game" });
});

function makeRoomCode() {
  let code;
  do {
    code = "";
    for (let i = 0; i < 5; i += 1) {
      code += CODE_CHARS[randomInt(CODE_CHARS.length)];
    }
  } while (rooms.has(code));
  return code;
}

function cleanName(value) {
  const name = String(value || "").trim().replace(/[<>]/g, "").slice(0, 18);
  return name || "Spieler";
}

function getRoom(socket) {
  return rooms.get(socket.data.roomCode);
}

function roomSnapshot(room) {
  return {
    code: room.code,
    players: room.players.map(function (player) {
      return player ? { id: player.id, name: player.name } : null;
    }),
    board: room.board.slice(),
    turn: room.turn,
    winner: room.winner,
    isDraw: room.isDraw
  };
}

function publishRoom(room) {
  io.to(room.code).emit("room:state", roomSnapshot(room));
}

function winnerFor(board) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];

  for (const line of lines) {
    const a = line[0];
    const b = line[1];
    const c = line[2];
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  return null;
}

function leaveRoom(socket) {
  const room = getRoom(socket);
  if (!room) {
    socket.data.roomCode = null;
    return;
  }

  room.players = room.players.map(function (player) {
    return player && player.id === socket.id ? null : player;
  });

  socket.leave(room.code);
  socket.data.roomCode = null;

  if (room.players.every(function (player) { return !player; })) {
    rooms.delete(room.code);
  } else {
    publishRoom(room);
  }
}

function sendResult(ack, result) {
  if (typeof ack === "function") ack(result);
}

io.on("connection", function (socket) {
  socket.data.roomCode = null;

  socket.on("room:create", function (payload, ack) {
    if (socket.data.roomCode) {
      sendResult(ack, { ok: false, error: "Du bist bereits in einem Raum." });
      return;
    }

    const room = {
      code: makeRoomCode(),
      players: [
        { id: socket.id, name: cleanName(payload && payload.name) },
        null
      ],
      board: Array(9).fill(null),
      turn: "X",
      winner: null,
      isDraw: false
    };

    rooms.set(room.code, room);
    socket.data.roomCode = room.code;
    socket.join(room.code);

    sendResult(ack, { ok: true, mark: "X", room: roomSnapshot(room) });
    publishRoom(room);
  });

  socket.on("room:join", function (payload, ack) {
    if (socket.data.roomCode) {
      sendResult(ack, { ok: false, error: "Du bist bereits in einem Raum." });
      return;
    }

    const code = String(payload && payload.code || "").trim().toUpperCase();
    const room = rooms.get(code);

    if (!room) {
      sendResult(ack, { ok: false, error: "Diesen Raum gibt es nicht. Prüfe den Raumcode." });
      return;
    }

    const slot = room.players.findIndex(function (player) { return !player; });
    if (slot === -1) {
      sendResult(ack, { ok: false, error: "Dieser Raum ist bereits voll." });
      return;
    }

    room.players[slot] = {
      id: socket.id,
      name: cleanName(payload && payload.name)
    };

    socket.data.roomCode = room.code;
    socket.join(room.code);

    sendResult(ack, {
      ok: true,
      mark: slot === 0 ? "X" : "O",
      room: roomSnapshot(room)
    });
    publishRoom(room);
  });

  socket.on("game:move", function (payload, ack) {
    const room = getRoom(socket);
    if (!room) {
      sendResult(ack, { ok: false, error: "Du bist in keinem Spiel." });
      return;
    }

    const playerIndex = room.players.findIndex(function (player) {
      return player && player.id === socket.id;
    });
    const mark = playerIndex === 0 ? "X" : playerIndex === 1 ? "O" : null;
    const index = Number(payload && payload.index);

    if (!mark) {
      sendResult(ack, { ok: false, error: "Du bist kein Spieler in diesem Raum." });
      return;
    }
    if (!Number.isInteger(index) || index < 0 || index > 8) {
      sendResult(ack, { ok: false, error: "Ungültiges Feld." });
      return;
    }
    if (room.players.some(function (player) { return !player; })) {
      sendResult(ack, { ok: false, error: "Warte, bis beide Spieler im Raum sind." });
      return;
    }
    if (room.winner || room.isDraw) {
      sendResult(ack, { ok: false, error: "Die Runde ist bereits beendet." });
      return;
    }
    if (room.turn !== mark) {
      sendResult(ack, { ok: false, error: "Du bist gerade nicht an der Reihe." });
      return;
    }
    if (room.board[index]) {
      sendResult(ack, { ok: false, error: "Dieses Feld ist bereits belegt." });
      return;
    }

    room.board[index] = mark;
    room.winner = winnerFor(room.board);
    room.isDraw = !room.winner && room.board.every(Boolean);
    if (!room.winner && !room.isDraw) {
      room.turn = mark === "X" ? "O" : "X";
    }

    publishRoom(room);
    sendResult(ack, { ok: true });
  });

  socket.on("game:reset", function (_payload, ack) {
    const room = getRoom(socket);
    if (!room || !room.players.some(function (player) {
      return player && player.id === socket.id;
    })) {
      sendResult(ack, { ok: false, error: "Du bist nicht in diesem Spiel." });
      return;
    }

    room.board = Array(9).fill(null);
    room.turn = "X";
    room.winner = null;
    room.isDraw = false;
    publishRoom(room);
    sendResult(ack, { ok: true });
  });

  socket.on("room:leave", function (ack) {
    leaveRoom(socket);
    sendResult(ack, { ok: true });
  });

  socket.on("disconnect", function () {
    leaveRoom(socket);
  });
});

server.listen(PORT, HOST, function () {
  console.log("Test Local Game läuft auf http://localhost:" + PORT);
  console.log("Im Netzwerk erreichbar über http://<IP-DES-SERVER-PC>:" + PORT);
  console.log("Zum Beenden STRG+C drücken.");
});
