const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const rooms = {};

const topics = {
  cities: ['New York City','Los Angeles','Chicago','Toronto','London','Paris','Berlin','Rome','Tokyo','Seoul','Beijing','Singapore','Dubai','Mumbai','Sydney','Rio de Janeiro','Cairo','Istanbul','Bangkok','Amsterdam'],
  vehicles: ['Car','Motorcycle','Bus','Truck','Bicycle','Scooter','Auto Rickshaw','Tractor','Ambulance','Fire Engine','Train','Bullet Train','Airplane','Helicopter','Fighter Jet','Drone','Hot Air Balloon','Submarine','Cruise Ship','Segway'],
  jobs: ['Doctor','Nurse','Teacher','Police Officer','Firefighter','Pilot','Chef','Farmer','Electrician','Plumber','Carpenter','Architect','Accountant','Lawyer','Judge','Journalist','Photographer','Fashion Designer','Actor','Astronaut'],
  movies: ['Titanic','The Godfather','Inception','Interstellar','The Dark Knight','Forrest Gump','The Matrix','Jurassic Park','Avatar','Gladiator','Jaws','Rocky','Alien','Psycho','The Lion King','Frozen','Shrek','Finding Nemo','Toy Story','The Avengers'],
  sports: ['Football','Cricket','Basketball','Tennis','Swimming','Boxing','Wrestling','Badminton','Table Tennis','Golf','Hockey','Rugby','Baseball','Volleyball','Archery','Fencing','Skateboarding','Surfing','Formula 1','MMA'],
  foods: ['Pizza','Sushi','Burger','Tacos','Biryani','Pasta','Ramen','Croissant','Dumplings','Kebab','Fish and Chips','Pad Thai','Paella','Pho','Falafel','Butter Chicken','Cheesecake','Tiramisu','Churros','Waffles'],
  animals: ['Lion','Elephant','Eagle','Dolphin','Shark','Penguin','Kangaroo','Panda','Wolf','Octopus','Chameleon','Cheetah','Gorilla','Cobra','Owl','Flamingo','Polar Bear','Crocodile','Jellyfish','Peacock'],
  superheroes: ['Spider-Man','Batman','Superman','Iron Man','Wonder Woman','Thor','Hulk','Captain America','Black Panther','Deadpool','Wolverine','Flash','Aquaman','Doctor Strange','Ant-Man','Green Lantern','Black Widow','Hawkeye','Shazam','Daredevil'],
  instruments: ['Guitar','Piano','Drums','Violin','Flute','Saxophone','Trumpet','Cello','Harp','Ukulele','Banjo','Harmonica','Tabla','Sitar','Bagpipes','Accordion','Xylophone','Trombone','Clarinet','Mandolin'],
  mythical_creatures: ['Dragon','Phoenix','Unicorn','Griffin','Kraken','Minotaur','Cerberus','Medusa','Hydra','Pegasus','Werewolf','Vampire','Mermaid','Cyclops','Sphinx','Basilisk','Centaur','Banshee','Yeti','Thunderbird'],
  video_games: ['Minecraft','GTA V','Fortnite','Among Us','Mario Kart','Tetris','FIFA','Call of Duty','The Legend of Zelda','Pokemon','God of War','Elden Ring','Valorant','Apex Legends','Roblox','Pac-Man','Street Fighter','Skyrim','Red Dead Redemption','Cyberpunk 2077'],
  countries: ['India','Japan','Brazil','Egypt','Australia','Canada','Mexico','Germany','France','Italy','South Korea','Russia','South Africa','Argentina','Thailand','Norway','Greece','Turkey','New Zealand','Peru']
};

function generateCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

io.on('connection', (socket) => {
  socket.on('create-room', (name) => {
    const code = generateCode();
    rooms[code] = { players: [{ id: socket.id, name, isAdmin: true }], started: false };
    socket.join(code);
    socket.emit('room-created', { code, players: rooms[code].players });
  });

  socket.on('join-room', ({ code, name }) => {
    const room = rooms[code];
    if (!room) return socket.emit('error-msg', 'Room not found');
    if (room.started) return socket.emit('error-msg', 'Game already started');
    room.players.push({ id: socket.id, name, isAdmin: false });
    socket.join(code);
    socket.emit('room-joined', { code, players: room.players });
    io.to(code).emit('player-update', room.players);
  });

  socket.on('start-game', (code) => {
    const room = rooms[code];
    if (!room) return;
    room.started = true;
    io.to(code).emit('game-started', Object.keys(topics));
  });

  socket.on('choose-topic', ({ code, topic }) => {
    const room = rooms[code];
    if (!room) return;
    const items = topics[topic];
    const chosenItem = items[Math.floor(Math.random() * items.length)];
    const imposterIndex = Math.floor(Math.random() * room.players.length);
    room.chosenItem = chosenItem;
    room.imposterName = room.players[imposterIndex].name;
    room.clues = {};
    room.votes = {};
    room.players.forEach((player, i) => {
      const card = i === imposterIndex ? { isImposter: true, topic } : { isImposter: false, item: chosenItem, topic };
      io.to(player.id).emit('card-assigned', card);
    });
  });

  socket.on('submit-clue', ({ code, clue }) => {
    const room = rooms[code];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;
    room.clues[player.name] = clue;
    io.to(code).emit('clue-progress', { submitted: Object.keys(room.clues).length, total: room.players.length });
    if (Object.keys(room.clues).length === room.players.length) {
      io.to(code).emit('all-clues', room.clues);
    }
  });

  socket.on('submit-vote', ({ code, votedName }) => {
    const room = rooms[code];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (!player || votedName === player.name) return;
    room.votes[player.name] = votedName;
    io.to(code).emit('vote-progress', { submitted: Object.keys(room.votes).length, total: room.players.length });
    if (Object.keys(room.votes).length === room.players.length) {
      const tally = {};
      Object.values(room.votes).forEach(v => { tally[v] = (tally[v] || 0) + 1; });
      const maxVotes = Math.max(...Object.values(tally));
      const accused = Object.keys(tally).find(k => tally[k] === maxVotes);
      io.to(code).emit('vote-result', {
        tally,
        accused,
        imposter: room.imposterName,
        caught: accused === room.imposterName,
        item: room.chosenItem
      });
    }
  });

  socket.on('reset-game', (code) => {
    const room = rooms[code];
    if (!room) return;
    room.started = false;
    io.to(code).emit('game-reset');
    io.to(code).emit('game-started', Object.keys(topics));
  });

  socket.on('disconnect', () => {
    for (const [code, room] of Object.entries(rooms)) {
      const idx = room.players.findIndex(p => p.id === socket.id);
      if (idx !== -1) {
        room.players.splice(idx, 1);
        if (room.players.length === 0) { delete rooms[code]; }
        else { io.to(code).emit('player-update', room.players); }
        break;
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
