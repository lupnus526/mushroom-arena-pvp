class MushroomPlayer {
  constructor({ x, y, capColor, facing, isBot = false, spriteKey, isLocalPlayer = false }) {
    this.startX = x;
    this.startY = y;
    this.w = 46;
    this.h = 46;
    this.capColor = capColor;
    this.isBot = isBot;
    this.spriteKey = spriteKey;
    this.isLocalPlayer = isLocalPlayer;
    this.reset(facing);
  }

  reset(facing = 1) {
    this.x = this.startX;
    this.y = this.startY;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.onGround = false;

    this.jumpsUsed = 0;
    this.jumpSpecialTimer = 0;

    this.dashFramesLeft = 0;
    this.dashesUsed = 0;
    this.dashSpecialTimer = 0;
    this.stunFrames = 0;

    this.currentAnim = 'idle';
    this.animIndex = 0;
    this.animTimer = 0;
    this.pulseTimer = 0;
  }

  get jumpSpecialReady() { return this.jumpSpecialTimer <= 0; }
  get dashSpecialReady() { return this.dashSpecialTimer <= 0; }

  triggerJump() {
    if (this.stunFrames > 0) return;

    if (this.onGround) {
      this.vy = CONFIG.JUMP_FORCE;
      this.onGround = false;
      this.jumpsUsed = 1;
      if (!this.isBot && typeof SFX !== 'undefined') SFX.playJump(false);
      return;
    }

    if (this.jumpsUsed === 1 && this.jumpSpecialReady) {
      this.vy = CONFIG.JUMP_FORCE * 1.05;
      this.jumpsUsed = 2;
      this.jumpSpecialTimer = CONFIG.SPECIAL_COOLDOWN_MS;
      if (!this.isBot && typeof SFX !== 'undefined') SFX.playJump(true);
    }
  }

  triggerDash() {
    if (this.stunFrames > 0) return;

    if (this.dashesUsed === 0) {
      this.dashesUsed = 1;
      this.dashFramesLeft = CONFIG.DASH_FRAMES;
      this.vx = this.facing * CONFIG.DASH_SPEED;
      this.vy = 0;
      if (!this.isBot && typeof SFX !== 'undefined') SFX.playDash(false);
      return;
    }

    if (this.dashesUsed === 1 && this.dashSpecialReady) {
      this.dashesUsed = 2;
      this.dashFramesLeft = CONFIG.DASH_FRAMES + 3;
      this.vx = this.facing * (CONFIG.DASH_SPEED * 1.2);
      this.vy = 0;
      this.dashSpecialTimer = CONFIG.SPECIAL_COOLDOWN_MS;
      if (!this.isBot && typeof SFX !== 'undefined') SFX.playDash(true);
    }
  }

  updateAnimation(dtMs) {
    this.pulseTimer += dtMs * 0.006;

    let nextAnim = 'idle';
    if (this.stunFrames > 0) {
      nextAnim = 'hit';
    } else if (this.dashFramesLeft > 0) {
      nextAnim = 'dash';
    } else if (!this.onGround) {
      nextAnim = 'jump';
    } else if (Math.abs(this.vx) > 1.1) {
      nextAnim = 'walk';
    }

    if (nextAnim !== this.currentAnim) {
      this.currentAnim = nextAnim;
      this.animIndex = 0;
      this.animTimer = 0;
    }

    const animInfo = FOLDER_ANIMS[this.currentAnim];
    const framesList = (LOADED_FRAMES[this.spriteKey][this.currentAnim] || []).filter(Boolean);
    if (!animInfo || framesList.length <= 1) return;

    const frameDuration = 1000 / animInfo.fps;
    this.animTimer += dtMs;

    if (this.animTimer >= frameDuration) {
      this.animTimer -= frameDuration;
      if (this.animIndex + 1 < framesList.length) {
        this.animIndex++;
      } else if (animInfo.loop) {
        this.animIndex = 0;
      }
    }
  }

  update(dtMs, input, opponent) {
    if (this.jumpSpecialTimer > 0) this.jumpSpecialTimer = Math.max(0, this.jumpSpecialTimer - dtMs);
    if (this.dashSpecialTimer > 0) this.dashSpecialTimer = Math.max(0, this.dashSpecialTimer - dtMs);

    if (this.isBot) this.runBotAI(opponent);

    if (this.stunFrames > 0) {
      this.stunFrames--;
    } else if (this.dashFramesLeft > 0) {
      this.dashFramesLeft--;
      this.vx = this.facing * CONFIG.DASH_SPEED;
    } else if (!this.isBot) {
      if (input.left) {
        this.vx = -CONFIG.MOVE_SPEED;
        this.facing = -1;
      } else if (input.right) {
        this.vx = CONFIG.MOVE_SPEED;
        this.facing = 1;
      } else {
        this.vx *= 0.72;
        if (Math.abs(this.vx) < 0.2) this.vx = 0;
      }
    }

    if (this.dashFramesLeft <= 0) {
      this.vy += CONFIG.GRAVITY;
    }

    const prevBottom = this.y + this.h;
    this.x += this.vx;

    // Paredes invisíveis nas bordas esquerda e direita do mapa
    if (this.x < 12) {
      this.x = 12;
      this.vx = 0;
    }
    if (this.x + this.w > CONFIG.WIDTH - 12) {
      this.x = CONFIG.WIDTH - 12 - this.w;
      this.vx = 0;
    }

    this.y += this.vy;

    this.onGround = false;
    if (this.vy >= 0) {
      for (const plat of ARENA_PLATFORMS) {
        const withinX = this.x + this.w * 0.75 > plat.x && this.x + this.w * 0.25 < plat.x + plat.w;
        const crossedTop = prevBottom <= plat.y + 8 && this.y + this.h >= plat.y;
        if (withinX && crossedTop) {
          this.y = plat.y - this.h;
          this.vy = 0;
          this.onGround = true;
          this.jumpsUsed = 0;
          if (this.dashFramesLeft <= 0) this.dashesUsed = 0;
        }
      }
    }

    this.updateAnimation(dtMs);
  }

  runBotAI(opponent) {
    if (this.stunFrames > 0 || this.dashFramesLeft > 0) return;

    const dx = opponent.x - this.x;
    if (Math.abs(dx) > 15) {
      this.facing = dx >= 0 ? 1 : -1;
    }

    const footX = this.x + this.w / 2 + this.facing * 35;
    const hasGroundAhead = ARENA_PLATFORMS.some(p => footX >= p.x && footX <= p.x + p.w && p.y >= this.y);

    if (!hasGroundAhead && this.onGround) {
      this.vx = 0;
      if (Math.abs(dx) > 50) this.triggerJump();
    } else if (Math.abs(dx) > 70) {
      this.vx = this.facing * (CONFIG.MOVE_SPEED * 0.85);
    } else {
      this.vx *= 0.72;
      if (Math.abs(this.vx) < 0.2) this.vx = 0;
    }

    if (Math.abs(dx) < 150 && Math.abs(opponent.y - this.y) < 45 && Math.random() < 0.03) {
      this.triggerDash();
    }
    if (this.y > 410) this.triggerJump();
  }

  drawLocalIndicator(ctx) {
    if (!this.isLocalPlayer) return;

    const pulse = Math.sin(this.pulseTimer) * 2.5;
    const visualOffsetY = 8; // Acompanha a descida visual do cogumelo até a grama

    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -2 + visualOffsetY, 34 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const arrowY = -44 + visualOffsetY + Math.sin(this.pulseTimer * 1.4) * 3;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#081220';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, arrowY + 8);
    ctx.lineTo(-7, arrowY);
    ctx.lineTo(7, arrowY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(Math.round(this.x + this.w / 2), Math.round(this.y + this.h / 2));

    this.drawLocalIndicator(ctx);

    ctx.scale(this.facing, 1);

    const activeList = (LOADED_FRAMES[this.spriteKey][this.currentAnim] || []).filter(Boolean);
    const fallbackList = (LOADED_FRAMES[this.spriteKey].idle || []).filter(Boolean);
    const list = activeList.length > 0 ? activeList : fallbackList;
    const img = list[this.animIndex % list.length];

    if (img && img.complete && img.width > 0) {
      const drawSize = 68;
      // Desce 4px em relação ao centro (+4 em vez de -6) para os pés encostarem na grama
      ctx.drawImage(
        img,
        -drawSize / 2, -drawSize / 2 + 4, drawSize, drawSize
      );
    } else {
      ctx.fillStyle = '#fff5eb';
      ctx.strokeStyle = '#2d3748';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-14, 0, 28, 22, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = this.capColor;
      ctx.beginPath();
      ctx.ellipse(0, -2, 23, 17, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-8, -9, 4, 0, Math.PI * 2);
      ctx.arc(8, -8, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1a202c';
      ctx.beginPath();
      ctx.arc(5, 8, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
