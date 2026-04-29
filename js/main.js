import * as THREE from 'three';
import { UIManager }       from './ui.js';
import { PlayerController } from './player.js';
import { Enemy }            from './enemy.js';
import { CombatSystem }     from './combat.js';

// ── Renderer ──────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// ── Scene ─────────────────────────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.Fog(0x87ceeb, 15, 42);

// ── Lighting ──────────────────────────────────────────────────────────────────
const ambient = new THREE.AmbientLight(0xffffff, 0.45);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xfff5e0, 1.1);
sun.position.set(10, 20, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 0.1;
sun.shadow.camera.far  = 60;
sun.shadow.camera.left = sun.shadow.camera.bottom = -25;
sun.shadow.camera.right = sun.shadow.camera.top  =  25;
scene.add(sun);

// ── Arena ─────────────────────────────────────────────────────────────────────
function buildArena() {
  // Ground
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshStandardMaterial({ color: 0x4a7c59, roughness: 0.95 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Grid lines overlay (subtle)
  const grid = new THREE.GridHelper(40, 20, 0x2a5c39, 0x2a5c39);
  grid.position.y = 0.01;
  scene.add(grid);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x7a6048, roughness: 0.85 });
  const wallH = 5;

  const walls = [
    { geo: new THREE.BoxGeometry(40, wallH, 1), pos: new THREE.Vector3(0,  wallH/2, -20) },
    { geo: new THREE.BoxGeometry(40, wallH, 1), pos: new THREE.Vector3(0,  wallH/2,  20) },
    { geo: new THREE.BoxGeometry(1,  wallH, 40), pos: new THREE.Vector3(-20, wallH/2, 0) },
    { geo: new THREE.BoxGeometry(1,  wallH, 40), pos: new THREE.Vector3( 20, wallH/2, 0) },
  ];

  for (const { geo, pos } of walls) {
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.copy(pos);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // A few decorative pillars for cover
  const pillarGeo = new THREE.BoxGeometry(1, 3, 1);
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x6b5040, roughness: 0.9 });
  const pillarPositions = [
    [-7, 1.5, -7], [7, 1.5, -7], [-7, 1.5, 7], [7, 1.5, 7],
  ];
  for (const [x, y, z] of pillarPositions) {
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(x, y, z);
    p.castShadow = true;
    p.receiveShadow = true;
    scene.add(p);
  }
}

buildArena();

// ── Systems ───────────────────────────────────────────────────────────────────
const ui = new UIManager();

let gameState = 'WAITING'; // 'WAITING' | 'PLAYING' | 'GAMEOVER'
let enemy, combat, player;

function initSystems() {
  player = new PlayerController(scene, ui, () => {
    // pointer-lock lost
    if (gameState === 'PLAYING') {
      gameState = 'WAITING';
      ui.showOverlay();
    }
  });

  enemy  = new Enemy(scene);
  combat = new CombatSystem(ui);

  combat.onPlayerDeath(() => endGame(false));
  combat.onEnemyDeath(()  => endGame(true));

  ui.setPlayerHealth(player.hp, player.maxHp);
  ui.setEnemyHealth(enemy.hp, enemy.maxHp);
  ui.setEnemyHealthVisible(true);
}

function endGame(won) {
  gameState = 'GAMEOVER';
  ui.showGameOver(won);
  if (player.controls) player.controls.unlock();
}

function restartGame() {
  ui.hideGameOver();

  // Tear down old enemy
  enemy.reset();

  // Re-create systems
  player.reset();
  enemy  = new Enemy(scene);
  combat = new CombatSystem(ui);
  combat.onPlayerDeath(() => endGame(false));
  combat.onEnemyDeath(()  => endGame(true));

  ui.setPlayerHealth(player.hp, player.maxHp);
  ui.setEnemyHealth(enemy.hp, enemy.maxHp);
  ui.setEnemyHealthVisible(true);

  gameState = 'WAITING';
  ui.showOverlay();
}

initSystems();

// ── Input wiring ──────────────────────────────────────────────────────────────
ui.onPlayClick(() => {
  if (gameState !== 'WAITING') return;
  if (player.controls) {
    player.lock();
    // lock event will set gameState via the 'lock' listener below
    player.controls.addEventListener('lock', () => {
      gameState = 'PLAYING';
      ui.hideOverlay();
    }, { once: true });
  } else {
    // Mobile: start immediately
    gameState = 'PLAYING';
    ui.hideOverlay();
  }
});

ui.onRestart(() => restartGame());

// ── Speech bubble ─────────────────────────────────────────────────────────────
const speechBubble = document.getElementById('speech-bubble');
const _sbWorldPos  = new THREE.Vector3();

function updateSpeechBubble() {
  if (!speechBubble) return;
  if (!enemy || enemy.state !== 'SITTING') {
    speechBubble.style.display = 'none';
    return;
  }

  // Anchor point: above the enemy's head
  _sbWorldPos.copy(enemy.group.position);
  _sbWorldPos.y += 1.6;

  // Project 3D → NDC [-1, 1]
  _sbWorldPos.project(player.camera);

  // Behind the camera — hide
  if (_sbWorldPos.z > 1) {
    speechBubble.style.display = 'none';
    return;
  }

  const x = (_sbWorldPos.x *  0.5 + 0.5) * window.innerWidth;
  const y = (_sbWorldPos.y * -0.5 + 0.5) * window.innerHeight;

  speechBubble.style.display = 'block';
  speechBubble.style.left = x + 'px';
  speechBubble.style.top  = y + 'px';
}

// ── Game loop ─────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);

  if (gameState === 'PLAYING') {
    player.update(delta, enemy, combat);
    enemy.update(delta, player.position, combat, player);
  }

  updateSpeechBubble();
  renderer.render(scene, player.camera);
}

animate();

// ── Resize ────────────────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  player.onResize();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
