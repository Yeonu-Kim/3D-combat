import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const MOVE_SPEED     = 5.0;
const EYE_HEIGHT     = 1.7;
const ARENA_HALF     = 19.3;
const TOUCH_SENS     = 0.003;
const VERT_LIMIT     = Math.PI / 3;
const ARM_REST_X     = -0.20;         // 팔이 앞쪽 아래를 향하는 자연스러운 휴식 각도
const ARM_SWING_PEAK = Math.PI * 0.58; // 스윙 최대 각도 (~104°, 위로 올라감)
const ARM_SWING_DUR  = 5;             // 1/5 = 0.2s 스윙

export class PlayerController {
  constructor(scene, ui, onUnlock) {
    this.maxHp = 100;
    this.hp    = this.maxHp;
    this._alive = true;

    this._keys      = { w: false, a: false, s: false, d: false };
    this._spaceDown = false;
    this._scene     = scene;

    // Arm swing state
    this._armPivot      = null;
    this._isSwinging    = false;
    this._swingProgress = 0;

    // Knockback state
    this._kbVel   = new THREE.Vector3();
    this._kbTimer = 0;

    // Camera & controls
    this.camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    this.camera.position.set(0, EYE_HEIGHT, 0);

    const isMobile = 'ontouchstart' in window;
    if (!isMobile) {
      this.controls = new PointerLockControls(this.camera, document.body);
      scene.add(this.controls.getObject());
      this.controls.addEventListener('unlock', onUnlock);
    } else {
      scene.add(this.camera);
      this._initTouchControls();
    }

    this._buildPlayerArm();
    this._initKeyboard();
  }

  // ── First-person arm ─────────────────────────────────────────────────────────

