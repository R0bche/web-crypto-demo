'use strict';

const $ = id => document.getElementById(id);
const subtle = window.crypto?.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

const toHex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const short = (s, n = 48) => s.length > n ? s.slice(0, n) + '…' : s;
const randInt = max => crypto.getRandomValues(new Uint32Array(1))[0] % max;
const fmt = n => n.toLocaleString('de-DE');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const c = s => `<code>${esc(s)}</code>`;

function setOut(el, text, state) {
  el.textContent = text;
  el.classList.remove('good', 'bad');
  if (state) el.classList.add(state);
}

// Schritte enthalten HTML – Nutzereingaben deshalb nur über esc() bzw. c() einsetzen
function explain(id, title, steps, conclusion = '', extra = '') {
  $(id).innerHTML = `<h4>${title}</h4><ol>${steps.map(s => `<li>${s}</li>`).join('')}</ol>${extra}`
    + (conclusion ? `<p class="conclusion">${conclusion}</p>` : '');
}

/* ---------- Fortschritt ---------- */
const TASKS = ['random', 'hash', 'aes', 'sign', 'ecdh', 'quiz'];
const done = new Set(JSON.parse(localStorage.getItem('tasks') || '[]'));

function renderProgress() {
  $('doneCount').textContent = `${done.size}/${TASKS.length}`;
  document.querySelectorAll('#segments i').forEach((s, i) => s.classList.toggle('on', i < done.size));
  done.forEach(t => document.querySelector(`[data-m="${t}"]`)?.classList.add('done'));
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 3000);
}
function complete(task) {
  if (done.has(task)) return;
  done.add(task);
  localStorage.setItem('tasks', JSON.stringify([...done]));
  renderProgress();
  toast(done.size === TASKS.length ? 'Alle Aufgaben gelöst. Glückwunsch!' : `Aufgabe gelöst (${done.size}/${TASKS.length})`);
}
renderProgress();

/* ---------- Navigation ---------- */
const navLinks = document.querySelectorAll('.nav a');
const spy = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    navLinks.forEach(l => {
      const active = l.hash === '#' + e.target.id;
      l.classList.toggle('active', active);
      const nav = l.parentElement;
      if (active && nav.scrollWidth > nav.clientWidth) {
        nav.scrollTo({ left: l.offsetLeft - (nav.clientWidth - l.offsetWidth) / 2, behavior: 'smooth' });
      }
    });
  });
}, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('section[id]').forEach(s => spy.observe(s));

/* ---------- Unterstützung ---------- */
if (window.isSecureContext && subtle) {
  $('support').textContent = 'Web Crypto API verfügbar – sicherer Kontext erkannt';
  $('support').classList.add('ok');
} else {
  $('support').textContent = 'Kein sicherer Kontext – bitte über HTTPS oder localhost öffnen';
  $('support').classList.add('no');
}

/* ---------- 00 Grundlagen ---------- */
$('keyInspect').addEventListener('click', async () => {
  const key = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const info = { type: key.type, extractable: key.extractable, algorithm: key.algorithm, usages: key.usages };
  let exportResult;
  try {
    await subtle.exportKey('raw', key);
    exportResult = 'erfolgreich';
  } catch (e) {
    exportResult = `${e.name}: ${e.message}`;
  }
  setOut($('keyOut'), `CryptoKey ${JSON.stringify(info, null, 2)}\n\nexportKey('raw', key)\n→ ${exportResult}`);
  explain('basicsLog', 'Was ist gerade passiert?', [
    `${c("generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])")} wurde aufgerufen. Der Browser erzeugt intern 256 zufällige Bits.`,
    'Zurück kommt kein Byte-Array, sondern ein <b>CryptoKey</b>-Objekt. Es beschreibt den Schlüssel (Typ, Algorithmus, erlaubte Verwendungen), enthält aber keine sichtbaren Schlüsseldaten.',
    `Weil ${c('extractable')} auf ${c('false')} gesetzt wurde, scheitert ${c('exportKey()')} mit einem Fehler.`,
    `Der Schlüssel kann trotzdem benutzt werden – aber nur für ${c('encrypt')} und ${c('decrypt')}, wie in ${c('usages')} festgelegt.`,
  ], 'Selbst ein eingeschleustes Skript (XSS) könnte diesen Schlüssel nicht stehlen, sondern höchstens benutzen, solange die Seite geöffnet ist. Ein CryptoKey lässt sich sogar in IndexedDB speichern, ohne dass sein Inhalt jemals sichtbar wird.');
});

/* ---------- 01 Zufall ---------- */
function renderBars(title, counts, total) {
  const max = Math.max(...counts);
  return `<div><h4>${title}</h4>${counts.map((n, i) =>
    `<div class="bar-row"><span>${i + 1}</span><div class="bar" style="width:${(n / max) * 100}%"></div><span>${(n / total * 100).toFixed(1)} %</span></div>`
  ).join('')}</div>`;
}
$('rollBtn').addEventListener('click', () => {
  const n = 6000;
  const a = Array(6).fill(0), b = Array(6).fill(0);
  const rnd = crypto.getRandomValues(new Uint32Array(n));
  for (let i = 0; i < n; i++) {
    a[rnd[i] % 6]++;
    b[Math.floor(Math.random() * 6)]++;
  }
  $('bars').innerHTML = renderBars('getRandomValues', a, n) + renderBars('Math.random', b, n);
  explain('randomLog', 'Was ist gerade passiert?', [
    `${c('crypto.getRandomValues(new Uint32Array(6000))')} hat in einem einzigen Aufruf 6000 Zufallszahlen zwischen 0 und 4.294.967.295 geliefert.`,
    `Jede Zahl wurde mit ${c('% 6')} auf eine Augenzahl von 1 bis 6 abgebildet.`,
    `Zum Vergleich wurde 6000-mal ${c('Math.floor(Math.random() * 6)')} aufgerufen.`,
    'Erwartet sind je ca. 16,7 % pro Augenzahl. Beide Generatoren liegen nah daran.',
  ], 'Fazit: Man sieht keinen Unterschied. Der entscheidende Unterschied ist die Vorhersagbarkeit – und die lässt sich nicht an einer Statistik ablesen.');
});

