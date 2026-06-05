const socket = io();
let roomCode = null;
let isAdmin = false;
let myName = '';

const $ = id => document.getElementById(id);
const show = id => { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); $(id).classList.add('active'); };

$('show-join-btn').onclick = () => {
  $('join-section').style.display = '';
  $('show-join-btn').style.display = 'none';
  $('code-input').focus();
};

$('join-btn').onclick = () => {
  const name = $('name-input').value.trim();
  const code = $('code-input').value.trim().toUpperCase();
  if (!name || !code) return;
  myName = name;
  socket.emit('join-room', { code, name });
};

$('create-btn').onclick = () => {
  const name = $('name-input').value.trim();
  if (!name) return;
  myName = name;
  socket.emit('create-room', name);
};

$('start-btn').onclick = () => socket.emit('start-game', roomCode);
$('clue-btn').onclick = () => {
  const clue = $('clue-input').value.trim();
  if (!clue) return;
  socket.emit('submit-clue', { code: roomCode, clue });
  $('clue-btn').disabled = true;
  $('clue-input').disabled = true;
};
$('reset-btn').onclick = () => socket.emit('reset-game', roomCode);

socket.on('room-created', ({ code, players }) => {
  roomCode = code; isAdmin = true;
  $('room-code').textContent = code;
  $('start-btn').style.display = '';
  $('copy-code-btn').onclick = () => {
    navigator.clipboard.writeText(code);
    $('copy-msg').textContent = 'Copied!';
    setTimeout(() => $('copy-msg').textContent = '', 2000);
  };
  updatePlayers(players);
  show('waiting');
});

socket.on('room-joined', ({ code, players }) => {
  roomCode = code;
  $('room-code').textContent = code;
  updatePlayers(players);
  show('waiting');
});

socket.on('player-update', updatePlayers);
socket.on('error-msg', msg => { $('error-msg').textContent = msg; });

socket.on('game-started', (topicKeys) => {
  show('topic-screen');
  const list = $('topic-list');
  list.innerHTML = '';
  if (isAdmin) {
    topicKeys.forEach(t => {
      const btn = document.createElement('button');
      btn.textContent = t;
      btn.onclick = () => socket.emit('choose-topic', { code: roomCode, topic: t });
      list.appendChild(btn);
    });
  } else {
    list.innerHTML = '<p>Waiting for admin to pick a topic...</p>';
  }
});

socket.on('card-assigned', ({ isImposter, item, topic }) => {
  show('card-screen');
  $('card-topic').textContent = `Topic: ${topic}`;
  $('clue-input').value = '';
  $('clue-btn').disabled = false;
  $('clue-input').disabled = false;
  $('clue-status').textContent = '';
  const card = $('card');
  if (isImposter) {
    card.className = 'card imposter';
    $('card-content').textContent = '🕵️ You are the IMPOSTER!';
  } else {
    card.className = 'card';
    $('card-content').textContent = item;
  }
});

socket.on('clue-progress', ({ submitted, total }) => {
  $('clue-status').textContent = `Clues submitted: ${submitted}/${total}`;
  $('clue-progress').style.width = `${(submitted/total)*100}%`;
});

socket.on('all-clues', (clues) => {
  show('vote-screen');
  $('clue-list').innerHTML = Object.entries(clues).map(([name, clue]) => `<li><strong>${name}:</strong> "${clue}"</li>`).join('');
  $('vote-list').innerHTML = '';
  $('vote-status').textContent = '';
  Object.keys(clues).forEach(name => {
    if (name === myName) return;
    const btn = document.createElement('button');
    btn.textContent = name;
    btn.onclick = () => {
      socket.emit('submit-vote', { code: roomCode, votedName: name });
      $('vote-list').querySelectorAll('button').forEach(b => b.disabled = true);
    };
    $('vote-list').appendChild(btn);
  });
});

socket.on('vote-progress', ({ submitted, total }) => {
  $('vote-status').textContent = `Votes cast: ${submitted}/${total}`;
  $('vote-progress').style.width = `${(submitted/total)*100}%`;
});

socket.on('vote-result', ({ tally, accused, imposter, caught, item }) => {
  show('result-screen');
  $('result-title').textContent = caught ? '🎉 Imposter Caught!' : '😈 Imposter Escaped!';
  $('result-detail').innerHTML = `The imposter was <strong>${imposter}</strong>.<br>The item was <strong>${item}</strong>.<br>Most voted: <strong>${accused}</strong>`;
  $('vote-tally').innerHTML = Object.entries(tally).map(([name, count]) => `<li>${name}: ${count} vote(s)</li>`).join('');
});

socket.on('game-reset', () => show('topic-screen'));

function updatePlayers(players) {
  $('player-list').innerHTML = players.map(p => `<li>${p.name}${p.isAdmin ? ' ⭐' : ''}</li>`).join('');
}
