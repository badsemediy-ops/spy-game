const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

const rooms = {};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}

io.on("connection", socket => {

  socket.on("createRoom", () => {
    const id = Math.random().toString(36).substr(2, 5);
    rooms[id] = {
      players: [],
      leader: socket.id,
      word: "",
      category: "",
      round: 1,
      turn: 0,
      direction: 1,
      phase: "lobby",
      votes: {}
    };
    socket.join(id);
    socket.emit("roomCreated", id);
  });

  socket.on("joinRoom", ({ roomId, name }) => {
    const r = rooms[roomId];
    if (!r) return;
    r.players.push({
      id: socket.id,
      name,
      role: null,
      alive: true,
      checked: false,
      guessed: false
    });
    socket.join(roomId);
    io.to(roomId).emit("update", r);
  });

  socket.on("startGame", ({ roomId, word, category, direction }) => {
    const r = rooms[roomId];
    if (!r || r.players.length < 4) return;

    r.word = word;
    r.category = category;
    r.direction = direction;
    r.phase = "turns";

    shuffle(r.players);
    r.players[0].role = "spy";
    r.players[1].role = "sheriff";
    for (let i = 2; i < r.players.length; i++) {
      r.players[i].role = "player";
    }

    const hint = word[Math.floor(Math.random() * word.length)];

    r.players.forEach(p => {
      if (p.role === "spy") {
        io.to(p.id).emit("role", {
          role: "spy",
          category,
          hint
        });
      } else {
        io.to(p.id).emit("role", {
          role: p.role,
          word
        });
      }
    });

    io.to(roomId).emit("startTurns", r);
  });

  socket.on("nextTurn", roomId => {
    const r = rooms[roomId];
    if (!r) return;
    r.turn = (r.turn + r.direction + r.players.length) % r.players.length;
    io.to(roomId).emit("turnUpdate", r.turn);
  });

  socket.on("spyGuess", ({ roomId, guess }) => {
    const r = rooms[roomId];
    const spy = r.players.find(p => p.id === socket.id);
    if (!spy || spy.guessed) return;

    spy.guessed = true;
    const ok = guess.toLowerCase() === r.word.toLowerCase();
    io.to(roomId).emit("spyTried", spy.name);

    r.players.forEach(p => {
      if (p.role === "sheriff") {
        io.to(p.id).emit("spyResult", ok);
      }
    });

    if (ok) io.to(roomId).emit("gameEnd", "Шпион угадал! Все проиграли.");
  });

  socket.on("checkPlayer", ({ roomId, targetId }) => {
    const r = rooms[roomId];
    const sheriff = r.players.find(p => p.id === socket.id);
    const target = r.players.find(p => p.id === targetId);
    if (!sheriff || sheriff.role !== "sheriff") return;
    io.to(sheriff.id).emit("checkResult", target.role === "spy");
  });

  socket.on("vote", ({ roomId, targetId }) => {
    const r = rooms[roomId];
    r.votes[socket.id] = targetId;
    io.to(roomId).emit("voteUpdate", r.votes);

    if (Object.keys(r.votes).length === r.players.filter(p => p.alive).length) {
      const counts = {};
      Object.values(r.votes).forEach(v => counts[v] = (counts[v] || 0) + 1);
      const outId = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      const out = r.players.find(p => p.id === outId);
      out.alive = false;

      if (out.role === "spy") {
        io.to(roomId).emit("gameEnd", "Шпион выбыл. Все победили!");
      } else {
        r.round++;
        r.votes = {};
        if (r.round > 4) {
          io.to(roomId).emit("gameEnd", "Раунды закончились. Шпион победил.");
        } else {
          io.to(roomId).emit("nextRound", r);
        }
      }
    }
  });

  socket.on("spySurrender", roomId => {
    io.to(roomId).emit("gameEnd", "Шпион сдался. Все победили!");
  });
});

server.listen(3000, () => console.log("▶ http://localhost:3000"));