$('pwLen').addEventListener('input', e => $('pwLenVal').textContent = e.target.value);
function generatePassword() {
  const sets = ['a–z'];
  let cs = 'abcdefghijklmnopqrstuvwxyz';
  if ($('pwUp').checked) { cs += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; sets.push('A–Z'); }
  if ($('pwNum').checked) { cs += '0123456789'; sets.push('0–9'); }
  if ($('pwSym').checked) { cs += '!#$%&*+-=?@^_~'; sets.push('Sonderzeichen'); }
  const len = Number($('pwLen').value);
  // Rejection Sampling vermeidet Modulo-Bias
  const limit = 256 - (256 % cs.length);
  let pw = '', drawn = 0, rejected = 0;
  while (pw.length < len) {
    for (const b of crypto.getRandomValues(new Uint8Array(len * 2))) {
      if (pw.length >= len) break;
      drawn++;
      if (b < limit) pw += cs[b % cs.length]; else rejected++;
    }
  }
  $('pwOut').textContent = pw;
  const perChar = Math.log2(cs.length);
  const bits = Math.round(len * perChar);
  $('pwMeter').style.width = Math.min(100, bits / 128 * 100) + '%';
  $('pwMeter').style.background = bits < 50 ? 'var(--danger)' : bits < 80 ? '#f29400' : 'var(--success)';
  const years = Math.pow(2, bits) / 1e10 / 31536000;
  const time = years < 1 ? 'unter einem Jahr' : `ca. ${years.toExponential(1).replace('.', ',')} Jahre`;
  $('pwInfo').textContent = `Entropie: ca. ${bits} Bit · Brute Force bei 10 Mrd. Versuchen pro Sekunde: ${time}`;

  explain('randomLog', 'Was ist gerade passiert?', [
    `Zeichenvorrat festgelegt: ${sets.join(', ')} – insgesamt <b>${cs.length} Zeichen</b>.`,
    `${c(`crypto.getRandomValues(new Uint8Array(${len * 2}))`)} liefert zufällige Bytes mit Werten von 0 bis 255.`,
    cs.length === 256 || 256 % cs.length === 0
      ? 'Jedes Byte wird per Modulo auf ein Zeichen abgebildet.'
      : `<b>Rejection Sampling:</b> Bytes ab ${limit} werden verworfen (diesmal ${rejected} von ${drawn}). Sonst kämen die ersten ${256 % cs.length} Zeichen des Vorrats häufiger vor als die anderen (Modulo-Bias).`,
    `Jedes verbleibende Byte wird mit ${c(`byte % ${cs.length}`)} auf ein Zeichen abgebildet.`,
    `Entropie: ${len} Zeichen × log₂(${cs.length}) = ${len} × ${perChar.toFixed(2).replace('.', ',')} ≈ <b>${bits} Bit</b>. Ein Angreifer müsste im Schnitt 2<sup>${bits - 1}</sup> Passwörter durchprobieren.`,
  ], bits >= 80 ? 'Dieses Passwort ist stark genug für die Aufgabe.' : 'Unter 80 Bit: Erhöhe die Länge oder den Zeichenvorrat.');
  return bits;
}
$('pwBtn').addEventListener('click', () => {
  if (generatePassword() >= 80) complete('random');
});
$('uuidBtn').addEventListener('click', () => {
  const u = crypto.randomUUID();
  $('uuidOut').innerHTML = `${u.slice(0, 14)}<mark>${u[14]}</mark>${u.slice(15, 19)}<mark>${u[19]}</mark>${u.slice(20)}`;
  explain('randomLog', 'Was ist gerade passiert?', [
    `${c('crypto.randomUUID()')} hat 16 zufällige Bytes (128 Bit) aus demselben sicheren Generator erzeugt.`,
    'Sechs Bits werden fest gesetzt: Die markierte <b>4</b> kennzeichnet die Version (4 = zufallsbasiert), die zweite Markierung die Variante (immer 8, 9, a oder b).',
    'Die übrigen <b>122 Bit</b> sind zufällig und als 36 Zeichen mit Bindestrichen formatiert.',
  ], 'Man müsste rund 85 Jahre lang jede Sekunde eine Milliarde UUIDs erzeugen, um mit 50 % Wahrscheinlichkeit auf eine einzige Dopplung zu stoßen.');
});

/* ---------- 02 Hashing ---------- */
const hash = (alg, text) => subtle.digest(alg, enc.encode(text));

