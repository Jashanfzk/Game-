// Screenshot Escape - Mouse Move Avoidance (restored version)

// Elements
const player = document.getElementById("player");
const zone = document.getElementById("screenshot-zone");
const message = document.getElementById("message");
const gameArea = document.getElementById("game-area");
const scoreElement = document.getElementById("score");
const timerElement = document.getElementById("timer");
const levelElement = document.getElementById("level");
const restartBtn = document.getElementById("restart-btn");
const pauseBtn = document.getElementById("pause-btn");
const pauseOverlay = document.getElementById("pause-overlay");

// Game state
let gameOver = false;
let gamePaused = false;
let score = 0;
let level = 1;
let gameTime = 0;
let gameTimer; // seconds timer
let zoneTimer; // zone shuffle timer

// Player state
const playerSize = 30;
let playerPosition = { left: 200, top: 200 };

// Zone state
let zoneSize = 100; // px
let zoneSpeed = 3000; // ms between moves
let lastZonePosition = { left: -1000, top: -1000 };

// Audio
let audioContext;
let playGameOver;

function initSound() {
  audioContext = new (window.AudioContext || window.webkitAudioContext)();
  playGameOver = () => {
    const o = audioContext.createOscillator();
    const g = audioContext.createGain();
    o.connect(g); g.connect(audioContext.destination);
    o.type = "sine";
    o.frequency.setValueAtTime(220, audioContext.currentTime);
    o.frequency.exponentialRampToValueAtTime(60, audioContext.currentTime + 0.5);
    g.gain.setValueAtTime(0.25, audioContext.currentTime);
    g.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
    o.start(); o.stop(audioContext.currentTime + 0.5);
  };
}

function resumeAudioIfNeeded() {
  if (audioContext && audioContext.state === "suspended") {
    audioContext.resume().catch(() => {});
  }
}

// Init/reset
function initGame() {
  gameOver = false;
  gamePaused = false;
  score = 0;
  level = 1;
  gameTime = 0;
  zoneSize = 100;
  zoneSpeed = 3000;
  lastZonePosition = { left: -1000, top: -1000 };

  // Reset visuals
  gameArea.classList.remove("game-over");
  message.textContent = "";
  zone.style.animation = "";
  player.style.background = "";
  player.style.boxShadow = "";
  if (pauseOverlay) pauseOverlay.style.display = "none";

  // Center player
  const centerLeft = Math.floor(gameArea.clientWidth / 2 - playerSize / 2);
  const centerTop = Math.floor(gameArea.clientHeight / 2 - playerSize / 2);
  playerPosition = { left: centerLeft, top: centerTop };
  player.style.left = `${playerPosition.left}px`;
  player.style.top = `${playerPosition.top}px`;

  // Update UI
  updateScore();
  updateTimer();
  updateLevel();

  // Start timers
  clearInterval(gameTimer); clearInterval(zoneTimer);
  startGameTimer();
  startZoneTimer();

  // First placement of zone
  moveZone();
}

// Pointer/mouse movement
function onPointerMove(e) {
  if (gameOver || gamePaused) return;
  resumeAudioIfNeeded();
  const rect = gameArea.getBoundingClientRect();
  const mouseX = (e.clientX ?? 0) - rect.left;
  const mouseY = (e.clientY ?? 0) - rect.top;

  // Clamp inside game area
  playerPosition.left = Math.max(0, Math.min(gameArea.clientWidth - playerSize, mouseX - playerSize / 2));
  playerPosition.top = Math.max(0, Math.min(gameArea.clientHeight - playerSize, mouseY - playerSize / 2));

  player.style.left = `${playerPosition.left}px`;
  player.style.top = `${playerPosition.top}px`;

  // Immediate collision check when stepping into the zone
  checkScreenshot();
}

// Zone shuffling with improved logic
function moveZone() {
  if (gameOver || gamePaused) return;

  const maxLeft = gameArea.clientWidth - zoneSize;
  const maxTop = gameArea.clientHeight - zoneSize;

  let newLeft, newTop;
  let attempts = 0;
  const maxAttempts = 12;

  do {
    newLeft = Math.floor(Math.random() * maxLeft);
    newTop = Math.floor(Math.random() * maxTop);
    attempts++;

    // too close to previous position?
    const tooCloseToLast = Math.abs(newLeft - lastZonePosition.left) < 50 && Math.abs(newTop - lastZonePosition.top) < 50;

    // overlapping player?
    const playerLeft = playerPosition.left;
    const playerTop = playerPosition.top;
    const playerRight = playerLeft + playerSize;
    const playerBottom = playerTop + playerSize;
    const zoneRight = newLeft + zoneSize;
    const zoneBottom = newTop + zoneSize;

    const overlapsPlayer = !(playerRight < newLeft || playerLeft > zoneRight || playerBottom < newTop || playerTop > zoneBottom);

    if (!tooCloseToLast && !overlapsPlayer) break;
  } while (attempts < maxAttempts);

  // Fallback: if still invalid after attempts, place far from player
  if (attempts >= maxAttempts) {
    const playerCenterX = playerPosition.left + playerSize / 2;
    const playerCenterY = playerPosition.top + playerSize / 2;
    const candidates = [
      { left: 0, top: 0 },
      { left: maxLeft, top: 0 },
      { left: 0, top: maxTop },
      { left: maxLeft, top: maxTop },
    ];
    let best = candidates[0];
    let bestDist2 = -1;
    for (const c of candidates) {
      const cx = c.left + zoneSize / 2;
      const cy = c.top + zoneSize / 2;
      const d2 = (cx - playerCenterX) * (cx - playerCenterX) + (cy - playerCenterY) * (cy - playerCenterY);
      if (d2 > bestDist2) { bestDist2 = d2; best = c; }
    }
    newLeft = best.left;
    newTop = best.top;
  }

  lastZonePosition = { left: newLeft, top: newTop };

  zone.style.left = `${newLeft}px`;
  zone.style.top = `${newTop}px`;
  zone.style.width = `${zoneSize}px`;
  zone.style.height = `${zoneSize}px`;
}

