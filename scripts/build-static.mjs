import { mkdir, copyFile, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { versionPublicAssets, versionModuleAsset } from './version-public-assets.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Lista explícita de conteúdo público: nunca copiar o repositório inteiro.
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const outputName = 'dist-municipal';
const output = path.join(root, outputName);
const staticTraining = process.argv.includes('--treinamento-estatico');
const training = staticTraining || process.argv.includes('--treinamento');
const trainingCnesOrigin = 'https://sgfsbetim.vercel.app';
const trainingUrl = process.env.SGFS_TRAINING_SUPABASE_URL ?? '';
if (trainingUrl && !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(trainingUrl)) {
  throw Error('Use o endereço HTTPS de um projeto Supabase configurado para treinamento.');
}
const trainingKey = process.env.SGFS_TRAINING_PUBLIC_KEY ?? '';
if (Boolean(trainingUrl) !== Boolean(trainingKey)) throw Error('Configure juntos a URL e a chave publicável de treinamento.');
if (training && (staticTraining || process.env.VERCEL_ENV === 'production') && !trainingUrl) {
  throw Error('Configure o Supabase de treinamento antes de publicar no domínio principal.');
}
const offline = process.argv.includes('--without-backend') || (training && !trainingUrl);
const publicKey = offline ? '' : training ? process.env.SGFS_TRAINING_PUBLIC_KEY ?? '' : process.env.SGFS_MUNICIPAL_PUBLIC_KEY ?? '';
const sdkFile = path.join(root, 'assets/vendor/supabase.min.js');
function isPublishableKey(key) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return false;
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role === 'anon'; }
  catch { return false; }
}
if (!offline && !isPublishableKey(publicKey)) {
  throw Error('Configure ' + (training ? 'SGFS_TRAINING_PUBLIC_KEY' : 'SGFS_MUNICIPAL_PUBLIC_KEY') + ' com a chave pública do ambiente.');
}
if (trainingKey && !isPublishableKey(trainingKey)) throw Error('Use a chave publicável do Supabase de treinamento.');
const sdk = await readFile(sdkFile);
const productionSite = training
  ? new URL(process.env.SGFS_PRODUCTION_SITE_URL || 'http://tecnologia/SGF/')
  : null;
if (productionSite && (!['http:', 'https:'].includes(productionSite.protocol)
    || productionSite.username || productionSite.password || productionSite.search || productionSite.hash
    || !productionSite.pathname.endsWith('/'))) {
  throw Error('SGFS_PRODUCTION_SITE_URL deve ser HTTP(S), com barra final.');
}
if (productionSite) productionSite.hash = 'sgfs-producao';
const clientConfig = [
  ['SGFS_PUBLIC_KEY', publicKey],
  ['SGFS_TRAINING_SUPABASE_URL', offline ? '' : trainingUrl],
  ['SGFS_TRAINING_PUBLIC_KEY', offline ? '' : trainingKey],
  ['SGFS_PUBLIC_DEPLOYMENT', training],
  ['SGFS_DISCOVER_GATEWAY', training],
  ['SGFS_TRAINING_CNES_ORIGIN', training ? trainingCnesOrigin : ''],
  ['SGFS_PRODUCTION_SITE_URL', productionSite?.href || ''],
].map(([key, value]) => 'globalThis.' + key + ' = ' + JSON.stringify(value) + ';\n').join('');
if(path.dirname(output)!==root||path.basename(output)!==outputName)throw Error('Saída fora do projeto.');
await rm(output,{recursive:true,force:true});
await mkdir(path.join(output, 'assets'), { recursive: true });
for (const name of ['logo.png']) {
  await copyFile(path.join(root, name), path.join(output, name));
}
let html = (await readFile(path.join(root, 'index.html'), 'utf8')).replace(/\r\n/g, '\n');
if (training) html = html.replace('https://*.supabase.co;', 'https://*.supabase.co ' + trainingCnesOrigin + ';');
const moduleCache = new Map();
async function readPublicAsset(file) {
  if (file === 'assets/vendor/supabase.min.js') return sdk;
  const bytes = await readFile(path.join(root, file));
  return file.startsWith('assets/vendor/') ? bytes.toString('utf8').replace(/\r\n/g, '\n') : bytes;
}
const publicAsset=name=>versionModuleAsset(name,readPublicAsset,moduleCache);
await writeFile(path.join(output,'index.html'),await versionPublicAssets(html,publicAsset), 'utf8');
await writeFile(path.join(output,'assets','sgfs-config.js'), clientConfig, 'utf8');
// These modules are exercised by compatibility tests but are no longer loaded by index.html.
const legacyUi = new Set(['rh-manual-ui.js', 'cnes-import-ui.js', 'rh-bond-ui.js']);
for (const entry of await readdir(path.join(root, 'assets'), { withFileTypes: true })) {
  if (entry.isFile() && !legacyUi.has(entry.name) && /\.(css|m?js)$/.test(entry.name)) {
    await writeFile(path.join(output, 'assets', entry.name),await publicAsset('assets/'+entry.name));
  }
}
await mkdir(path.join(output,'assets','vendor'),{recursive:true});
for(const name of ['pdf.mjs','pdf.worker.mjs','pdfjs-LICENSE','exceljs.min.js','exceljs-LICENSE','jspdf.umd.min.js','jspdf-LICENSE','jspdf.plugin.autotable.min.js','jspdf-autotable-LICENSE','supabase-LICENSE'])await writeFile(path.join(output,'assets','vendor',name),await readPublicAsset('assets/vendor/'+name));
await writeFile(path.join(output,'assets','vendor','supabase.min.js'), sdk);
console.log('Site estático gerado em ' + outputName + '; documentos, SQL e funções não são publicados.');