async function updateHash() {
  const alg = $('hashAlg').value;
  const textA = $('hashA').value, textB = $('hashB').value;
  const [a, b] = await Promise.all([hash(alg, textA), hash(alg, textB)]);
  $('hashOutA').textContent = 'A  ' + toHex(a);
  $('hashOutB').textContent = 'B  ' + toHex(b);
  const ua = new Uint8Array(a), ub = new Uint8Array(b);
  const total = ua.length * 8;
  let diff = 0, html = '';
  for (let i = 0; i < total; i++) {
    const shift = 7 - (i & 7);
    const differs = ((ua[i >> 3] >> shift) & 1) !== ((ub[i >> 3] >> shift) & 1);
    if (differs) diff++;
    html += `<span${differs ? ' class="diff"' : ''}></span>`;
  }
  $('bitgrid').innerHTML = html;
  $('bitDiff').textContent = `${diff} von ${total}`;
  const pct = (diff / total * 100).toFixed(1).replace('.', ',');
  $('bitPct').textContent = pct;

  const bytesA = enc.encode(textA);
  explain('hashLog', 'Was ist gerade passiert?', [
    `${c('TextEncoder')} wandelt Eingabe A in UTF-8-Bytes um: ${esc(short(JSON.stringify(textA), 30))} → ${bytesA.length} Byte (${c(short(toHex(bytesA), 30))}). Umlaute und Emojis belegen dabei mehrere Bytes.`,
    `${c(`crypto.subtle.digest('${alg}', bytes)`)} liefert ein Promise. Es wird zu einem ArrayBuffer mit <b>${ua.length} Byte = ${total} Bit</b> aufgelöst – egal wie lang die Eingabe ist.`,
    'Dasselbe passiert mit Eingabe B. Beide Ergebnisse werden zur Anzeige in Hex umgewandelt (2 Zeichen pro Byte).',
    textA === textB
      ? 'Beide Eingaben sind identisch, also sind auch die Hashes identisch: Hashfunktionen sind deterministisch.'
      : `Bitweiser Vergleich: <b>${diff} von ${total} Bits</b> (${pct} %) unterscheiden sich. Ideal sind 50 % – jedes Bit kippt mit einer Wahrscheinlichkeit von ½.`,
  ]);
}
['hashA', 'hashB'].forEach(id => $(id).addEventListener('input', updateHash));
$('hashAlg').addEventListener('change', updateHash);

$('difficulty').addEventListener('input', e => $('diffLbl').textContent = '0'.repeat(e.target.value));
$('mineBtn').addEventListener('click', async () => {
  const btn = $('mineBtn');
  btn.disabled = true;
  const zeros = Number($('difficulty').value);
  const prefix = '0'.repeat(zeros);
  const base = $('hashA').value;
  const t0 = performance.now();
  for (let nonce = 0; ; nonce++) {
    const h = toHex(await hash('SHA-256', base + nonce));
    if (nonce % 200 === 0) setOut($('mineOut'), `Nonce ${nonce}\n${h}`);
    if (h.startsWith(prefix)) {
      const s = (performance.now() - t0) / 1000;
      setOut($('mineOut'), `Gefunden nach ${fmt(nonce + 1)} Versuchen in ${s.toFixed(2).replace('.', ',')} s\nSHA-256("${base}${nonce}")\n= ${h}`, 'good');
      explain('hashLog', 'Was ist beim Mining passiert?', [
        `Ziel: Der Hash soll mit ${zeros} Null${zeros > 1 ? 'en' : ''} beginnen. Jede Hex-Stelle hat 16 mögliche Werte, also ist die Chance pro Versuch 1 zu 16<sup>${zeros}</sup> = 1 zu ${fmt(16 ** zeros)}.`,
        `Für Nonce = 0, 1, 2, … wurde jeweils ${c(`SHA-256("${short(base, 20)}" + Nonce)`)} berechnet und geprüft.`,
        `Nach <b>${fmt(nonce + 1)} Versuchen</b> war ein passender Hash dabei (erwartet: ca. ${fmt(16 ** zeros)}). Das entspricht ca. ${fmt(Math.round((nonce + 1) / Math.max(s, 0.001)))} Hashes pro Sekunde.`,
        `Die Lösung zu <b>prüfen</b> kostet dagegen nur eine einzige Hash-Berechnung.`,
      ], 'Finden ist teuer, Prüfen ist billig: Diese Asymmetrie nutzt Bitcoin, um das Fälschen der Blockchain unwirtschaftlich zu machen. Dort ist die Schwierigkeit so hoch, dass weltweit Spezialhardware rechnet.');
      if (zeros >= 2) complete('hash');
      break;
    }
  }
  btn.disabled = false;
});

/* ---------- 03 AES-GCM ---------- */
async function deriveAesKey(password, salt, iterations = 100000) {
  const base = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptText(password, text, iterations) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const t0 = performance.now();
  const key = await deriveAesKey(password, salt, iterations);
  const kdfMs = performance.now() - t0;
  const data = enc.encode(text);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const out = new Uint8Array(28 + ct.length);
  out.set(salt);
  out.set(iv, 16);
  out.set(ct, 28);
  return { b64: toB64(out), salt, iv, ct, plainLen: data.length, kdfMs };
}
async function decryptText(password, b64, iterations) {
  const all = fromB64(b64);
  const key = await deriveAesKey(password, all.slice(0, 16), iterations);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) }, key, all.slice(28));
  return dec.decode(pt);
}
function byteStrip(ctLen) {
  return `<div class="strip">
    <span class="s-salt" style="flex:16">Salt · 16 B</span>
    <span class="s-iv" style="flex:12">IV · 12 B</span>
    <span class="s-ct" style="flex:${Math.max(ctLen - 16, 1)}">Ciphertext · ${ctLen - 16} B</span>
    <span class="s-tag" style="flex:16">Tag · 16 B</span>
  </div>`;
}

