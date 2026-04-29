import * as THREE from 'three';

const CHASE_DIST  = 15;
const ATTACK_DIST = 1.8;
const LEAVE_DIST  = 2.2;
const MOVE_SPEED  = 3.5;
const STAND_DURATION = 0.45; // seconds to stand up

export class Enemy {
  constructor(scene) {
    this.maxHp = 100;
    this.hp    = this.maxHp;
    this.state = 'SITTING'; // SITTING | STANDING_UP | CHASE | ATTACK | DEAD

    this._scene        = scene;
    this._flashTimer   = null;
    this._deathProgress = 0;
    this._dead         = false;
    this._standProgress = 0;

    // References for pose animation
    this._legL      = null;
    this._legR      = null;
    this._armRPivot = null; // shoulder pivot for swing animation
    this._isSwinging  = false;
    this._swingProgress = 0;

    // Knockback physics
    this._kbVel      = new THREE.Vector3();
    this._kbTimer    = 0;
    this._kbMaxTimer = 0.45;
    this._kbFacePos  = new THREE.Vector3(); // player pos at moment of hit

    this.group = this._buildMesh();
    this.group.rotation.order = 'YXZ'; // yaw 먼저, pitch 나중 — knockback tilt와 충돌 방지
    // Start facing toward player origin
    this.group.position.set(6, 0.9, 6);
    this.group.lookAt(new THREE.Vector3(0, 0.9, 0));
    this._applySittingPose();
    scene.add(this.group);

    this._chair = this._buildChair();
    this._chair.position.set(6, 0, 6);
    // Match chair rotation to enemy
    this._chair.rotation.y = this.group.rotation.y;
    scene.add(this._chair);
  }

  // ── Mesh construction ────────────────────────────────────────────────────────

