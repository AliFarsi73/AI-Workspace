import { copyFile, mkdir, readdir } from 'node:fs/promises';

const source = new URL('./', import.meta.url);
const target = new URL('./worker-assets/', source);

async function copy(path) {
  const output = new URL(path, target);
  await mkdir(new URL('./', output), { recursive: true });
  await copyFile(new URL(path, source), output);
}

const paths = ['index.html', 'app.js', 'style.css', 'voice/voices.json'];
for (const directory of ['audio', 'voice']) {
  for (const name of await readdir(new URL(directory + '/', source))) {
    if (/^[a-z0-9][a-z0-9-]*\.mp3$/.test(name)) paths.push(directory + '/' + name);
  }
}
await Promise.all(paths.map(copy));
console.log('Prepared ' + paths.length + ' browser assets.');