$('encBtn').addEventListener('click', async () => {
  const r = await encryptText($('aesPw').value, $('aesPlain').value);
  $('aesCipher').value = r.b64;
  setOut($('aesOut'), 'Verschlüsselt. Klicke erneut auf „Verschlüsseln“: Der Geheimtext sieht jedes Mal anders aus.');
  explain('aesLog', 'Was ist beim Verschlüsseln passiert?', [
    `Zufälliges <b>Salt</b> erzeugt (16 Byte): ${c(toHex(r.salt))}`,
    `${c('importKey')} macht das Passwort für die API nutzbar, ${c('deriveKey')} leitet daraus mit <b>PBKDF2</b> (100.000 Runden HMAC-SHA-256) einen 256-Bit-AES-Schlüssel ab. Dauer: ${Math.round(r.kdfMs)} ms – so lange braucht auch ein Angreifer für jeden einzelnen Rateversuch.`,
    `Zufälligen <b>IV</b> erzeugt (12 Byte): ${c(toHex(r.iv))}`,
    `${c("encrypt({ name: 'AES-GCM', iv }, key, data)")} verschlüsselt ${r.plainLen} Byte Klartext zu ${r.plainLen} Byte Geheimtext und hängt einen <b>16 Byte Authentication Tag</b> an.`,
    'Salt und IV sind nicht geheim. Sie werden vor den Geheimtext gesetzt und alles zusammen als Base64 ausgegeben, damit der Empfänger entschlüsseln kann:',
  ], 'Geheim bleiben muss nur das Passwort. Alles andere darf ein Angreifer sehen.', byteStrip(r.ct.length));
});

$('decBtn').addEventListener('click', async () => {
  const b64 = $('aesCipher').value.trim();
  if (!b64) return setOut($('aesOut'), 'Bitte zuerst einen Text verschlüsseln.', 'bad');
  const steps = [
    'Base64 wird dekodiert und zerlegt: Byte 0–15 = Salt, Byte 16–27 = IV, Rest = Geheimtext + Tag.',
    'Aus dem eingegebenen Passwort und dem mitgelieferten Salt wird erneut per PBKDF2 ein Schlüssel abgeleitet. Gleiches Passwort ergibt denselben Schlüssel.',
    `${c('decrypt()')} berechnet den Authentication Tag neu und vergleicht ihn mit dem mitgelieferten Tag.`,
  ];
  try {
    const pt = await decryptText($('aesPw').value, b64);
    setOut($('aesOut'), 'Entschlüsselt: ' + pt, 'good');
    explain('aesLog', 'Was ist beim Entschlüsseln passiert?', [...steps,
      'Die Tags stimmen überein: Schlüssel richtig, Daten unverändert. Erst jetzt wird der Klartext freigegeben.']);
  } catch (e) {
    setOut($('aesOut'), `Entschlüsselung abgelehnt (${e.name}).`, 'bad');
    explain('aesLog', 'Warum ist das Entschlüsseln gescheitert?', [...steps,
      `Die Tags stimmen <b>nicht</b> überein. ${c('decrypt()')} wirft einen ${c(e.name)} und gibt kein einziges Byte Klartext heraus.`],
    'Mögliche Ursachen: falsches Passwort (also ein anderer Schlüssel) oder veränderte Daten. AES-GCM unterscheidet beides bewusst nicht – ein Angreifer soll so wenig wie möglich erfahren.');
  }
});
$('tamperBtn').addEventListener('click', () => {
  try {
    const all = fromB64($('aesCipher').value.trim());
    if (all.length <= 28) throw new Error('empty');
    const pos = 28 + randInt(all.length - 28);
    const before = all[pos];
    all[pos] ^= 1;
    $('aesCipher').value = toB64(all);
    setOut($('aesOut'), 'Ein einzelnes Bit im Geheimtext wurde umgedreht. Jetzt erneut entschlüsseln.');
    explain('aesLog', 'Was ist bei der Manipulation passiert?', [
      `Byte Nr. ${pos} wurde verändert: ${c('0x' + before.toString(16).padStart(2, '0'))} → ${c('0x' + all[pos].toString(16).padStart(2, '0'))}. Nur das niedrigste Bit ist gekippt.`,
      'So könnte ein Angreifer eine abgefangene Nachricht auf dem Weg verändern, ohne den Schlüssel zu kennen.',
      'Ohne Authentifizierung (z. B. bei AES-CTR) würde genau das entsprechende Bit im Klartext kippen – ein Angreifer könnte etwa „10 €“ gezielt in „11 €“ ändern.',
    ], 'Klicke auf „Entschlüsseln“: AES-GCM erkennt die Änderung am Tag und lehnt ab.');
  } catch {
    setOut($('aesOut'), 'Bitte zuerst einen Text verschlüsseln.', 'bad');
  }
});

