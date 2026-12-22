// Puts the freshly built game beside the app so it can be packaged.
const fs = require('node:fs');
const path = require('node:path');
// The app carries the game's version, so the two can't disagree.
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const mine = path.join(__dirname, 'package.json');
fs.writeFileSync(mine, JSON.stringify({ ...read(mine), version: read(path.join(__dirname, '..', 'package.json')).version }, null, 2) + '\n');
fs.copyFileSync(path.join(__dirname, '..', 'dist', 'index.html'), path.join(__dirname, 'game.html'));
