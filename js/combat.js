import * as THREE from 'three';

const PLAYER_DAMAGE = 5;
const PLAYER_COOLDOWN_MS = 500;
const PLAYER_RANGE = 1.8;

const ENEMY_DAMAGE = 5;
const ENEMY_INTERVAL_MS = 1500;
const ENEMY_RANGE = 1.8;

export class CombatSystem {
  constructor(ui) {
    this.ui = ui;
    this._raycaster = new THREE.Raycaster();
    this._center = new THREE.Vector2(0, 0);
    this._lastPlayerAttack = -Infinity;
    this._lastEnemyAttack = -Infinity;
    this._onPlayerDeath = null;
    this._onEnemyDeath = null;
  }

  onPlayerDeath(cb) { this._onPlayerDeath = cb; }
  onEnemyDeath(cb)  { this._onEnemyDeath = cb; }

  playerAttack(camera, enemy) {
    const now = performance.now();
    if (now - this._lastPlayerAttack < PLAYER_COOLDOWN_MS) return false;
    if (enemy.state === 'DEAD') return false;

    this._lastPlayerAttack = now;
    this._raycaster.setFromCamera(this._center, camera);
    const hits = this._raycaster.intersectObject(enemy.group, true);

    if (hits.length && hits[0].distance < PLAYER_RANGE) {
      if (enemy.state === 'SITTING') enemy.startFight();
      enemy.takeDamage(PLAYER_DAMAGE);
      enemy.applyKnockback(camera.position, 5);
      this.ui.setEnemyHealth(enemy.hp, enemy.maxHp);
      if (enemy.hp <= 0 && this._onEnemyDeath) this._onEnemyDeath();
      return true;
    }
    return false;
  }

  enemyAttack(enemy, player) {
    const now = performance.now();
    if (now - this._lastEnemyAttack < ENEMY_INTERVAL_MS) return false;

    const dist = enemy.group.position.distanceTo(player.position);
    if (dist > ENEMY_RANGE) return false;

    this._lastEnemyAttack = now;
    player.takeDamage(ENEMY_DAMAGE);
    player.applyKnockback(enemy.group.position, 7);
    this.ui.setPlayerHealth(player.hp, player.maxHp);
    this.ui.flashHit();
    if (player.hp <= 0 && this._onPlayerDeath) this._onPlayerDeath();
    return true;
  }

  reset() {
    this._lastPlayerAttack = -Infinity;
    this._lastEnemyAttack = -Infinity;
  }
}