// Wenige Iterationen, damit der Brute-Force-Angriff live vorführbar bleibt
const VAULT_ITER = 1000;
let vault = null;
async function initVault() {
  const pin = String(randInt(1000)).padStart(3, '0');
  vault = (await encryptText(pin, 'Tresor geöffnet. Der Inhalt war mit AES-GCM geschützt – aber nur durch eine schwache PIN.', VAULT_ITER)).b64;
  $('vaultCipher').textContent = vault;
}
async function tryPin(pin) {
  try { return await decryptText(pin, vault, VAULT_ITER); } catch { return null; }
}
$('vaultTry').addEventListener('click', async () => {
  const pin = $('vaultGuess').value.padStart(3, '0');
  const r = await tryPin(pin);
  if (r) { setOut($('vaultOut'), `PIN ${pin} ist richtig.\n${r}`, 'good'); complete('aes'); }
  else setOut($('vaultOut'), `PIN ${pin} ist falsch – der Authentication Tag passt nicht, AES-GCM verweigert die Entschlüsselung.`, 'bad');
});
$('vaultGuess').addEventListener('keydown', e => { if (e.key === 'Enter') $('vaultTry').click(); });
$('vaultBrute').addEventListener('click', async () => {
  $('vaultBrute').disabled = true;
  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) {
    const pin = String(i).padStart(3, '0');
    if (i % 10 === 0) setOut($('vaultOut'), `Teste PIN ${pin} …`);
    const r = await tryPin(pin);
    if (r) {
      const s = (performance.now() - t0) / 1000;
      const perSec = (i + 1) / Math.max(s, 0.001);
      const years = Math.pow(62, 12) / (perSec / 100) / 31536000;
      setOut($('vaultOut'), `PIN ${pin} nach ${i + 1} Versuchen in ${s.toFixed(1).replace('.', ',')} s gefunden.\n${r}`, 'good');
      explain('aesLog', 'Was ist beim Brute-Force-Angriff passiert?', [
        'Für jede PIN von 000 bis 999 wurde per PBKDF2 ein Schlüssel abgeleitet und die Entschlüsselung versucht.',
        `Bei falscher PIN wirft ${c('decrypt()')} einen Fehler. Der Angreifer erkennt also sofort, ob er richtig liegt.`,
        `Nach <b>${i + 1} Versuchen</b> war die PIN gefunden – ca. ${fmt(Math.round(perSec))} Versuche pro Sekunde.`,
        `Für die Demo wurden nur 1.000 statt 100.000 PBKDF2-Runden verwendet. Mit 100.000 Runden wäre jeder Versuch etwa 100-mal langsamer – bei nur 1.000 möglichen PINs aber trotzdem in wenigen Minuten erledigt.`,
        `Ein zufälliges 12-stelliges Passwort aus a–z, A–Z und 0–9 hat dagegen 62<sup>12</sup> ≈ 3,2 · 10<sup>21</sup> Möglichkeiten. Bei 100.000 Runden wären das ca. ${years.toExponential(1).replace('.', ',')} Jahre.`,
      ], 'Der Algorithmus war nie das Problem. Eine Verschlüsselung ist nur so stark wie ihr schwächstes Glied – hier die PIN.');
      complete('aes');
      break;
    }
  }
  $('vaultBrute').disabled = false;
});

/* ---------- 04 ECDSA ---------- */
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN_ALG = { name: 'ECDSA', hash: 'SHA-256' };
let signKeys = null, lastSig = null, lastSignedHash = null;

$('genSignKey').addEventListener('click', async () => {
  signKeys = await subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  lastSig = null;
  const jwk = await subtle.exportKey('jwk', signKeys.publicKey);
  setOut($('pubKeyOut'), `Öffentlicher Schlüssel (JWK, P-256)\nx: ${jwk.x}\ny: ${jwk.y}`);
  explain('signLog', 'Was ist gerade passiert?', [
    `${c("generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])")} liefert ein <b>CryptoKeyPair</b> mit zwei Schlüsseln.`,
    `<b>privateKey</b>: eine geheime Zufallszahl d (32 Byte). Erlaubte Verwendung: nur ${c('sign')}.`,
    `<b>publicKey</b>: der Punkt Q = d · G auf der Kurve P-256, beschrieben durch die Koordinaten x und y (je 32 Byte). Erlaubte Verwendung: nur ${c('verify')}.`,
    `Der öffentliche Schlüssel wurde mit ${c("exportKey('jwk', …)")} im JSON-Web-Key-Format exportiert. So könnte man ihn z. B. an einen Server senden oder veröffentlichen.`,
  ], 'Aus Q lässt sich d nicht zurückrechnen. Deshalb darf der öffentliche Schlüssel wirklich öffentlich sein.');
});
$('signBtn').addEventListener('click', async () => {
  if (!signKeys) return setOut($('sigOut'), 'Bitte zuerst ein Schlüsselpaar erzeugen.', 'bad');
  const data = enc.encode($('signMsg').value);
  lastSig = await subtle.sign(SIGN_ALG, signKeys.privateKey, data);
  lastSignedHash = toHex(await subtle.digest('SHA-256', data));
  setOut($('sigOut'), 'Signatur (64 Byte)\n' + toHex(lastSig));
  $('verifyMsg').value = $('signMsg').value;
  setOut($('verifyOut'), '–');
  const sigHex = toHex(lastSig);
  explain('signLog', 'Was ist beim Signieren passiert?', [
    `Die Nachricht wird in Bytes umgewandelt und mit SHA-256 gehasht: ${c(lastSignedHash)}`,
    `${c('sign()')} kombiniert diesen Hash mit dem <b>privaten Schlüssel</b> und einer frischen Zufallszahl k.`,
    `Ergebnis sind zwei Zahlen: r = ${c(short(sigHex.slice(0, 64), 24))} und s = ${c(short(sigHex.slice(64), 24))} (je 32 Byte).`,
    'Die Nachricht wird zusammen mit der Signatur an den Empfänger geschickt – unverschlüsselt.',
  ], 'Klicke noch einmal auf „Signieren“: Wegen der Zufallszahl k entsteht jedes Mal eine andere Signatur – und trotzdem ist jede gültig.');
});
$('verifyBtn').addEventListener('click', async () => {
  if (!lastSig) return setOut($('verifyOut'), 'Bitte zuerst eine Nachricht signieren.', 'bad');
  const data = enc.encode($('verifyMsg').value);
  const ok = await subtle.verify(SIGN_ALG, signKeys.publicKey, lastSig, data);
  const recvHash = toHex(await subtle.digest('SHA-256', data));
  setOut($('verifyOut'), ok ? 'Signatur gültig – Nachricht unverändert' : 'Signatur ungültig – Nachricht wurde verändert', ok ? 'good' : 'bad');
  explain('signLog', 'Was ist beim Prüfen passiert?', [
    `Der Empfänger hasht die angekommene Nachricht: ${c(recvHash)}`,
    `Zum Vergleich der Hash der signierten Nachricht: ${c(lastSignedHash)}`,
    `${c('verify()')} prüft mit dem <b>öffentlichen Schlüssel</b>, ob die Signatur (r, s) zu diesem Hash passt.`,
    ok ? `Die Hashes sind gleich und die Signatur passt: ${c('true')}.`
       : `Die Hashes unterscheiden sich, also passt die Signatur nicht mehr: ${c('false')}.`,
  ], ok ? 'Der Empfänger weiß jetzt: Die Nachricht stammt vom Besitzer des privaten Schlüssels und wurde nicht verändert.'
        : 'Schon ein verändertes Zeichen ändert den Hash komplett (Lawineneffekt). Ohne den privaten Schlüssel kann niemand eine passende neue Signatur erzeugen.');
});

