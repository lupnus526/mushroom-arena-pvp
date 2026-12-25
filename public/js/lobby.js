class LobbyManager {
  constructor(onEnterArena) {
    this.onEnterArena = onEnterArena;
    this.profile = JSON.parse(localStorage.getItem('mushroom_profile') || 'null') || {
      name: 'Cogumelo',
      skin: 'p1',
      wins: 0,
      friends: ['Shuri', 'MestreTibia']
    };

    this.soundOn = true;
    this.currentRoom = null;
    this.pendingInviteRoomId = null;
    this.onlinePlayers = [];
    this.publicRooms = [];
    this.serverRanking = [];

    this.socket = (!window.OFFLINE_MODE && typeof io !== 'undefined') ? io() : null;
    this.initUI();
    this.initSocket();
    this.renderProfile();
    this.renderFriends();
    this.renderPublicRooms();
    this.renderRanking();
  }

  saveProfile() {
    localStorage.setItem('mushroom_profile', JSON.stringify(this.profile));
  }

  initUI() {
    document.getElementById('btn-edit-name').onclick = () => {
      const novo = prompt('Digite seu novo apelido:', this.profile.name);
      if (novo && novo.trim()) {
        this.profile.name = novo.trim().slice(0, 16);
        this.saveProfile();
        this.renderProfile();
        this.renderRanking();
        if (this.socket) this.socket.emit('register_player', this.profile);
      }
    };

    document.getElementById('btn-sound').onclick = (e) => {
      this.soundOn = !this.soundOn;
      e.target.textContent = `Som: ${this.soundOn ? 'On' : 'Off'}`;
      if (typeof SFX !== 'undefined') {
        SFX.enabled = this.soundOn;
        if (this.soundOn) SFX.playClick();
      }
    };

    document.getElementById('btn-friends-toggle').onclick = () => {
      document.getElementById('friends-drawer').classList.toggle('hidden');
    };

    document.getElementById('btn-close-friends').onclick = () => {
      document.getElementById('friends-drawer').classList.add('hidden');
    };

    document.getElementById('btn-add-friend').onclick = () => {
      const input = document.getElementById('input-friend-name');
      const nick = input.value.trim();
      if (nick && !this.profile.friends.includes(nick)) {
        this.profile.friends.push(nick);
        this.saveProfile();
        this.renderFriends();
        input.value = '';
      }
    };

    document.getElementById('btn-open-ranking').onclick = () => {
      if (this.socket && this.socket.connected) {
        this.socket.emit('register_player', this.profile);
      }
      this.renderRanking();
      document.getElementById('modal-ranking').classList.remove('hidden');
    };

    document.querySelectorAll('.close-modal').forEach(btn => {
      btn.onclick = () => btn.closest('.modal').classList.add('hidden');
    });

    document.getElementById('btn-open-hall').onclick = () => this.showScreen('hall');
    document.getElementById('btn-hall-back').onclick = () => this.showScreen('lobby');

    document.getElementById('btn-create-room').onclick = () => {
      if (this.socket && this.socket.connected) {
        this.socket.emit('create_room', {
          name: 'Sala',
          mapName: 'Fenda da Floresta',
          isPrivate: false
        });
      } else {
        const fakeId = Math.random().toString(36).substring(2, 6).toUpperCase();
        this.enterRoomState({
          id: fakeId,
          name: 'Sala',
          mapName: 'Fenda da Floresta',
          players: [{ id: 'local', name: this.profile.name, skin: 'p1', ready: true, slot: 1 }]
        });
      }
    };

    document.getElementById('btn-join-code').onclick = () => {
      const code = document.getElementById('input-room-code').value.trim().toUpperCase();
      if (code && this.socket) this.socket.emit('join_room', code);
    };

    document.getElementById('btn-copy-invite').onclick = () => {
      if (!this.currentRoom) return;
      const link = `${window.location.origin}?sala=${this.currentRoom.id}`;
      if (navigator.clipboard) navigator.clipboard.writeText(link);
      alert(`Link de convite copiado!\nCódigo da sala: ${this.currentRoom.id}`);
    };

    document.getElementById('btn-invite-from-room').onclick = () => {
      document.getElementById('friends-drawer').classList.remove('hidden');
    };

    document.getElementById('btn-leave-room').onclick = () => {
      if (this.socket) this.socket.emit('leave_room');
      this.currentRoom = null;
      this.showScreen('hall');
    };

    document.getElementById('btn-train-ai').onclick = () => {
      this.launchArena({ vsBot: true, mySlot: 1 });
    };

    document.getElementById('btn-start-pvp').onclick = () => {
      if (!this.currentRoom || this.currentRoom.players.length < 2) {
        alert('Convide um amigo para ocupar o Slot 2 antes de iniciar o PvP!');
        return;
      }
      if (this.socket && this.socket.connected) {
        this.socket.emit('start_match', { vsBot: false });
      }
    };

    document.getElementById('btn-accept-invite').onclick = () => {
      document.getElementById('invite-toast').classList.add('hidden');
      if (this.socket && this.pendingInviteRoomId) {
        this.socket.emit('join_room', this.pendingInviteRoomId);
      }
    };

    document.getElementById('btn-decline-invite').onclick = () => {
      document.getElementById('invite-toast').classList.add('hidden');
    };
  }
  initSocket() {
    if (!this.socket) return;

    this.socket.on('connect', () => {
      this.socket.emit('register_player', this.profile);
      const urlRoom = new URLSearchParams(window.location.search).get('sala');
      if (urlRoom) this.socket.emit('join_room', urlRoom);
    });

    this.socket.on('rooms_updated', (rooms) => {
      this.publicRooms = rooms;
      this.renderPublicRooms();
    });

    this.socket.on('online_updated', (users) => {
      this.onlinePlayers = users;
      document.getElementById('online-count').textContent = users.length;
      this.renderFriends();
    });

    this.socket.on('ranking_updated', (rankingList) => {
      this.serverRanking = Array.isArray(rankingList) ? rankingList : [];
      const meOnServer = this.serverRanking.find(item => item.name === this.profile.name);
      if (meOnServer && meOnServer.wins > this.profile.wins) {
        this.profile.wins = meOnServer.wins;
        this.saveProfile();
        this.renderProfile();
      }
      this.renderRanking();
    });

    this.socket.on('room_joined', (room) => this.enterRoomState(room));
    this.socket.on('room_error', (msg) => alert(msg));

    this.socket.on('receive_invite', ({ fromName, roomId }) => {
      this.pendingInviteRoomId = roomId;
      document.getElementById('invite-text').textContent = `${fromName} convidou você para a Sala #${roomId}!`;
      document.getElementById('invite-toast').classList.remove('hidden');
    });

    this.socket.on('match_started', ({ room, vsBot }) => {
      const me = room.players.find(p => p.id === this.socket.id);
      this.launchArena({ vsBot, mySlot: me ? me.slot : 1, room });
    });
  }

  showScreen(name) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(`screen-${name}`).classList.add('active');

    // Mostra o painel superior APENAS no Lobby; oculta nas salas e no PvP
    const topbar = document.getElementById('topbar');
    if (topbar) {
      topbar.classList.toggle('hidden', name !== 'lobby');
    }
    if (name !== 'lobby') {
      document.getElementById('friends-drawer').classList.add('hidden');
    }
  }

  renderProfile() {
    document.getElementById('topbar-name').textContent = this.profile.name;
    document.getElementById('showcase-name').textContent = this.profile.name;

    const badge = document.getElementById('showcase-rank');
    if (badge) {
      if (this.profile.wins >= 20) badge.textContent = 'Lenda dos Cogumelos';
      else if (this.profile.wins >= 10) badge.textContent = 'Guardião da Floresta';
      else if (this.profile.wins >= 3) badge.textContent = 'Guerreiro Saltitante';
      else badge.textContent = 'Cogumelo Iniciante';
    }
  }

  renderRanking() {
    const list = document.getElementById('ranking-list');
    if (!list) return;

    const baseList = this.serverRanking.length > 0
      ? [...this.serverRanking]
      : [
          { name: 'Shuri', wins: 12 },
          { name: 'ReiCogumelo', wins: 8 },
          { name: this.profile.name, wins: this.profile.wins }
        ];

    if (!baseList.some(item => item.name === this.profile.name)) {
      baseList.push({ name: this.profile.name, wins: this.profile.wins });
    }

    const sorted = baseList.sort((a, b) => b.wins - a.wins);

    list.innerHTML = sorted.map((item, idx) => {
      const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
      const isMe = item.name === this.profile.name;
      return `
        <div class="rank-row" style="${isMe ? 'border: 1.5px solid #38bdf8; background: #163252;' : ''}">
          <span>${medal} <strong>${item.name}</strong> ${isMe ? '<small style="color:#7dd3fc;">(Você)</small>' : ''}</span>
          <span>🏆 ${item.wins} Vitórias</span>
        </div>
      `;
    }).join('');
  }

  renderFriends() {
    const list = document.getElementById('friends-list');
    const othersOnline = this.onlinePlayers.filter(u => !this.socket || u.id !== this.socket.id);

    if (othersOnline.length === 0 && this.profile.friends.length === 0) {
      list.innerHTML = '<small style="color:#94a3b8">Nenhum amigo online no momento.</small>';
      return;
    }

    const onlineHTML = othersOnline.map(u => `
      <div class="friend-item">
        <div>
          <strong>${u.name}</strong>
          <small>🟢 ${u.status}</small>
        </div>
        ${this.currentRoom ? `<button class="btn-cyan-sm invite-btn" data-id="${u.id}">Convidar</button>` : ''}
      </div>
    `).join('');

    const savedHTML = this.profile.friends.map(nick => `
      <div class="friend-item">
        <div>
          <strong>${nick}</strong>
          <small style="color:#94a3b8">Amigo salvo</small>
        </div>
      </div>
    `).join('');

    list.innerHTML = onlineHTML + savedHTML;
    list.querySelectorAll('.invite-btn').forEach(btn => {
      btn.onclick = () => {
        if (this.socket) {
          this.socket.emit('invite_friend', { targetId: btn.dataset.id, roomId: this.currentRoom.id });
        }
        btn.textContent = 'Enviado!';
      };
    });
  }

  renderPublicRooms() {
    const container = document.getElementById('hall-room-list');
    if (this.publicRooms.length === 0) {
      container.innerHTML = `
        <div class="ddtank-room-card">
          <div>
            <h4>Nenhuma sala pública aberta</h4>
            <small>Clique em "+ Criar Sala" acima para abrir uma sala!</small>
          </div>
        </div>
      `;
      return;
    }

    container.innerHTML = this.publicRooms.map(r => `
      <div class="ddtank-room-card">
        <div>
          <h4>#${r.id} • Sala de ${r.hostName}</h4>
          <small>Mapa: ${r.mapName} • Jogadores: ${r.playersCount}/2</small>
        </div>
        <button class="btn-cyan-sm join-hall-btn" data-id="${r.id}">Entrar</button>
      </div>
    `).join('');

    container.querySelectorAll('.join-hall-btn').forEach(btn => {
      btn.onclick = () => {
        if (this.socket) this.socket.emit('join_room', btn.dataset.id);
      };
    });
  }

  enterRoomState(room) {
    this.currentRoom = room;
    this.showScreen('room');
    document.getElementById('room-code-display').textContent = `#${room.id}`;
    document.getElementById('room-title-display').textContent = 'Sala';

    const p1 = room.players[0];
    const p2 = room.players[1];

    if (p1) {
      document.getElementById('slot1-name').textContent = p1.name;
      document.getElementById('slot1-img').src = 'assets/idle/p1_1.png';
    }

    const slot2Card = document.getElementById('slot2-card');
    const slot2EmptyIcon = document.getElementById('slot2-empty-icon');
    const slot2Img = document.getElementById('slot2-img');
    const slot2Name = document.getElementById('slot2-name');
    const slot2Status = document.getElementById('slot2-status');
    const btnStartPvp = document.getElementById('btn-start-pvp');

    if (p2) {
      slot2Card.classList.remove('empty-slot');
      slot2EmptyIcon.classList.add('hidden');
      slot2Img.classList.remove('hidden');
      slot2Img.src = 'assets/idle/p1_1.png';
      slot2Name.textContent = p2.name;
      slot2Status.textContent = 'PRONTO';
      slot2Status.classList.add('ready');
      btnStartPvp.disabled = false;
    } else {
      slot2Card.classList.add('empty-slot');
      slot2EmptyIcon.classList.remove('hidden');
      slot2Img.classList.add('hidden');
      slot2Name.textContent = 'Vaga Aberta';
      slot2Status.textContent = 'AGUARDANDO AMIGO';
      slot2Status.classList.remove('ready');
      btnStartPvp.disabled = true;
    }
  }

  launchArena(matchInfo) {
    this.showScreen('arena');
    this.onEnterArena(matchInfo);
  }

  registerWin() {
    this.profile.wins += 1;
    this.saveProfile();
    this.renderProfile();
    this.renderRanking();
    if (this.socket && this.socket.connected) {
      this.socket.emit('register_player', this.profile);
    }
  }
}
