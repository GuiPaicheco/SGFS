import { mkdir, copyFile, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { versionPublicAssets, versionModuleAsset } from './version-public-assets.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Lista explícita de conteúdo público: nunca copiar o repositório inteiro.
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const outputName = 'dist-municipal';
const output = path.join(root, outputName);
const training = process.argv.includes('--treinamento');
const trainingUrl = training ? process.env.SGFS_TRAINING_SUPABASE_URL ?? '' : '';
if (trainingUrl && (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(trainingUrl)
    || trainingUrl === 'https://ijhvbzomakbbxverqfqh.supabase.co')) {
  throw Error('Use o endereço HTTPS de um projeto Supabase dedicado ao treinamento.');
}
const trainingSite = training ? '' : process.env.SGFS_TRAINING_SITE_URL ?? '';
if (trainingSite && new URL(trainingSite).href !== 'https://sgfsbetim.vercel.app/') {
  throw Error('SGFS_TRAINING_SITE_URL deve apontar para https://sgfsbetim.vercel.app/.');
}
const offline = process.argv.includes('--without-backend') || (training && !trainingUrl);
const publicKey = offline ? '' : training ? process.env.SGFS_TRAINING_PUBLIC_KEY ?? '' : process.env.SGFS_MUNICIPAL_PUBLIC_KEY ?? '';
const sdkFile = process.env.SGFS_BROWSER_SDK_FILE || path.join(root, 'assets/vendor/supabase.min.js');
function isPublishableKey(key) {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return true;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) return false;
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role === 'anon'; }
  catch { return false; }
}
if (!offline && !isPublishableKey(publicKey)) {
  throw Error('Configure ' + (training ? 'SGFS_TRAINING_PUBLIC_KEY' : 'SGFS_MUNICIPAL_PUBLIC_KEY') + ' com a chave pública do ambiente.');
}
const sdk = await readFile(sdkFile);
const clientConfig = [
  ['SGFS_PUBLIC_KEY', publicKey],
  ['SGFS_TRAINING_SUPABASE_URL', offline ? '' : trainingUrl],
  ['SGFS_TRAINING_SITE_URL', trainingSite ? new URL(trainingSite).href : ''],
].map(([key, value]) => 'globalThis.' + key + ' = ' + JSON.stringify(value) + ';\n').join('');
if(path.dirname(output)!==root||path.basename(output)!==outputName)throw Error('Saída fora do projeto.');
await rm(output,{recursive:true,force:true});
await mkdir(path.join(output, 'assets'), { recursive: true });
for (const name of ['logo.png']) {
  await copyFile(path.join(root, name), path.join(output, name));
}
const productionSite = training
  ? new URL(process.env.SGFS_PRODUCTION_SITE_URL || 'http://tecnologia/SGF/')
  : null;
if (productionSite && (!['http:', 'https:'].includes(productionSite.protocol)
    || productionSite.username || productionSite.password || productionSite.search || productionSite.hash
    || !productionSite.pathname.endsWith('/'))) {
  throw Error('SGFS_PRODUCTION_SITE_URL deve ser HTTP(S), com barra final.');
}
if (productionSite) productionSite.hash = 'sgfs-producao';
const escapeAttribute = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
const environmentSwitch = training || trainingSite
  ? '<nav class="environment-switch" aria-label="Escolher ambiente">' + (training
    ? '<a href="' + escapeAttribute(productionSite.href) + '">Produção</a><span aria-current="page">Ambiente de Treinamento</span>'
    : '<a href="#sgfs-producao" id="sgfs-force-production" aria-current="page">Produção</a><a href="' + escapeAttribute(trainingSite) + '">Ambiente de Treinamento</a>')
    + '</nav>'
  : '';
const environmentNotice = training
  ? '<aside class="environment-notice" aria-label="Aviso de ambiente"><strong>Ambiente de Treinamento.</strong> Use apenas dados fictícios. Os registros feitos aqui não têm validade oficial e não são sincronizados com a Prefeitura.</aside>'
  : '<aside class="environment-notice environment-official" aria-label="Aviso de ambiente"><strong>Ambiente oficial do SGFS.</strong></aside>';
const allowedConnection = trainingUrl && !offline ? trainingUrl : trainingSite ? new URL(trainingSite).origin : '';
const html = (await readFile(path.join(root, 'index.html'), 'utf8')).replace(/\r\n/g, '\n')
  .replace("connect-src 'self'", "connect-src 'self'" + (allowedConnection ? ' ' + allowedConnection : ''))
  .replace('<!-- sgfs-environment-notice -->', environmentNotice)
  .replace('<!-- sgfs-environment-switch -->', environmentSwitch);
if (trainingUrl && !offline) await writeFile(path.join(output, 'treinamento.txt'), 'SGFS_TREINAMENTO');
const moduleCache = new Map();
async function readPublicAsset(file) {
  if (file === 'assets/sgfs-config.js') return clientConfig;
  if (file === 'assets/vendor/supabase.min.js') return sdk;
  return readFile(path.join(root, file));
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
for(const name of ['pdf.mjs','pdf.worker.mjs','pdfjs-LICENSE','exceljs.min.js','exceljs-LICENSE','jspdf.umd.min.js','jspdf-LICENSE','jspdf.plugin.autotable.min.js','jspdf-autotable-LICENSE','supabase-LICENSE'])await copyFile(path.join(root,'assets','vendor',name),path.join(output,'assets','vendor',name));
await writeFile(path.join(output,'assets','vendor','supabase.min.js'), sdk);
console.log('Site estático gerado em ' + outputName + '; documentos, SQL e funções não são publicados.');