async function forgeryRound() {
  const alice = await subtle.generateKey(ECDSA, false, ['sign', 'verify']);
  const mallory = await subtle.generateKey(ECDSA, false, ['sign', 'verify']);
  const real = 'Alice: Ich zahle Bob 20 € für die Nachhilfe.';
  const fake = 'Alice: Ich zahle Mallory 500 €.';
  const realSig = await subtle.sign(SIGN_ALG, alice.privateKey, enc.encode(real));
  const msgs = [
    { text: real, sig: realSig, reason: 'Echt: Die Signatur wurde mit Alice\' privatem Schlüssel über genau diesen Text erstellt.' },
    { text: 'Alice: Ich zahle Bob 2000 € für die Nachhilfe.', sig: realSig, reason: 'Gefälscht: Mallory hat den Betrag geändert und die echte Signatur übernommen. Diese gehört aber zum Originaltext – der Hash passt nicht mehr.' },
    { text: fake, sig: await subtle.sign(SIGN_ALG, mallory.privateKey, enc.encode(fake)), reason: 'Gefälscht: Mallory hat mit ihrem eigenen privaten Schlüssel signiert. Die Signatur ist für sich korrekt, passt aber nicht zu Alice\' öffentlichem Schlüssel.' },
  ];
  for (let i = msgs.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [msgs[i], msgs[j]] = [msgs[j], msgs[i]];
  }
  const list = $('forgeryList');
  list.innerHTML = '';
  msgs.forEach(m => {
    const row = document.createElement('div');
    row.className = 'msg';
    const info = document.createElement('div');
    const text = document.createElement('b');
    text.textContent = m.text;
    const sig = document.createElement('small');
    sig.textContent = 'Signatur: ' + short(toHex(m.sig));
    info.append(text, document.createElement('br'), sig);
    const btn = document.createElement('button');
    btn.className = 'btn secondary';
    btn.textContent = 'Prüfen';
    btn.addEventListener('click', async () => {
      const ok = await subtle.verify(SIGN_ALG, alice.publicKey, m.sig, enc.encode(m.text));
      row.classList.add(ok ? 'good' : 'bad');
      btn.textContent = ok ? 'Echt' : 'Fälschung';
      btn.disabled = true;
      const reason = document.createElement('span');
      reason.className = 'reason';
      reason.textContent = m.reason;
      info.append(reason);
      if (ok) complete('sign');
    });
    row.append(info, btn);
    list.append(row);
  });
}
$('forgeryNew').addEventListener('click', forgeryRound);

/* ---------- 05 ECDH ---------- */
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
let aliceKp = null, bobKp = null, aliceShared = null, bobShared = null, lastMsg = null;

