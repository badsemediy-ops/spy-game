const socket = io();
let roomId;

function create() {
  socket.emit("createRoom");
}

function join() {
  roomId = document.getElementById("room").value;
  const name = document.getElementById("name").value;
  socket.emit("joinRoom", { roomId, name });
  document.getElementById("menu").classList.add("hidden");
  document.getElementById("game").classList.remove("hidden");
}

socket.on("roomCreated", id => {
  alert("Код комнаты: " + id);
  roomId = id;
});

socket.on("role", d => {
  document.getElementById("info").innerHTML =
    d.role === "spy"
      ? `Ты ШПИОН<br>Категория: ${d.category}<br>Подсказка: ${d.hint}`
      : `Твоя роль: ${d.role}<br>Слово: ${d.word}`;

  if (d.role === "spy") {
    document.getElementById("controls").innerHTML = `
      <input id="guess">
      <button onclick="guess()">Угадать</button>
      <button onclick="surrender()">Сдаться</button>`;
  }
});

function guess() {
  socket.emit("spyGuess", { roomId, guess: document.getElementById("guess").value });
}
function surrender() {
  socket.emit("spySurrender", roomId);
}

socket.on("gameEnd", msg => alert(msg));
