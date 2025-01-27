const view = document.getElementById("view3d");
const vctx = view.getContext("2d");
const mini = document.getElementById("minimap");
const mctx = mini.getContext("2d");

const fpsEl = document.getElementById("fps");
const posEl = document.getElementById("pos");

const MAP_W = 24;
const MAP_H = 24;

let map = [];
let player = {
  x: 2.5,
  y: 2.5,
  dir: 0,
  fov: Math.PI / 3
};

const keys = new Set();
let lastFrame = performance.now();

function generateMaze() {
  map = Array.from({ length: MAP_H }, (_, y) =>
    Array.from({ length: MAP_W }, (_, x) => {
      if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) {
        return 1;
      }
      return Math.random() < 0.24 ? 1 : 0;
    })
  );

  map[2][2] = 0;
  map[2][3] = 0;

  // Make sure there are enough corridors.
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 1; x < MAP_W - 1; x += 1) {
      if (Math.random() < 0.06) {
        map[y][x] = 0;
      }
    }
  }
}

function isWall(x, y) {
  const gx = Math.floor(x);
  const gy = Math.floor(y);
  if (gx < 0 || gy < 0 || gx >= MAP_W || gy >= MAP_H) {
    return true;
  }
  return map[gy][gx] === 1;
}

function castRay(angle) {
  const rayDirX = Math.cos(angle);
  const rayDirY = Math.sin(angle);

  let mapX = Math.floor(player.x);
  let mapY = Math.floor(player.y);

  const deltaDistX = Math.abs(1 / (rayDirX || 1e-9));
  const deltaDistY = Math.abs(1 / (rayDirY || 1e-9));

  let stepX;
  let stepY;
  let sideDistX;
  let sideDistY;

  if (rayDirX < 0) {
    stepX = -1;
    sideDistX = (player.x - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1 - player.x) * deltaDistX;
  }

  if (rayDirY < 0) {
    stepY = -1;
    sideDistY = (player.y - mapY) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1 - player.y) * deltaDistY;
  }

  let side = 0;
  while (true) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }

    if (mapY < 0 || mapX < 0 || mapY >= MAP_H || mapX >= MAP_W || map[mapY][mapX] === 1) {
      break;
    }
  }

  const perpWallDist =
    side === 0
      ? (mapX - player.x + (1 - stepX) / 2) / (rayDirX || 1e-9)
      : (mapY - player.y + (1 - stepY) / 2) / (rayDirY || 1e-9);

  return {
    distance: Math.max(0.001, perpWallDist),
    side,
    mapX,
    mapY
  };
}

function render3D() {
  const width = view.width;
  const height = view.height;

  const sky = vctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#242133");
  sky.addColorStop(0.5, "#3a2340");
  sky.addColorStop(1, "#15131d");
  vctx.fillStyle = sky;
  vctx.fillRect(0, 0, width, height);

  vctx.fillStyle = "#0f141d";
  vctx.fillRect(0, height / 2, width, height / 2);

  for (let x = 0; x < width; x += 1) {
    const cameraX = (2 * x) / width - 1;
    const rayAngle = player.dir + Math.atan(cameraX * Math.tan(player.fov / 2));
    const hit = castRay(rayAngle);

    const lineHeight = Math.min(height, Math.floor(height / hit.distance));
    const drawStart = Math.floor((height - lineHeight) / 2);

    const depthShade = Math.max(0.2, 1 - hit.distance / 14);
    const base = hit.side === 0 ? [255, 138, 88] : [213, 108, 70];
    const r = Math.floor(base[0] * depthShade);
    const g = Math.floor(base[1] * depthShade);
    const b = Math.floor(base[2] * depthShade);

    vctx.fillStyle = `rgb(${r},${g},${b})`;
    vctx.fillRect(x, drawStart, 1, lineHeight);
  }
}

function renderMiniMap() {
  const cw = mini.width / MAP_W;
  const ch = mini.height / MAP_H;

  mctx.fillStyle = "#0d1118";
  mctx.fillRect(0, 0, mini.width, mini.height);

  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      mctx.fillStyle = map[y][x] ? "#ff8c64" : "#1c2230";
      mctx.fillRect(x * cw, y * ch, cw - 1, ch - 1);
    }
  }

  mctx.fillStyle = "#7af0d7";
  mctx.beginPath();
  mctx.arc(player.x * cw, player.y * ch, 4, 0, Math.PI * 2);
  mctx.fill();

  const lookX = (player.x + Math.cos(player.dir) * 1.1) * cw;
  const lookY = (player.y + Math.sin(player.dir) * 1.1) * ch;
  mctx.strokeStyle = "#9af6ff";
  mctx.lineWidth = 2;
  mctx.beginPath();
  mctx.moveTo(player.x * cw, player.y * ch);
  mctx.lineTo(lookX, lookY);
  mctx.stroke();
}

function updatePlayer(dt) {
  const moveSpeed = dt * 3.2;
  const turnSpeed = dt * 2.2;

  if (keys.has("ArrowLeft")) {
    player.dir -= turnSpeed;
  }
  if (keys.has("ArrowRight")) {
    player.dir += turnSpeed;
  }

  let moveX = 0;
  let moveY = 0;
  if (keys.has("w") || keys.has("W")) {
    moveX += Math.cos(player.dir) * moveSpeed;
    moveY += Math.sin(player.dir) * moveSpeed;
  }
  if (keys.has("s") || keys.has("S")) {
    moveX -= Math.cos(player.dir) * moveSpeed;
    moveY -= Math.sin(player.dir) * moveSpeed;
  }
  if (keys.has("a") || keys.has("A")) {
    moveX += Math.cos(player.dir - Math.PI / 2) * moveSpeed;
    moveY += Math.sin(player.dir - Math.PI / 2) * moveSpeed;
  }
  if (keys.has("d") || keys.has("D")) {
    moveX += Math.cos(player.dir + Math.PI / 2) * moveSpeed;
    moveY += Math.sin(player.dir + Math.PI / 2) * moveSpeed;
  }

  const nx = player.x + moveX;
  const ny = player.y + moveY;

  if (!isWall(nx, player.y)) {
    player.x = nx;
  }
  if (!isWall(player.x, ny)) {
    player.y = ny;
  }
}

function loop(now) {
  const dt = Math.min(0.033, (now - lastFrame) / 1000);
  lastFrame = now;

  updatePlayer(dt);
  render3D();
  renderMiniMap();

  fpsEl.textContent = `FPS: ${Math.round(1 / dt)}`;
  posEl.textContent = `Pos: ${player.x.toFixed(2)}, ${player.y.toFixed(2)}`;

  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (event) => {
  keys.add(event.key);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key);
});

document.getElementById("newMaze").addEventListener("click", () => {
  generateMaze();
  player.x = 2.5;
  player.y = 2.5;
  player.dir = 0;
});

generateMaze();
requestAnimationFrame(loop);