async function showPub(kp, el) {
  const raw = await subtle.exportKey('raw', kp.publicKey);
  setOut(el, `Öffentlich (65 Byte):\n${short(toHex(raw))}\nPrivat: bleibt im Browser, nicht exportierbar`);
}
function resetShared() {
  aliceShared = bobShared = lastMsg = null;
  setOut($('aliceSecret'), 'Gemeinsamer Schlüssel bei Alice: –');
  setOut($('bobSecret'), 'Gemeinsamer Schlüssel bei Bob: –');
}
$('aliceGen').addEventListener('click', async () => {
  aliceKp = await subtle.generateKey(ECDH, false, ['deriveKey']);
  resetShared();
  showPub(aliceKp, $('aliceKey'));
});
$('bobGen').addEventListener('click', async () => {
  bobKp = await subtle.generateKey(ECDH, false, ['deriveKey']);
  resetShared();
  showPub(bobKp, $('bobKey'));
});
// extractable = true nur, damit die Demo den Schlüssel anzeigen kann
const deriveShared = (priv, pub) => subtle.deriveKey(
  { name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

$('exchangeBtn').addEventListener('click', async () => {
  if (!aliceKp || !bobKp) return toast('Bitte zuerst für Alice und Bob Schlüssel erzeugen.');
  const [aPub, bPub] = await Promise.all([
    subtle.exportKey('raw', aliceKp.publicKey),
    subtle.exportKey('raw', bobKp.publicKey),
  ]);
  setOut($('eveLog'), `Abgefangen:\nA → B  ${short(toHex(aPub), 32)}\nB → A  ${short(toHex(bPub), 32)}`);
  aliceShared = await deriveShared(aliceKp.privateKey, bobKp.publicKey);
  bobShared = await deriveShared(bobKp.privateKey, aliceKp.publicKey);
  const [a, b] = await Promise.all([subtle.exportKey('raw', aliceShared), subtle.exportKey('raw', bobShared)]);
  const same = toHex(a) === toHex(b);
  setOut($('aliceSecret'), 'Gemeinsamer Schlüssel bei Alice:\n' + toHex(a), same ? 'good' : 'bad');
  setOut($('bobSecret'), 'Gemeinsamer Schlüssel bei Bob:\n' + toHex(b), same ? 'good' : 'bad');
  explain('ecdhLog', 'Was ist beim Austausch passiert?', [
    `Alice schickt ihren <b>öffentlichen</b> Schlüssel A = a · G an Bob (65 Byte: ${c('04')} + x + y). Eve liest mit.`,
    'Bob schickt seinen öffentlichen Schlüssel B = b · G an Alice. Eve liest wieder mit.',
    `Alice ruft ${c('deriveKey({ name: \'ECDH\', public: B }, a, …)')} auf und berechnet a · B = a · b · G.`,
    `Bob ruft ${c('deriveKey({ name: \'ECDH\', public: A }, b, …)')} auf und berechnet b · A = b · a · G – <b>denselben Punkt</b>.`,
    `Aus diesem Punkt wird direkt ein 256-Bit-Schlüssel für AES-GCM. Beide Ergebnisse oben sind ${same ? 'identisch' : 'verschieden'}.`,
  ], 'Der gemeinsame Schlüssel wurde nie übertragen. Eve kennt nur A und B – das sind im Farbbeispiel Orange und Grün.');
});
$('ecdhSend').addEventListener('click', async () => {
  if (!aliceShared) return toast('Bitte zuerst die öffentlichen Schlüssel austauschen.');
  const text = $('ecdhMsg').value;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, aliceShared, enc.encode(text));
  lastMsg = { iv, ct };
  $('eveLog').textContent += `\n\nNachricht abgefangen:\nIV ${toHex(iv)}\n${short(toB64(ct), 32)}`;
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv }, bobShared, ct);
  setOut($('ecdhOut'), 'Bob entschlüsselt: ' + dec.decode(pt), 'good');
  explain('ecdhLog', 'Was ist beim Senden passiert?', [
    `Alice erzeugt einen zufälligen IV (${c(toHex(iv))}) und verschlüsselt ${c(text)} mit dem gemeinsamen Schlüssel per AES-GCM (wie in Kapitel 03).`,
    `Über das Netz gehen nur der IV und der Geheimtext (${ct.byteLength} Byte). Genau das sieht Eve.`,
    'Bob hat denselben Schlüssel selbst berechnet. Er entschlüsselt mit dem IV und erhält den Klartext.',
    'Eve besitzt jetzt A, B, den IV und den Geheimtext – aber weder a noch b. Ohne einen privaten Schlüssel kann sie a · b · G nicht berechnen.',
  ], 'Probiere den Button „Eve versucht zu entschlüsseln“ aus.');
  complete('ecdh');
});
$('eveTry').addEventListener('click', async () => {
  if (!lastMsg) return toast('Alice muss zuerst eine Nachricht senden.');
  const eve = await subtle.generateKey(ECDH, false, ['deriveKey']);
  const guess = await deriveShared(eve.privateKey, aliceKp.publicKey);
  const [guessHex, realHex] = (await Promise.all([subtle.exportKey('raw', guess), subtle.exportKey('raw', aliceShared)])).map(toHex);
  let result;
  try {
    await subtle.decrypt({ name: 'AES-GCM', iv: lastMsg.iv }, guess, lastMsg.ct);
    result = 'erfolgreich';
  } catch (e) {
    result = e.name;
  }
  $('eveLog').textContent += `\n\nEntschlüsselung versucht → ${result}`;
  explain('ecdhLog', 'Was ist bei Eves Angriff passiert?', [
    'Eve erzeugt ein eigenes Schlüsselpaar mit dem privaten Schlüssel e.',
    `Sie kombiniert e mit Alice' öffentlichem Schlüssel: e · A = e · a · G. Ergebnis: ${c(short(guessHex, 24))}`,
    `Der richtige Schlüssel wäre a · b · G: ${c(short(realHex, 24))} – ein völlig anderer Wert.`,
    `${c('decrypt()')} schlägt fehl (${c(result)}), weil der Authentication Tag nicht passt.`,
  ], 'Um den richtigen Schlüssel zu bekommen, müsste Eve a aus A = a · G berechnen. Das ist das „diskrete Logarithmusproblem“ auf elliptischen Kurven. Bei P-256 sind dafür rund 2¹²⁸ Rechenschritte nötig – mit heutiger Technik nicht machbar.');
});