  _buildPlayerArm() {
    // 피벗 = 팔꿈치/어깨 위치 (카메라 로컬 좌표)
    // +X: 오른쪽, -Y: 아래, -Z: 앞(화면 안쪽)
    const pivot = new THREE.Group();
    pivot.position.set(0.32, -0.26, -0.22);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.x = ARM_REST_X; // 살짝 아래-앞 방향
    pivot.rotation.y = -0.12;       // 안쪽으로 살짝 기울어진 자연스러운 각도

    const skin   = new THREE.MeshStandardMaterial({ color: 0xf0c090, roughness: 0.7 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x2a3a55, roughness: 0.8 });

    // 전완 — 피벗에서 앞(-Z)으로 뻗음
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.10, 0.26), sleeve);
    forearm.position.set(0, 0, -0.13);
    pivot.add(forearm);

    // 주먹 — 전완 끝
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.13), skin);
    fist.position.set(0, 0, -0.29);
    pivot.add(fist);

    this.camera.add(pivot);
    this._armPivot = pivot;
  }

  _triggerArmSwing() {
    if (this._isSwinging) return;
    this._isSwinging    = true;
    this._swingProgress = 0;
  }

  _updateArmSwing(delta) {
    if (!this._isSwinging) return;
    this._swingProgress = Math.min(1, this._swingProgress + delta * ARM_SWING_DUR);

    // sin 곡선: 0→1→0 으로 매핑
    // rotation.x 가 +방향 = 앞을 향하던 팔(-Z)이 위(+Y)로 올라감
    const sweep = Math.sin(this._swingProgress * Math.PI) * ARM_SWING_PEAK;
    this._armPivot.rotation.x = ARM_REST_X + sweep;

    if (this._swingProgress >= 1) {
      this._isSwinging          = false;
      this._swingProgress       = 0;
      this._armPivot.rotation.x = ARM_REST_X;
    }
  }

  applyKnockback(fromPos, force = 7) {
    const dir = new THREE.Vector3().subVectors(this.camera.position, fromPos);
    dir.y = 0;
    const len = dir.length();
    if (len < 0.01) return;
    dir.divideScalar(len);
    this._kbVel.set(dir.x * force, 2.8, dir.z * force); // 수평 + 위쪽 킥
    this._kbTimer = 0.6;
  }

  _applyKnockback(delta) {
    if (this._kbTimer <= 0) return;
    this._kbTimer -= delta;

    this.camera.position.addScaledVector(this._kbVel, delta);

    // 중력
    this._kbVel.y -= 9.8 * delta;

    // XZ 공기저항 (0.3 = 초당 30% 유지 → 0.15보다 부드럽게 감속)
    const xzDamp = Math.pow(0.3, delta);
    this._kbVel.x *= xzDamp;
    this._kbVel.z *= xzDamp;

    // 착지 감지
    if (this.camera.position.y < EYE_HEIGHT) {
      this.camera.position.y = EYE_HEIGHT;
      this._kbVel.y = 0;
    }

    this.camera.position.x = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, this.camera.position.x));
    this.camera.position.z = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, this.camera.position.z));
  }

  // ── Input ────────────────────────────────────────────────────────────────────

  _initKeyboard() {
    const map = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd' };
    window.addEventListener('keydown', e => {
      if (map[e.code]) this._keys[map[e.code]] = true;
      if (e.code === 'Space') this._spaceDown = true;
    });
    window.addEventListener('keyup', e => {
      if (map[e.code]) this._keys[map[e.code]] = false;
      if (e.code === 'Space') this._spaceDown = false;
    });
  }

  _initTouchControls() {
    let tx = 0, ty = 0;
    window.addEventListener('touchstart', e => {
      tx = e.touches[0].clientX;
      ty = e.touches[0].clientY;
    }, { passive: true });
    window.addEventListener('touchmove', e => {
      const dx = e.touches[0].clientX - tx;
      const dy = e.touches[0].clientY - ty;
      tx = e.touches[0].clientX;
      ty = e.touches[0].clientY;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y -= dx * TOUCH_SENS;
      this.camera.rotation.x = Math.max(
        -VERT_LIMIT,
        Math.min(VERT_LIMIT, this.camera.rotation.x - dy * TOUCH_SENS)
      );
    }, { passive: false });
  }

  // ── Public ───────────────────────────────────────────────────────────────────

  get position()   { return this.camera.position; }
  get isAlive()    { return this._alive; }
  get isAirborne() { return this._kbTimer > 0 && this.camera.position.y > EYE_HEIGHT + 0.05; }

  lock() { if (this.controls) this.controls.lock(); }

  update(delta, enemy, combatSystem) {
    if (!this._alive) return;

    this._handleMovement(delta, enemy);
    this._applyKnockback(delta);
    this._updateArmSwing(delta);

    if (this._spaceDown && combatSystem && enemy) {
      this._triggerArmSwing();
      combatSystem.playerAttack(this.camera, enemy);
    }
  }

  _handleMovement(delta, enemy) {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();

    const right = new THREE.Vector3();
    right.crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    const move = new THREE.Vector3();
    if (this._keys.w) move.add(forward);
    if (this._keys.s) move.sub(forward);
    if (this._keys.a) move.sub(right);
    if (this._keys.d) move.add(right);

    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(MOVE_SPEED * delta);
      this.camera.position.add(move);
    }

    // Arena wall clamp
    this.camera.position.x = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, this.camera.position.x));
    this.camera.position.z = Math.max(-ARENA_HALF, Math.min(ARENA_HALF, this.camera.position.z));
    // Y는 노크백 중이 아닐 때만 고정 (노크백 포물선 허용)
    if (this._kbTimer <= 0) this.camera.position.y = EYE_HEIGHT;

    // Enemy body collision
    if (enemy && enemy.state !== 'DEAD') {
      const ep = enemy.group.position;
      const dx = this.camera.position.x - ep.x;
      const dz = this.camera.position.z - ep.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const MIN_DIST = 0.9;
      if (dist < MIN_DIST && dist > 0.001) {
        const push = (MIN_DIST - dist) / dist;
        this.camera.position.x += dx * push;
        this.camera.position.z += dz * push;
      }
    }
  }

  takeDamage(amount) {
    if (!this._alive) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= 0) this._alive = false;
  }

  reset() {
    this.hp     = this.maxHp;
    this._alive = true;
    this.camera.position.set(0, EYE_HEIGHT, 0);
    this.camera.rotation.set(0, 0, 0);
    if (this.controls) {
      const obj = this.controls.getObject();
      obj.position.set(0, EYE_HEIGHT, 0);
      obj.rotation.set(0, 0, 0);
    }
    this._keys          = { w: false, a: false, s: false, d: false };
    this._spaceDown     = false;
    this._isSwinging    = false;
    this._swingProgress = 0;
    this._kbVel.set(0, 0, 0);
    this._kbTimer       = 0;
    if (this._armPivot) this._armPivot.rotation.x = ARM_REST_X;
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }
}
