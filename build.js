'use strict';
const fs = require('node:fs');
const {createHash} = require('node:crypto');

function bundle(files, hash) {
  const js = files['engine.js'] + '\n' + files['ui.js'];
  const css = files['style.css'];
  if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw Error('Unsafe inline terminator.');
  const tags = '<script src="engine.js" defer></script><script src="ui.js" defer></script>';
  const html = files['index.html']
    .replace(tags, '')
    .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
    .replace("script-src 'self'", () => "script-src 'sha256-" + hash(js) + "'")
    .replace("style-src 'self' 'unsafe-inline'", () => "style-src 'sha256-" + hash(css) + "'")
    .replace('</body>', () => '<script>' + js + '</script>\n</body>');
  if (/<script\b[^>]*\bsrc=|<link\b[^>]*\bhref=/.test(html) || !html.includes('<script>'))
    throw Error('The HTML template has changed. Check the offline build.');
  return html;
}
const source = {};
for (const file of ['index.html','ui.js','engine.js','style.css']) {
  source[file] = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
}
const html = bundle(source, text => createHash('sha256').update(text).digest('base64'));
fs.mkdirSync('dist', {recursive:true});
fs.writeFileSync('dist/index.html',html);
console.log('Standalone build written to dist/index.html');
