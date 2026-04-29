export class UIManager {
  constructor() {
    this.overlay = document.getElementById('overlay');
    this.playBtn = document.getElementById('play-btn');
    this.gameOverScreen = document.getElementById('game-over-screen');
    this.resultText = document.getElementById('result-text');
    this.restartBtn = document.getElementById('restart-btn');
    this.playerBar = document.getElementById('player-health-bar');
    this.playerNum = document.getElementById('player-health-num');
    this.enemyBar = document.getElementById('enemy-health-bar');
    this.enemyNum = document.getElementById('enemy-health-num');
    this.enemyWrap = document.getElementById('enemy-health-wrap');
    this.hitFlash = document.getElementById('hit-flash');
    this._flashTimer = null;
  }

  showOverlay() {
    this.overlay.style.display = 'flex';
  }

  hideOverlay() {
    this.overlay.style.display = 'none';
  }

  showGameOver(won) {
    this.resultText.textContent = won ? '승리!' : '사망...';
    this.resultText.style.color = won ? '#2dc653' : '#e63946';
    this.gameOverScreen.style.display = 'flex';
  }

  hideGameOver() {
    this.gameOverScreen.style.display = 'none';
  }

  setPlayerHealth(hp, maxHp) {
    const pct = Math.max(0, (hp / maxHp) * 100);
    this.playerBar.style.width = pct + '%';
    this.playerNum.textContent = Math.max(0, Math.round(hp));
  }

  setEnemyHealth(hp, maxHp) {
    const pct = Math.max(0, (hp / maxHp) * 100);
    this.enemyBar.style.width = pct + '%';
    this.enemyNum.textContent = Math.max(0, Math.round(hp));
  }

  setEnemyHealthVisible(visible) {
    this.enemyWrap.style.display = visible ? 'flex' : 'none';
  }

  flashHit() {
    if (this._flashTimer) clearTimeout(this._flashTimer);
    this.hitFlash.style.opacity = '1';
    this._flashTimer = setTimeout(() => {
      this.hitFlash.style.opacity = '0';
      this._flashTimer = null;
    }, 150);
  }

  onPlayClick(cb) {
    this.playBtn.addEventListener('click', cb);
  }

  onRestart(cb) {
    this.restartBtn.addEventListener('click', cb);
  }
}
