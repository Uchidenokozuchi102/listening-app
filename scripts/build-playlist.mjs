// scripts/build-playlist.mjs
import { writeFileSync } from 'fs';

const lessons = [];
for (let u=1; u<=4; u++){
  for (let n=1; n<=30; n++){
    const id = `${u}-${String(n).padStart(2,'0')}`;
    lessons.push({
      id,
      title: id,
      audio: `assets/audio/${id}.mp3`,
      captions: `assets/captions/${id}.json`
    });
  }
}
writeFileSync('assets/playlist.json', JSON.stringify({ lessons }, null, 2));
console.log('assets/playlist.json updated:', lessons.length, 'items');
