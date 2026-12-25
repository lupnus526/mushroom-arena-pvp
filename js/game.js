class ArenaGame {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onRoundFallen = callbacks.onRoundFallen;
    this.onCollisionSync = callbacks.onCollisionSync;

    this.running = false;
    this.lastTime = 0;
    this.explosions = [];
    this.input = { left: false, right: false };

    this.mySlot = 1;
    this.isOnlinePvP = false;
    this.scores = Array.of(0, 0);
    this.currentRound = 1;
    this.bannerText = '';
    this.bannerTimer = 0;
    this.collisionCooldown = 0;

    this.p1 = new MushroomPlayer({
      x: 140, y: 280, capColor: '#ed8936', facing: 1, spriteKey: 'p1'
    });
    this.p2 = new MushroomPlayer({
      x: 710, y: 280, capColor: '#805ad5', facing: -1, isBot: true, spriteKey: 'p2'
    });
  }

  startMatch({ mySlot = 1, isOnlinePvP = false }) {
    this.mySlot = mySlot;
    this.isOnlinePvP = isOnlinePvP;
    this.scores = Array.of(0, 0);
    this.currentRound = 1;
    this.startRound(1, Array.of(0, 0), 'ROUND 1 / 4');
  }

  startRound(roundNum, scores, bannerMsg) {
    this.currentRound = roundNum;
    this.scores = scores;
    this.bannerText = bannerMsg || `ROUND ${roundNum} / 4`;
    this.bannerTimer = 95;
    this.collisionCooldown = 0;

    if (this.mySlot === 1) {
      this.p1.startX = 140;
      this.p2.startX = 710;
      this.p1.reset(1);
      this.p2.reset(-1);
    } else {
      this.p1.startX = 710;
      this.p2.startX = 140;
      this.p1.reset(-1);
      this.p2.reset(1);
    }

    this.explosions = [];
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  stop() {
    this.running = false;
  }

  spawnExplosion(x, y) {
    if (typeof SFX !== 'undefined') SFX.playExplosion();
    this.explosions.push({ x, y, life: 20 });
  }

  applyRemoteCollision({ expX, expY, targetVx, targetVy }) {
    this.p1.vx = targetVx;
    this.p1.vy = targetVy;
    this.p1.dashFramesLeft = 0;
    this.p1.stunFrames = 14;
    this.collisionCooldown = 16;
    this.spawnExplosion(expX, expY);
  }

  checkPlayerCollision() {
    if (this.collisionCooldown > 0) {
      this.collisionCooldown--;
      return;
    }

    const overlapX = Math.abs((this.p1.x + this.p1.w / 2) - (this.p2.x + this.p2.w / 2)) < this.p1.w * 0.82;
    const overlapY = Math.abs((this.p1.y + this.p1.h / 2) - (this.p2.y + this.p2.h / 2)) < this.p1.h * 0.82;

    if (overlapX && overlapY) {
      if (this.isOnlinePvP && this.mySlot !== 1) return;

      const dir = this.p1.x < this.p2.x ? -1 : 1;
      const p1Bonus = this.p1.dashFramesLeft > 0 ? 1.38 : 1;
      const p2Bonus = this.p2.dashFramesLeft > 0 ? 1.38 : 1;

      const p1Vx = dir * CONFIG.KNOCKBACK_X * p2Bonus;
      const p1Vy = CONFIG.KNOCKBACK_Y;
      const p2Vx = -dir * CONFIG.KNOCKBACK_X * p1Bonus;
      const p2Vy = CONFIG.KNOCKBACK_Y;

      this.p1.vx = p1Vx;
      this.p1.vy = p1Vy;
      this.p1.dashFramesLeft = 0;
      this.p1.stunFrames = 14;

      this.p2.vx = p2Vx;
      this.p2.vy = p2Vy;
      this.p2.dashFramesLeft = 0;
      this.p2.stunFrames = 14;

      this.collisionCooldown = 16;
      const expX = (this.p1.x + this.p2.x + this.p1.w) / 2;
      const expY = (this.p1.y + this.p2.y + this.p1.h) / 2;
      this.spawnExplosion(expX, expY);

      if (this.isOnlinePvP && this.onCollisionSync) {
        this.onCollisionSync({
          expX,
          expY,
          targetVx: p2Vx,
          targetVy: p2Vy
        });
      }
    }
  }

  updateHUD() {
    const dashBtn = document.getElementById('btn-dash');
    const jumpBtn = document.getElementById('btn-jump');
    const cdDash = document.getElementById('cd-dash');
    const cdJump = document.getElementById('cd-jump');

    if (this.p1.dashSpecialReady) {
      dashBtn.classList.add('special-ready');
      cdDash.textContent = '2x PRONTO';
    } else {
      dashBtn.classList.remove('special-ready');
      cdDash.textContent = `${(this.p1.dashSpecialTimer / 1000).toFixed(1)}s`;
    }

    if (this.p1.jumpSpecialReady) {
      jumpBtn.classList.add('special-ready');
      cdJump.textContent = '2x PRONTO';
    } else {
      jumpBtn.classList.remove('special-ready');
      cdJump.textContent = `${(this.p1.jumpSpecialTimer / 1000).toFixed(1)}s`;
    }
  }

  drawScoreboard(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(8, 18, 32, 0.78)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(CONFIG.WIDTH / 2 - 150, 12, 300, 42, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `P1  ${this.scores[0]}   •   ROUND ${this.currentRound}/4   •   ${this.scores[1]}  P2`,
      CONFIG.WIDTH / 2,
      38
    );

    if (this.bannerTimer > 0) {
      this.bannerTimer--;
      ctx.fillStyle = 'rgba(8, 18, 32, 0.72)';
      ctx.beginPath();
      ctx.roundRect(CONFIG.WIDTH / 2 - 180, 110, 360, 56, 16);
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.font = '900 24px sans-serif';
      ctx.fillText(this.bannerText, CONFIG.WIDTH / 2, 146);
    }
    ctx.restore();
  }

  drawArena() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    const bg = LOADED_IMAGES.bg;
    if (bg && bg.complete && bg.width > 0) {
      ctx.drawImage(bg, 0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
    }

    const platImg = LOADED_IMAGES.platform;
    for (const plat of ARENA_PLATFORMS) {
      if (platImg && platImg.complete && platImg.width > 0) {
        const srcW = platImg.width > platImg.height * 3.5 ? platImg.width * 0.42 : platImg.width;
        ctx.drawImage(platImg, 0, 0, srcW, platImg.height, plat.x - 6, plat.y - 8, plat.w + 12, plat.h + 24);
      } else {
        ctx.fillStyle = '#48bb78';
        ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      }
    }

    this.p1.draw(ctx);
    this.p2.draw(ctx);

    const expImg = LOADED_IMAGES.explosion;
    const expFrames = STRIP_CONFIG.explosion.frames;

    this.explosions = this.explosions.filter(exp => exp.life > 0);
    for (const exp of this.explosions) {
      const progress = 1 - exp.life / 20;
      if (expImg && expImg.complete && expImg.width > 0) {
        const frameW = expImg.width / expFrames;
        const idx = Math.min(expFrames - 1, Math.floor(progress * expFrames));
        const size = 96 + progress * 48;
        ctx.drawImage(expImg, idx * frameW, 0, frameW, expImg.height, exp.x - size / 2, exp.y - size / 2, size, size);
      }
      exp.life--;
    }

    this.drawScoreboard(ctx);
  }

  loop(now) {
    if (!this.running) return;
    const dtMs = now - this.lastTime;
    this.lastTime = now;

    this.p1.update(dtMs, this.input, this.p2);
    this.p2.update(dtMs, { left: false, right: false }, this.p1);
    this.checkPlayerCollision();
    this.drawArena();
    this.updateHUD();

    if (this.p1.y > CONFIG.HEIGHT + 40) {
      this.stop();
      if (typeof SFX !== 'undefined') SFX.playFall();
      this.onRoundFallen(this.mySlot);
      return;
    }
    if (!this.isOnlinePvP && this.p2.y > CONFIG.HEIGHT + 40) {
      this.stop();
      if (typeof SFX !== 'undefined') SFX.playFall();
      this.onRoundFallen(2);
      return;
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}
