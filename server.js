const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const rooms = new Map();
const onlineUsers = new Map();
const globalRanking = new Map();
globalRanking.set('Shuri', 12);
globalRanking.set('ReiCogumelo', 8);

function broadcastRooms() {
  const list = Array.from(rooms.values())
    .filter(r => !r.isPrivate && r.status === 'waiting')
    .map(r => ({
      id: r.id,
      name: r.name,
      mapName: r.mapName,
      playersCount: r.players.length,
      hostName: r.players[0]?.name || 'Host'
    }));
  io.emit('rooms_updated', list);
}

function broadcastOnline() {
  io.emit('online_updated', Array.from(onlineUsers.values()));
}

function broadcastRanking() {
  const sorted = Array.from(globalRanking.entries())
    .map(([name, wins]) => ({ name, wins }))
    .sort((a, b) => b.wins - a.wins)
    .slice(0, 15);
  io.emit('ranking_updated', sorted);
}

io.on('connection', (socket) => {
  socket.on('register_player', (profile) => {
    const cleanName = (profile.name || 'Cogumelo').trim().slice(0, 16);
    const currentWins = Math.max(profile.wins || 0, globalRanking.get(cleanName) || 0);
    globalRanking.set(cleanName, currentWins);

    onlineUsers.set(socket.id, {
      id: socket.id,
      name: cleanName,
      skin: profile.skin || 'p1',
      wins: currentWins,
      status: 'No Lobby'
    });
    broadcastOnline();
    broadcastRooms();
    broadcastRanking();
  });

  socket.on('create_room', ({ name, mapName, isPrivate }) => {
    const user = onlineUsers.get(socket.id);
    if (!user) return;

    const roomId = Math.random().toString(36).substring(2, 7).toUpperCase();
    const room = {
      id: roomId,
      name: name || `Sala de ${user.name}`,
      mapName: mapName || 'Fenda da Floresta',
      isPrivate: !!isPrivate,
      status: 'waiting',
      scores: Array.of(0, 0),
      currentRound: 1,
      players: [{ id: socket.id, name: user.name, skin: user.skin, ready: true, slot: 1 }]
    };

    rooms.set(roomId, room);
    socket.join(roomId);
    socket.currentRoomId = roomId;
    user.status = `Sala #${roomId}`;

    socket.emit('room_joined', room);
    broadcastRooms();
    broadcastOnline();
  });

  socket.on('join_room', (roomId) => {
    const room = rooms.get(roomId?.toUpperCase());
    const user = onlineUsers.get(socket.id);
    if (!room || !user) {
      socket.emit('room_error', 'Sala não encontrada ou já encerrada.');
      return;
    }
    if (room.players.length >= 2) {
      socket.emit('room_error', 'A sala já está cheia (2/2).');
      return;
    }

    room.players.push({ id: socket.id, name: user.name, skin: user.skin, ready: true, slot: 2 });
    socket.join(room.id);
    socket.currentRoomId = room.id;
    user.status = `Sala #${room.id}`;

    io.to(room.id).emit('room_joined', room);
    broadcastRooms();
    broadcastOnline();
  });

  socket.on('invite_friend', ({ targetId, roomId }) => {
    const sender = onlineUsers.get(socket.id);
    if (sender && targetId && roomId) {
      io.to(targetId).emit('receive_invite', { fromName: sender.name, roomId });
    }
  });

  socket.on('start_match', ({ vsBot }) => {
    const room = rooms.get(socket.currentRoomId);
    if (!room) return;
    room.status = 'playing';
    room.scores = Array.of(0, 0);
    room.currentRound = 1;
    io.to(room.id).emit('match_started', { room, vsBot: !!vsBot });
    broadcastRooms();
  });

  socket.on('player_sync', (state) => {
    if (socket.currentRoomId) {
      socket.to(socket.currentRoomId).emit('opponent_sync', state);
    }
  });

  socket.on('collision_event', (payload) => {
    if (socket.currentRoomId) {
      socket.to(socket.currentRoomId).emit('collision_sync', payload);
    }
  });

  socket.on('round_fallen', ({ loserSlot }) => {
    const room = rooms.get(socket.currentRoomId);
    if (!room || room.status !== 'playing' || room.roundLock) return;

    room.roundLock = true;
    const winnerSlot = loserSlot === 1 ? 2 : 1;
    room.scores[winnerSlot - 1] += 1;

    const p1Score = room.scores[0];
    const p2Score = room.scores[1];
    const isMatchOver = room.currentRound >= 4 || p1Score >= 3 || p2Score >= 3;

    if (isMatchOver) {
      room.status = 'waiting';
      let matchWinnerSlot = 0;
      if (p1Score > p2Score) matchWinnerSlot = 1;
      else if (p2Score > p1Score) matchWinnerSlot = 2;

      if (matchWinnerSlot > 0) {
        const winnerPlayer = room.players.find(p => p.slot === matchWinnerSlot);
        if (winnerPlayer) {
          const newWins = (globalRanking.get(winnerPlayer.name) || 0) + 1;
          globalRanking.set(winnerPlayer.name, newWins);
          const u = onlineUsers.get(winnerPlayer.id);
          if (u) u.wins = newWins;
          broadcastRanking();
          broadcastOnline();
        }
      }

      io.to(room.id).emit('match_finished', {
        scores: room.scores,
        matchWinnerSlot
      });
      room.roundLock = false;
      broadcastRooms();
    } else {
      room.currentRound += 1;
      io.to(room.id).emit('next_round', {
        round: room.currentRound,
        scores: room.scores,
        lastRoundWinner: winnerSlot
      });
      setTimeout(() => { room.roundLock = false; }, 1200);
    }
  });

  socket.on('leave_room', () => leaveCurrentRoom(socket));

  socket.on('disconnect', () => {
    leaveCurrentRoom(socket);
    onlineUsers.delete(socket.id);
    broadcastOnline();
  });
});

function leaveCurrentRoom(socket) {
  const roomId = socket.currentRoomId;
  if (!roomId) return;
  const room = rooms.get(roomId);
  socket.leave(roomId);
  socket.currentRoomId = null;

  const user = onlineUsers.get(socket.id);
  if (user) user.status = 'No Lobby';

  if (room) {
    room.players = room.players.filter(p => p.id !== socket.id);
    if (room.players.length === 0) {
      rooms.delete(roomId);
    } else {
      room.players[0].slot = 1;
      room.players[0].ready = true;
      room.status = 'waiting';
      io.to(roomId).emit('room_joined', room);
    }
  }
  broadcastRooms();
  broadcastOnline();
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Mushroom Arena rodando na porta ${PORT}`));
