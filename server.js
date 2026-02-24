const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// In-memory stores
const users = new Map();       // socketId -> { userId, nickname, avatar }
const messages = [];           // global message log (capped)
const MAX_MESSAGES = 500;

function getOnlineUsers() {
  const list = [];
  const seen = new Set();
  for (const [, u] of users) {
    if (!seen.has(u.userId)) {
      seen.add(u.userId);
      list.push(u);
    }
  }
  return list;
}

function getDirectMessages(userA, userB) {
  return messages.filter(
    (m) =>
      (m.from === userA && m.to === userB) ||
      (m.from === userB && m.to === userA)
  );
}

function getGroupMessages() {
  return messages.filter((m) => m.to === '__group__');
}

const AVATARS = [
  '#07c160', '#1aad19', '#576b95', '#fa9d3b',
  '#e64340', '#10aeff', '#6467ef', '#ff6482',
];

function avatarColor(userId) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  }
  return AVATARS[Math.abs(hash) % AVATARS.length];
}

io.on('connection', (socket) => {
  socket.on('register', ({ userId }) => {
    if (!userId) return;
    const user = {
      userId,
      nickname: userId,
      avatar: avatarColor(userId),
    };
    users.set(socket.id, user);

    socket.emit('registered', user);
    io.emit('online-users', getOnlineUsers());

    socket.emit('history', {
      target: '__group__',
      messages: getGroupMessages(),
    });
  });

  socket.on('send-message', ({ to, content }) => {
    const sender = users.get(socket.id);
    if (!sender || !content) return;

    const msg = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      from: sender.userId,
      fromNickname: sender.nickname,
      fromAvatar: sender.avatar,
      to: to || '__group__',
      content,
      timestamp: Date.now(),
    };

    messages.push(msg);
    if (messages.length > MAX_MESSAGES) messages.shift();

    if (msg.to === '__group__') {
      io.emit('new-message', msg);
    } else {
      // DM: send to both sender and receiver
      for (const [sid, u] of users) {
        if (u.userId === msg.from || u.userId === msg.to) {
          io.to(sid).emit('new-message', msg);
        }
      }
    }
  });

  socket.on('load-history', ({ target }) => {
    const sender = users.get(socket.id);
    if (!sender) return;

    let history;
    if (target === '__group__') {
      history = getGroupMessages();
    } else {
      history = getDirectMessages(sender.userId, target);
    }
    socket.emit('history', { target, messages: history });
  });

  socket.on('disconnect', () => {
    users.delete(socket.id);
    io.emit('online-users', getOnlineUsers());
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`WeChat Web is running at http://localhost:${PORT}`);
  console.log(`Open http://localhost:${PORT}?userid=YourName to start chatting`);
});