  _buildMesh() {
    const group = new THREE.Group();

    // Torso — navy suit
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 1.2, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1d3461, roughness: 0.7 })
    );
    torso.castShadow = true;
    group.add(torso);

    // White shirt collar strip
    const collar = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.35, 0.52),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })
    );
    collar.position.set(0, 0.3, 0);
    group.add(collar);

    // Tie
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.45, 0.53),
      new THREE.MeshStandardMaterial({ color: 0x8b0000, roughness: 0.6 })
    );
    tie.position.set(0, 0.1, 0);
    group.add(tie);

    // Head — skin tone
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.5, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xf0c090, roughness: 0.6 })
    );
    head.position.set(0, 0.9, 0);
    head.castShadow = true;
    group.add(head);

    // Hair
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.18, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x1a0a00, roughness: 0.9 })
    );
    hair.position.set(0, 1.19, 0);
    group.add(hair);

    // Glasses — dark bar across the face
    const glasses = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.1, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4, metalness: 0.4 })
    );
    glasses.position.set(0, 0.9, 0.27);
    group.add(glasses);

    const armGeo = new THREE.BoxGeometry(0.25, 0.8, 0.25);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x1d3461, roughness: 0.8 });

    // Left arm (static)
    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.55, 0.45, 0);
    const armL = new THREE.Mesh(armGeo, armMat.clone());
    armL.position.set(0, -0.4, 0);
    armL.castShadow = true;
    armLPivot.add(armL);
    group.add(armLPivot);

    // Right arm — pivot at shoulder for swing animation
    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.55, 0.45, 0);
    const armR = new THREE.Mesh(armGeo, armMat.clone());
    armR.position.set(0, -0.4, 0);
    armR.castShadow = true;
    armRPivot.add(armR);
    group.add(armRPivot);
    this._armRPivot = armRPivot;

    const legGeo = new THREE.BoxGeometry(0.3, 0.7, 0.3);
    const legMat = new THREE.MeshStandardMaterial({ color: 0x111133, roughness: 0.9 });

    this._legL = new THREE.Mesh(legGeo, legMat.clone());
    this._legL.position.set(-0.25, -0.95, 0);
    this._legL.castShadow = true;
    group.add(this._legL);

    this._legR = new THREE.Mesh(legGeo, legMat.clone());
    this._legR.position.set(0.25, -0.95, 0);
    this._legR.castShadow = true;
    group.add(this._legR);

    return group;
  }

  _buildChair() {
    const g  = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x3d2b1a, roughness: 0.85 });

    // Seat
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.75), mat);
    seat.position.set(0, 0.28, 0.12);
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);

    // Backrest
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.65, 0.07), mat);
    back.position.set(0, 0.63, -0.27);
    back.castShadow = true;
    g.add(back);

    // Four legs
    const lGeo = new THREE.BoxGeometry(0.07, 0.28, 0.07);
    for (const [x, z] of [[-0.38, -0.3], [0.38, -0.3], [-0.38, 0.4], [0.38, 0.4]]) {
      const leg = new THREE.Mesh(lGeo, mat);
      leg.position.set(x, 0.14, z);
      leg.castShadow = true;
      g.add(leg);
    }

    return g;
  }

  // ── Pose helpers ─────────────────────────────────────────────────────────────

  _applySittingPose() {
    // Legs bent forward (horizontal, pointing toward player)
    this._legL.rotation.x = -Math.PI / 2;
    this._legL.position.set(-0.25, -0.62, 0.38);
    this._legR.rotation.x = -Math.PI / 2;
    this._legR.position.set(0.25, -0.62, 0.38);
  }

  _applyStandingPose() {
    this._legL.rotation.x = 0;
    this._legL.position.set(-0.25, -0.95, 0);
    this._legR.rotation.x = 0;
    this._legR.position.set(0.25, -0.95, 0);
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  startFight() {
    if (this.state !== 'SITTING') return;
    this.state = 'STANDING_UP';
    this._standProgress = 0;
  }

  applyKnockback(fromPos, force = 5) {
    if (this.state === 'DEAD' || this.state === 'SITTING' || this.state === 'STANDING_UP') return;
    const dir = new THREE.Vector3().subVectors(this.group.position, fromPos);
    dir.y = 0;
    const len = dir.length();
    if (len < 0.01) dir.set(0, 0, 1);
    else dir.divideScalar(len);
    this._kbVel.set(dir.x * force, 2.6, dir.z * force);
    this._kbTimer = this._kbMaxTimer;
    this._kbFacePos.copy(fromPos); // remember where player is to keep facing them
  }

  // ── Update ───────────────────────────────────────────────────────────────────

  update(delta, playerPos, combatSystem, player) {
    if (this.state === 'DEAD') {
      this._updateDeath(delta);
      return;
    }

    // Knockback overrides AI for its duration
    if (this._kbTimer > 0) {
      this._updateKnockback(delta);
      return;
    }

    if (this.state === 'SITTING') return;

    if (this.state === 'STANDING_UP') {
      this._updateStandUp(delta);
      return;
    }

    this._updateArmSwing(delta);

    const dist = this.group.position.distanceTo(playerPos);

    switch (this.state) {
      case 'CHASE':
        if (dist < ATTACK_DIST) {
          this.state = 'ATTACK';
        } else if (!player.isAirborne) {
          // 플레이어가 공중에 있으면 이동 멈추고 지켜봄
          this._moveToward(playerPos, delta);
        }
        this._facePlayer(playerPos);
        break;

      case 'ATTACK':
        if (dist > LEAVE_DIST) {
          this.state = 'CHASE';
        } else if (!player.isAirborne) {
          // 플레이어가 착지해야 공격
          const didAttack = combatSystem.enemyAttack(this, player);
          if (didAttack) this._triggerArmSwing();
        }
        this._facePlayer(playerPos);
        break;
    }
  }

  _updateKnockback(delta) {
    this._kbTimer -= delta;

    // Position integration
    this.group.position.addScaledVector(this._kbVel, delta);

    // Gravity
    this._kbVel.y -= 9.8 * delta;

    // XZ air resistance (~15% per second)
    const xzDamp = Math.pow(0.15, delta);
    this._kbVel.x *= xzDamp;
    this._kbVel.z *= xzDamp;

    // Ground collision
    if (this.group.position.y < 0.9) {
      this.group.position.y = 0.9;
      this._kbVel.y = 0;
    }

    // Arena boundary clamp
    this.group.position.x = Math.max(-19.3, Math.min(19.3, this.group.position.x));
    this.group.position.z = Math.max(-19.3, Math.min(19.3, this.group.position.z));

    // ── Rotation ─────────────────────────────────────────────────────────────
    // 'YXZ' 오일러 순서에서 rotation.set(tiltX, yaw, 0) 를 쓰면
    // XZ 방향이 tilt 에 무관하게 정확히 플레이어를 향함.
    // yaw 공식: local -Z 축이 (dx,0,dz) 방향을 가리키려면
    //   -sin(yaw) = dx/len, -cos(yaw) = dz/len  →  yaw = atan2(-dx, -dz)
    const dx = this._kbFacePos.x - this.group.position.x;
    const dz = this._kbFacePos.z - this.group.position.z;
    const yaw  = Math.atan2(-dx, -dz);
    const tilt = Math.max(0, this._kbTimer / this._kbMaxTimer) * 0.6; // 뒤로 젖혀짐
    this.group.rotation.set(tilt, yaw, 0); // 'YXZ' 순서: Ry→Rx 적용
  }

  _updateStandUp(delta) {
    this._standProgress += delta / STAND_DURATION;
    const t = Math.min(this._standProgress, 1);

    // Lerp legs from sitting → standing
    const legY   = -0.62 + (-0.95 - (-0.62)) * t;
    const legZ   = 0.38  * (1 - t);
    const legRot = (-Math.PI / 2) * (1 - t);

    this._legL.position.set(-0.25, legY, legZ);
    this._legR.position.set(0.25,  legY, legZ);
    this._legL.rotation.x = legRot;
    this._legR.rotation.x = legRot;

    if (t >= 1) this.state = 'CHASE';
  }

  _updateArmSwing(delta) {
    if (!this._isSwinging) return;
    this._swingProgress = Math.min(1, this._swingProgress + delta * 5); // ~0.2s
    // Swing forward (rotation.x negative = arm pitches forward)
    this._armRPivot.rotation.x =
      -Math.sin(this._swingProgress * Math.PI) * (Math.PI / 2);
    if (this._swingProgress >= 1) {
      this._isSwinging = false;
      this._swingProgress = 0;
      this._armRPivot.rotation.x = 0;
    }
  }

  _triggerArmSwing() {
    if (this._isSwinging) return;
    this._isSwinging  = true;
    this._swingProgress = 0;
  }

  _moveToward(target, delta) {
    const dir = new THREE.Vector3().subVectors(target, this.group.position);
    dir.y = 0;
    const dist = dir.length();
    if (dist < 0.01) return;
    dir.normalize().multiplyScalar(Math.min(MOVE_SPEED * delta, dist));
    this.group.position.add(dir);
    this.group.position.y = 0.9;
  }

  _facePlayer(playerPos) {
    const target = new THREE.Vector3(playerPos.x, this.group.position.y, playerPos.z);
    if (target.distanceTo(this.group.position) > 0.1) {
      this.group.lookAt(target);
    }
  }

  _updateDeath(delta) {
    if (this._dead) return;
    this._deathProgress += delta;
    const t = Math.min(this._deathProgress / 0.6, 1);
    this.group.rotation.z = t * (Math.PI / 2);
    this.group.position.y = 0.9 - t * 0.6;
    if (t >= 1) this._dead = true;
  }

  takeDamage(amount) {
    if (this.state === 'DEAD') return;
    this.hp = Math.max(0, this.hp - amount);
    this.flashWhite();
    if (this.hp <= 0) this.die();
  }

  die() {
    this.state = 'DEAD';
    this._deathProgress = 0;
  }

  flashWhite() {
    if (this._flashTimer) return;
    this.group.traverse(obj => {
      if (obj.isMesh) obj.material.emissive.set(0xffffff);
    });
    this._flashTimer = setTimeout(() => {
      this.group.traverse(obj => {
        if (obj.isMesh) obj.material.emissive.set(0x000000);
      });
      this._flashTimer = null;
    }, 180);
  }

  remove() {
    if (this._flashTimer) {
      clearTimeout(this._flashTimer);
      this._flashTimer = null;
    }
    this._scene.remove(this.group);
    this._scene.remove(this._chair);
  }

  reset() {
    this.remove();
  }
}