/* ---------- 06 Quiz ---------- */
const QUIZ = [
  { q: 'Welche Methode liefert kryptografisch sichere Zufallszahlen?', o: ['Math.random()', 'crypto.getRandomValues()', 'Date.now()', 'crypto.subtle.random()'], a: 1,
    e: 'getRandomValues() nutzt den Zufallsgenerator des Betriebssystems. Math.random() ist vorhersagbar, und crypto.subtle.random() gibt es nicht.' },
  { q: 'Was geben die Methoden von crypto.subtle zurück?', o: ['Strings', 'Promises', 'Callbacks', 'Generatoren'], a: 1,
    e: 'Alle SubtleCrypto-Methoden sind asynchron und liefern Promises, damit rechenintensive Operationen die Oberfläche nicht blockieren.' },
  { q: 'Unter welcher Bedingung ist crypto.subtle verfügbar?', o: ['Immer', 'Nur mit aktivierten Cookies', 'Nur in sicheren Kontexten (HTTPS, localhost)', 'Nur in Chromium-Browsern'], a: 2,
    e: 'Ohne HTTPS könnte ein Angreifer im Netzwerk den JavaScript-Code austauschen. Deshalb ist crypto.subtle auf unsicheren Seiten undefined.' },
  { q: 'Was bewirkt der Lawineneffekt bei Hashfunktionen?', o: ['Eine kleine Änderung der Eingabe verändert den Hash komplett', 'Der Hash wird mit jeder Eingabe länger', 'Hashes lassen sich umkehren', 'Gleiche Eingaben ergeben verschiedene Hashes'], a: 0,
    e: 'Schon ein geändertes Bit lässt im Schnitt die Hälfte aller Hash-Bits kippen. Ähnliche Eingaben ergeben daher keine ähnlichen Hashes.' },
  { q: 'Was passiert bei AES-GCM, wenn der Geheimtext manipuliert wurde?', o: ['Es entsteht leicht veränderter Klartext', 'decrypt() wirft einen Fehler', 'Nichts', 'Der Schlüssel wird gelöscht'], a: 1,
    e: 'Der Authentication Tag passt nicht mehr. decrypt() wirft einen OperationError und gibt keinen Klartext heraus.' },
  { q: 'Wozu dient PBKDF2?', o: ['Aus einem Passwort einen Schlüssel ableiten', 'Daten komprimieren', 'Nachrichten signieren', 'Zufallszahlen erzeugen'], a: 0,
    e: 'PBKDF2 macht aus Passwort und Salt einen Schlüssel. Die vielen Runden verlangsamen Rateangriffe gezielt.' },
  { q: 'Womit wird eine ECDSA-Signatur geprüft?', o: ['Mit dem privaten Schlüssel', 'Mit einem Passwort', 'Mit dem öffentlichen Schlüssel', 'Nur mit dem Hashwert'], a: 2,
    e: 'Signiert wird mit dem privaten, geprüft mit dem öffentlichen Schlüssel. So kann jeder prüfen, aber nur der Besitzer signieren.' },
  { q: 'Warum kann Eve beim ECDH-Austausch die Nachricht nicht lesen?', o: ['Die öffentlichen Schlüssel werden verschlüsselt übertragen', 'Ihr fehlt der private Schlüssel von Alice oder Bob', 'Der Browser blockiert sie', 'Die Nachricht wird gar nicht übertragen'], a: 1,
    e: 'Die öffentlichen Schlüssel sind für alle sichtbar. Den gemeinsamen Schlüssel kann aber nur berechnen, wer mindestens einen der beiden privaten Schlüssel besitzt.' },
];
function renderQuiz() {
  let correct = 0, answered = 0;
  const box = $('quizBox');
  box.innerHTML = '';
  QUIZ.forEach((item, qi) => {
    const wrap = document.createElement('div');
    wrap.className = 'quiz-q';
    const h = document.createElement('h3');
    h.textContent = `${qi + 1}. ${item.q}`;
    const opts = document.createElement('div');
    opts.className = 'opts';
    item.o.forEach((opt, oi) => {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = opt;
      b.addEventListener('click', () => {
        const all = opts.querySelectorAll('button');
        all.forEach(x => x.disabled = true);
        all[item.a].classList.add('right');
        if (oi === item.a) correct++; else b.classList.add('wrong');
        const exp = document.createElement('p');
        exp.className = 'quiz-exp';
        exp.textContent = item.e;
        wrap.append(exp);
        if (++answered === QUIZ.length) showResult();
      });
      opts.append(b);
    });
    wrap.append(h, opts);
    box.append(wrap);
  });

  function showResult() {
    const res = document.createElement('div');
    res.className = 'quiz-result';
    const out = document.createElement('div');
    out.className = 'output big';
    const perfect = correct === QUIZ.length;
    setOut(out, `${correct} von ${QUIZ.length} Fragen richtig beantwortet.`, perfect ? 'good' : 'bad');
    const again = document.createElement('button');
    again.className = 'btn secondary';
    again.textContent = 'Quiz wiederholen';
    again.addEventListener('click', renderQuiz);
    res.append(out, again);
    box.append(res);
    if (perfect) complete('quiz');
  }
}

/* ---------- Start ---------- */
if (subtle) {
  updateHash();
  forgeryRound();
  initVault();
}
renderQuiz();
