const canvas = document.getElementById('game-canvas');
const modalResult = document.getElementById('modal-result');
let activeMatchInfo = { vsBot: true, mySlot: 1 };
let offlineScores = Array.of(0, 0);
let offlineRound = 1;

const lobby = new LobbyManager((matchInfo) => {
  activeMatchInfo = matchInfo;
  startMatchFromInfo(matchInfo);
});

document.getElementById('btn-sound').addEventListener('click', () => {
  if (typeof SFX !== 'undefined') {
    SFX.enabled = lobby.soundOn;
    if (SFX.enabled) SFX.playClick();
  }
});

document.addEventListener('click', (e) => {
  if (e.target.closest('button') && e.target.id !== 'btn-sound' && typeof SFX !== 'undefined') {
    SFX.playClick();
  }
});

const game = new ArenaGame(canvas, {
  onCollisionSync: (payload) => {
    if (lobby.socket && !activeMatchInfo.vsBot) {
      lobby.socket.emit('collision_event', payload);
    }
  },
  onRoundFallen: (loserSlot) => {
    if (lobby.socket && !activeMatchInfo.vsBot) {
      lobby.socket.emit('round_fallen', { loserSlot });
    } else {
      const winnerSlot = loserSlot === 1 ? 2 : 1;
      offlineScores[winnerSlot - 1] += 1;

      if (offlineRound >= 4 || offlineScores[0] >= 3 || offlineScores[1] >= 3) {
        const p1Won = offlineScores[0] > offlineScores[1];
        const isDraw = offlineScores[0] === offlineScores[1];
        if (p1Won) lobby.registerWin();

        showFinalMatchModal(
          isDraw ? '🤝 Empate (2x2)!' : (p1Won ? '🏆 Vitória na Partida!' : '💀 Derrota na Partida!'),
          `Placar Final (4 Rounds): Você ${offlineScores[0]} x ${offlineScores[1]} Rival`
        );
      } else {
        offlineRound += 1;
        game.startRound(offlineRound, Array.from(offlineScores), `ROUND ${offlineRound} / 4`);
      }
    }
  }
});

function showFinalMatchModal(title, desc) {
  document.getElementById('result-title').textContent = title;
  document.getElementById('result-desc').textContent = desc;
  modalResult.classList.remove('hidden');
}

function startMatchFromInfo(info) {
  modalResult.classList.add('hidden');
  offlineScores = Array.of(0, 0);
  offlineRound = 1;

  // Todos começam com o mesmo cogumelo laranja ('p1'), e apenas você tem o anel identificador
  game.p1.spriteKey = 'p1';
  game.p1.isLocalPlayer = true;

  game.p2.spriteKey = 'p1';
  game.p2.isLocalPlayer = false;
  game.p2.isBot = info.vsBot;

  game.startMatch({
    mySlot: info.mySlot || 1,
    isOnlinePvP: !info.vsBot && !!lobby.socket
  });
}

if (lobby.socket) {
  setInterval(() => {
    if (game.running && !activeMatchInfo.vsBot) {
      lobby.socket.emit('player_sync', {
        x: game.p1.x,
        y: game.p1.y,
        vx: game.p1.vx,
        vy: game.p1.vy,
        facing: game.p1.facing,
        anim: game.p1.currentAnim
      });
    }
  }, 40);

  lobby.socket.on('opponent_sync', (state) => {
    if (!game.running || activeMatchInfo.vsBot) return;
    game.p2.x = state.x;
    game.p2.y = state.y;
    game.p2.vx = state.vx;
    game.p2.vy = state.vy;
    game.p2.facing = state.facing;
    game.p2.currentAnim = state.anim;
  });

  lobby.socket.on('collision_sync', (payload) => {
    if (!game.running || activeMatchInfo.vsBot) return;
    game.applyRemoteCollision(payload);
  });

  lobby.socket.on('next_round', ({ round, scores }) => {
    game.startRound(round, scores, `ROUND ${round} / 4`);
  });

  lobby.socket.on('match_finished', ({ scores, matchWinnerSlot }) => {
    game.stop();
    const mySlot = activeMatchInfo.mySlot || 1;
    const iWon = matchWinnerSlot === mySlot;
    const isDraw = matchWinnerSlot === 0;

    if (iWon) lobby.registerWin();

    showFinalMatchModal(
      isDraw ? '🤝 Empate (2x2)!' : (iWon ? '🏆 Você Venceu a Partida!' : '💀 Você Perdeu a Partida!'),
      `Placar Final (4 Rounds): Jogador 1 (${scores[0]}) x (${scores[1]}) Jogador 2`
    );
  });
}

document.getElementById('btn-rematch').onclick = () => startMatchFromInfo(activeMatchInfo);
document.getElementById('btn-back-room').onclick = () => {
  modalResult.classList.add('hidden');
  game.stop();
  lobby.showScreen('room');
};
document.getElementById('btn-exit-match').onclick = () => {
  modalResult.classList.add('hidden');
  game.stop();
  lobby.showScreen('room');
};

const bindHold = (btnId, prop) => {
  const el = document.getElementById(btnId);
  el.addEventListener('pointerdown', () => { game.input[prop] = true; });
  el.addEventListener('pointerup', () => { game.input[prop] = false; });
  el.addEventListener('pointerleave', () => { game.input[prop] = false; });
};

bindHold('btn-left', 'left');
bindHold('btn-right', 'right');

document.getElementById('btn-jump').addEventListener('pointerdown', () => game.p1.triggerJump());
document.getElementById('btn-dash').addEventListener('pointerdown', () => game.p1.triggerDash());

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.input.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.input.right = true;
  if ((e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') && !e.repeat) game.p1.triggerJump();
  if ((e.code === 'ShiftLeft' || e.code === 'KeyK') && !e.repeat) game.p1.triggerDash();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.input.right = false;
});
// TELA CHEIA AUTOMÁTICA AO TOCAR NO CELULAR (Esconde a barra do navegador mobile)
function requestMobileFullscreen() {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (!isMobile) return;

  const docEl = document.documentElement;
  if (!document.fullscreenElement && !document.webkitFullscreenElement) {
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      req.call(docEl).then(() => {
        if (screen.orientation && screen.orientation.lock) {
          screen.orientation.lock('landscape').catch(() => {});
        }
      }).catch(() => {});
    }
  }
}

document.addEventListener('pointerdown', requestMobileFullscreen, { passive: true });

