(function () {
  'use strict';

  // ===== State =====
  let socket;
  let me = null;
  let currentTarget = '__group__';
  let onlineUsers = [];
  const messageStore = {};   // target -> [msg]
  const unreadCount = {};     // target -> number

  // ===== DOM refs =====
  const $ = (sel) => document.querySelector(sel);
  const landing = $('#landing');
  const app = $('#app');
  const loginForm = $('#login-form');
  const loginInput = $('#login-input');
  const myAvatar = $('#my-avatar');
  const myName = $('#my-name');
  const chatHeaderName = $('#chat-header-name');
  const chatHeaderInfo = $('#chat-header-info');
  const chatMessages = $('#chat-messages');
  const messageInput = $('#message-input');
  const sendBtn = $('#send-btn');
  const dmList = $('#dm-list');
  const contactList = $('#contact-list');
  const groupPreview = $('#group-preview');
  const groupTime = $('#group-time');
  const groupBadge = $('#group-badge');
  const emojiToggle = $('#emoji-toggle');
  const emojiPicker = $('#emoji-picker');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = { chats: $('#panel-chats'), contacts: $('#panel-contacts') };

  // ===== Helpers =====
  function formatTime(ts) {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatDate(ts) {
    const d = new Date(ts);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return '今天';
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return '昨天';
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function firstChar(name) {
    return name ? name.charAt(0).toUpperCase() : '?';
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ===== Emoji =====
  const EMOJIS = [
    '😀','😃','😄','😁','😆','😅','🤣','😂',
    '🙂','😊','😇','🥰','😍','🤩','😘','😗',
    '😋','😛','😜','🤪','😝','🤑','🤗','🤭',
    '🤫','🤔','🤐','🤨','😐','😑','😶','😏',
    '😒','🙄','😬','🤥','😌','😔','😪','🤤',
    '😴','😷','🤒','🤕','🤢','🤮','🥵','🥶',
    '😵','🤯','🤠','🥳','😎','🤓','🧐','😕',
    '👍','👎','👋','🤝','👏','🙏','❤️','💔',
    '💯','🎉','🔥','⭐','🌈','☀️','🌙','💡',
  ];

  function initEmoji() {
    EMOJIS.forEach((em) => {
      const btn = document.createElement('button');
      btn.textContent = em;
      btn.type = 'button';
      btn.addEventListener('click', () => {
        messageInput.value += em;
        messageInput.focus();
        emojiPicker.classList.add('hidden');
      });
      emojiPicker.appendChild(btn);
    });
  }

  emojiToggle.addEventListener('click', () => {
    emojiPicker.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!emojiPicker.contains(e.target) && e.target !== emojiToggle) {
      emojiPicker.classList.add('hidden');
    }
  });

  // ===== Tabs =====
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      Object.values(tabPanels).forEach((p) => p.classList.remove('active'));
      tabPanels[btn.dataset.tab].classList.add('active');
    });
  });

  // ===== Init =====
  function init() {
    const params = new URLSearchParams(window.location.search);
    const userid = params.get('userid');

    initEmoji();

    if (userid) {
      startApp(userid);
    } else {
      landing.classList.remove('hidden');
    }

    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = loginInput.value.trim();
      if (!val) return;
      window.history.replaceState(null, '', `?userid=${encodeURIComponent(val)}`);
      startApp(val);
    });
  }

  function startApp(userId) {
    landing.classList.add('hidden');
    app.classList.remove('hidden');

    socket = io();
    socket.emit('register', { userId });

    socket.on('registered', (user) => {
      me = user;
      myAvatar.style.background = user.avatar;
      myAvatar.textContent = firstChar(user.nickname);
      myName.textContent = user.nickname;
    });

    socket.on('online-users', (users) => {
      onlineUsers = users.filter((u) => u.userId !== (me && me.userId));
      renderContacts();
      renderDmList();
      updateChatHeader();
    });

    socket.on('new-message', (msg) => {
      const target = getTargetKey(msg);
      if (!messageStore[target]) messageStore[target] = [];
      messageStore[target].push(msg);

      if (target === currentTarget) {
        appendMessage(msg);
        scrollToBottom();
      } else {
        unreadCount[target] = (unreadCount[target] || 0) + 1;
      }

      renderDmList();
      updateGroupPreview(msg);
    });

    socket.on('history', ({ target, messages: msgs }) => {
      messageStore[target] = msgs;
      if (target === currentTarget) {
        renderMessages();
      }
    });

    sendBtn.addEventListener('click', sendMessage);
    messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    messageInput.addEventListener('input', autoResize);
  }

  // ===== Message helpers =====
  function getTargetKey(msg) {
    if (msg.to === '__group__') return '__group__';
    if (msg.from === me.userId) return msg.to;
    return msg.from;
  }

  function sendMessage() {
    const content = messageInput.value.trim();
    if (!content) return;
    socket.emit('send-message', { to: currentTarget, content });
    messageInput.value = '';
    messageInput.style.height = 'auto';
  }

  function autoResize() {
    messageInput.style.height = 'auto';
    messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';
  }

  // ===== Rendering =====
  function switchChat(target, name) {
    currentTarget = target;
    chatHeaderName.textContent = name || target;
    unreadCount[target] = 0;

    document.querySelectorAll('.chat-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.target === target);
    });

    if (!messageStore[target]) {
      messageStore[target] = [];
      socket.emit('load-history', { target });
    }

    renderMessages();
    updateChatHeader();
    renderDmList();
  }

  function updateChatHeader() {
    if (currentTarget === '__group__') {
      chatHeaderName.textContent = '群聊';
      chatHeaderInfo.textContent = `${onlineUsers.length + 1} 人在线`;
    } else {
      const u = onlineUsers.find((u) => u.userId === currentTarget);
      chatHeaderInfo.textContent = u ? '在线' : '';
    }
  }

  function renderMessages() {
    chatMessages.innerHTML = '';
    const msgs = messageStore[currentTarget] || [];
    let lastTime = 0;
    msgs.forEach((msg) => {
      if (msg.timestamp - lastTime > 5 * 60 * 1000) {
        const div = document.createElement('div');
        div.className = 'msg-time-divider';
        div.textContent = formatDate(msg.timestamp) + ' ' + formatTime(msg.timestamp);
        chatMessages.appendChild(div);
        lastTime = msg.timestamp;
      }
      appendMessage(msg, false);
    });
    scrollToBottom();
  }

  function appendMessage(msg, animate = true) {
    const isSelf = msg.from === me.userId;

    const row = document.createElement('div');
    row.className = 'msg-row' + (isSelf ? ' self' : '');
    if (animate) row.style.animation = 'fadeIn 0.2s ease';

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.style.background = msg.fromAvatar;
    avatar.textContent = firstChar(msg.fromNickname);

    const body = document.createElement('div');
    body.className = 'msg-body';

    if (currentTarget === '__group__' && !isSelf) {
      const sender = document.createElement('div');
      sender.className = 'msg-sender';
      sender.textContent = msg.fromNickname;
      body.appendChild(sender);
    }

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.innerHTML = linkify(escapeHtml(msg.content));
    body.appendChild(bubble);

    row.appendChild(avatar);
    row.appendChild(body);
    chatMessages.appendChild(row);
  }

  function linkify(text) {
    return text.replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener" style="color:#576b95">$1</a>'
    );
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      chatMessages.scrollTop = chatMessages.scrollHeight;
    });
  }

  function renderContacts() {
    contactList.innerHTML = '';
    onlineUsers.forEach((u) => {
      const item = document.createElement('div');
      item.className = 'contact-item';
      item.innerHTML = `
        <div class="contact-avatar" style="background:${u.avatar}">${firstChar(u.nickname)}</div>
        <span class="contact-name">${escapeHtml(u.nickname)}</span>
        <span class="contact-online"></span>
      `;
      item.addEventListener('click', () => {
        ensureDmItem(u);
        switchChat(u.userId, u.nickname);
        tabBtns[0].click();
      });
      contactList.appendChild(item);
    });

    if (onlineUsers.length === 0) {
      contactList.innerHTML = '<div style="color:#888;text-align:center;padding:20px;font-size:13px;">暂无其他在线用户</div>';
    }
  }

  function ensureDmItem(user) {
    if (!messageStore[user.userId]) {
      messageStore[user.userId] = [];
    }
  }

  function renderDmList() {
    dmList.innerHTML = '';

    const dmTargets = new Set();
    Object.keys(messageStore).forEach((k) => {
      if (k !== '__group__') dmTargets.add(k);
    });

    const sorted = Array.from(dmTargets).sort((a, b) => {
      const lastA = messageStore[a] && messageStore[a].length ? messageStore[a][messageStore[a].length - 1].timestamp : 0;
      const lastB = messageStore[b] && messageStore[b].length ? messageStore[b][messageStore[b].length - 1].timestamp : 0;
      return lastB - lastA;
    });

    sorted.forEach((target) => {
      const msgs = messageStore[target] || [];
      const lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
      const user = onlineUsers.find((u) => u.userId === target);
      const name = user ? user.nickname : target;
      const avatar = user ? user.avatar : '#999';
      const unread = unreadCount[target] || 0;

      const item = document.createElement('div');
      item.className = 'chat-item' + (currentTarget === target ? ' active' : '');
      item.dataset.target = target;
      item.innerHTML = `
        <div class="chat-avatar" style="background:${avatar}">${firstChar(name)}</div>
        <div class="chat-info">
          <div class="chat-name">${escapeHtml(name)}</div>
          <div class="chat-preview">${lastMsg ? escapeHtml(lastMsg.content).slice(0, 30) : ''}</div>
        </div>
        <div class="chat-meta">
          <span class="chat-time">${lastMsg ? formatTime(lastMsg.timestamp) : ''}</span>
          ${unread > 0 ? `<span class="chat-badge">${unread}</span>` : ''}
        </div>
      `;
      item.addEventListener('click', () => switchChat(target, name));
      dmList.appendChild(item);
    });

    updateGroupBadge();
  }

  function updateGroupPreview(msg) {
    if (msg.to === '__group__') {
      groupPreview.textContent = `${msg.fromNickname}: ${msg.content}`.slice(0, 30);
      groupTime.textContent = formatTime(msg.timestamp);
    }
  }

  function updateGroupBadge() {
    const count = unreadCount['__group__'] || 0;
    if (count > 0) {
      groupBadge.textContent = count;
      groupBadge.classList.remove('hidden');
    } else {
      groupBadge.classList.add('hidden');
    }
  }

  // group chat click handler
  const groupItem = document.querySelector('[data-target="__group__"]');
  if (groupItem) {
    groupItem.addEventListener('click', () => switchChat('__group__', '群聊'));
  }

  // ===== CSS animation =====
  const style = document.createElement('style');
  style.textContent = `@keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }`;
  document.head.appendChild(style);

  // ===== Start =====
  init();
})();
