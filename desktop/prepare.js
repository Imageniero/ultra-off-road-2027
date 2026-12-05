// Copia el juego (index.html + dist/) a desktop/game para empaquetarlo.
const fs = require('fs'), path = require('path'); const root = path.join(__dirname, '..'), out = path.join(__dirname, 'game');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'dist'), { recursive: true });
fs.copyFileSync(path.join(root, 'index.html'), path.join(out, 'index.html'));
for (const f of ['game.js', 'music.js']) fs.copyFileSync(path.join(root, 'dist', f), path.join(out, 'dist', f));
console.log('Juego copiado en', out);