// Snapshot check; returns true if caught
function checkScreenshot() {
  if (gameOver || gamePaused) return true;
  const p = player.getBoundingClientRect();
  const z = zone.getBoundingClientRect();

  const overlap = !(p.right < z.left || p.left > z.right || p.bottom < z.top || p.top > z.bottom);

  if (overlap) {
    gameOver = true;
    if (playGameOver) playGameOver();
    message.textContent = `📸 GAME OVER! Final Score: ${score} | Time: ${gameTime}s | Level: ${level}`;
    gameArea.classList.add("game-over");
    stopTimers();

    // Visuals
    zone.style.animation = "pulse 0.3s step-end infinite alternate"; // reference to CSS keyframes name not critical
    player.style.background = "#ef4444";
    player.style.boxShadow = "0 0 18px rgba(239,68,68,0.6)";
    return true;
  }
  return false;
}

// Timers
function startGameTimer() {
  gameTimer = setInterval(() => {
    if (gameOver || gamePaused) return;
    gameTime++;
    updateTimer();
    if (gameTime % 30 === 0) levelUp();
  }, 1000);
}

function startZoneTimer() {
  zoneTimer = setInterval(() => {
    if (gameOver || gamePaused) return;
    moveZone();
    // After a short delay, take the "screenshot": if safe, award points
    setTimeout(() => {
      const caught = checkScreenshot();
      if (!caught && !gameOver && !gamePaused) {
        score += 10;
        updateScore();
      }
    }, 120);
  }, zoneSpeed);
}

function stopTimers() {
  clearInterval(gameTimer);
  clearInterval(zoneTimer);
}

// Difficulty progression
function levelUp() {
  level++;
  updateLevel();
  zoneSpeed = Math.max(1000, zoneSpeed - 400);
  zoneSize = Math.max(50, zoneSize - 8);
  clearInterval(zoneTimer);
  startZoneTimer();
  // Optional transient message
  const saved = message.textContent;
  message.textContent = `🌟 Level ${level}!`;
  setTimeout(() => { if (!gameOver && message.textContent === `🌟 Level ${level}!`) message.textContent = ""; }, 1200);
}

// UI updates
function updateScore() { scoreElement.textContent = `Score: ${score}`; }
function updateTimer() { timerElement.textContent = `Time: ${gameTime}s`; }
function updateLevel() { levelElement.textContent = `Level: ${level}`; }

// Pause
function togglePause() {
  if (gameOver) return;
  gamePaused = !gamePaused;
  if (gamePaused) {
    pauseBtn.textContent = "▶️ Resume";
    if (pauseOverlay) pauseOverlay.style.display = "flex";
  } else {
    pauseBtn.textContent = "⏸️ Pause";
    if (pauseOverlay) pauseOverlay.style.display = "none";
  }
}

// Events
document.addEventListener("keydown", (e) => {
  resumeAudioIfNeeded();
  if (e.key === "r" || e.key === "R") restartGame();
  if (e.key === "p" || e.key === "P") togglePause();
});

// Pointer events (works for mouse and touch/pen)
gameArea.addEventListener("pointermove", onPointerMove);
gameArea.addEventListener("pointerdown", (e) => { if (!gameOver && !gamePaused) onPointerMove(e); });

// Keep entities valid on window resize
window.addEventListener("resize", () => {
  // Clamp player
  playerPosition.left = Math.max(0, Math.min(gameArea.clientWidth - playerSize, playerPosition.left));
  playerPosition.top = Math.max(0, Math.min(gameArea.clientHeight - playerSize, playerPosition.top));
  player.style.left = `${playerPosition.left}px`;
  player.style.top = `${playerPosition.top}px`;

  // Clamp zone within bounds
  const maxLeft = Math.max(0, gameArea.clientWidth - zoneSize);
  const maxTop = Math.max(0, gameArea.clientHeight - zoneSize);
  const currentLeft = parseInt(zone.style.left || "0", 10) || 0;
  const currentTop = parseInt(zone.style.top || "0", 10) || 0;
  const clampedLeft = Math.max(0, Math.min(maxLeft, currentLeft));
  const clampedTop = Math.max(0, Math.min(maxTop, currentTop));
  zone.style.left = `${clampedLeft}px`;
  zone.style.top = `${clampedTop}px`;
});

restartBtn.addEventListener("click", restartGame);
pauseBtn.addEventListener("click", togglePause);

function restartGame() {
  stopTimers();
  initGame();
}

// Start
window.addEventListener("load", () => {
  initSound();
  initGame();
});
