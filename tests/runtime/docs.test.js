'use strict';
// Documentos y codigo en la pagina completa: archivo, dictado por voz, descargas, tarea, codigo y diagramas.
const { openPage, makeReporter, sleep, waitFor } = require('../helpers/harness');
const { startFakeAnthropic } = require('../helpers/fake-anthropic');

const r = makeReporter('runtime/docs');
const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();

function tools(p) {
  const saved = [];
  p.w.URL.createObjectURL = (b) => { saved.push(b); return 'blob:x'; };
  p.w.URL.revokeObjectURL = () => {};
  p.w.HTMLAnchorElement.prototype.click = function () { saved.at(-1).fileName = this.download; };
  const key = (k) => p.d.querySelector('[data-key="' + k + '"]');
  return {
    saved, key,
    click: async (k) => { await waitFor(() => key(k)); key(k).click(); await sleep(60); },
    write: async (k, v) => { await waitFor(() => key(k)); key(k).value = v; key(k).dispatchEvent(new p.w.Event('input')); },
    say: (re, ms = 3000) => waitFor(() => re.test(p.say()), ms),
    esc: () => p.d.dispatchEvent(new p.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  };
}

(async () => {
  let p = await openPage({ preset: { 'last-report': today } });
  let t = tools(p);
  const docs = () => p.byId('docs-body').textContent;

  // ---- Archivo ----
  p.byId('btn-docs').click();
  await waitFor(() => p.d.querySelector('#doc-file'));
  const drop = (name, text) => {
    const input = p.d.querySelector('#doc-file');
    const f = new p.w.File([text], name);
    f.text = async () => text;
    Object.defineProperty(input, 'files', { value: [f], configurable: true });
    input.dispatchEvent(new p.w.Event('change'));
  };
  drop('virus.exe', 'x');
  r.ok('archivo no admitido: lo explica', await waitFor(() => /Solo puedo leer PDF/.test(docs())));
  drop('redes.txt', 'La capa de red mueve paquetes entre redes distintas. El router pertenece a la capa de red. Ayer comí ceviche.');
  r.ok('lee un archivo de texto', await waitFor(() => /redes\.txt/.test(docs()) && t.key('doc-sum')), docs());
  t.esc();
  p.type('resume el documento');
  r.ok('«resume el documento» lo resume', await t.say(/aquí tienes el resumen/) && await waitFor(() => /capa de red mueve.*Hecho sin IA/s.test(docs())), p.say());
  [...p.d.querySelectorAll('#docs-body button')].find((b) => /Pasar a mi/.test(b.textContent)).click();
  r.ok('el resumen pasa al editor', await waitFor(() => t.key('doc-text') && /^# Resumen de redes\.txt\n/.test(t.key('doc-text').value)));

  // ---- Editor y descargas ----
  await t.click('doc-new');
  r.ok('«Nuevo» vacia y se puede deshacer', t.key('doc-text').value === '' && t.key('doc-undo'));
  p.type('guarda el documento en pdf');
  r.ok('documento vacio: no descarga nada', await t.say(/está vacío/) && !t.saved.length);
  await t.write('doc-title', 'Mi <b>ensayo</b>');
  await t.write('doc-text', '# Uno\nHola mundo');
  p.type('descárgalo en word');
  r.ok('descarga Word', await waitFor(() => t.saved.length === 1) && t.saved[0].fileName === 'Mi-b-ensayo-b.docx' && t.saved[0].size > 1500, t.saved[0] && t.saved[0].fileName);
  p.type('descárgalo en pdf');
  r.ok('descarga PDF', await waitFor(() => t.saved.length === 2) && t.saved[1].type === 'application/pdf' && (await t.say(/1 página/)), p.say());
  await t.click('doc-correct');
  r.ok('corregir sin IA: aviso y el texto queda igual', await waitFor(() => p.d.querySelector('#docs-body .error-text')) && t.key('doc-text').value === '# Uno\nHola mundo');

  // ---- Dictado por voz ----
  await t.click('doc-new');
  t.esc();
  p.type('quiero dictar un documento titulado Prueba de redes');
  r.ok('el dictado abre el editor y enciende el microfono', await t.say(/Te escucho/) && await waitFor(() => p.activeRecognizer()) && await waitFor(() => t.key('doc-title') && t.key('doc-title').value === 'Prueba de redes'), p.say());
  const hear = async (text) => { await waitFor(() => p.activeRecognizer()); p.synth.endAll(); await sleep(700); await waitFor(() => p.activeRecognizer()); p.activeRecognizer().hear(text); await sleep(80); };
  await hear('la red crece punto y aparte');
  await hear('abre el diagnóstico');
  r.ok('lo dictado se escribe y no se ejecuta como orden', t.key('doc-text').value === 'La red crece.\nAbre el diagnóstico' && p.byId('panel-docs').hidden === false, JSON.stringify(t.key('doc-text').value));
  await hear('borra eso');
  r.ok('«borra eso» quita solo lo ultimo', t.key('doc-text').value === 'La red crece.\n', JSON.stringify(t.key('doc-text').value));
  await hear('termina el dictado');
  r.ok('«termina el dictado» para y cuenta', await t.say(/3 palabras/) && t.key('doc-dictate').getAttribute('aria-pressed') === 'false', p.say());
  r.ok('el borrador queda guardado', JSON.parse(p.w.localStorage.getItem('jony:doc-draft')).text === 'La red crece.\n');
  t.esc();

  // ---- Tarea ----
  p.type('ayúdame con un trabajo de la universidad sobre energía solar');
  r.ok('tarea sin IA: estructura lista en el editor con formato ULEAM', await t.say(/estructura con preguntas guía/) && await waitFor(() => t.key('doc-format') && t.key('doc-format').value === 'uleam' && /# Introducción/.test(t.key('doc-text').value) && t.key('doc-title').value === 'energía solar'), p.say());
  await t.click('doc-undo');
  r.ok('deshacer devuelve lo anterior', t.key('doc-text').value === 'La red crece.\n');
  t.esc();

  // ---- Codigo ----
  p.type('modo programador');
  r.ok('modo programador', await t.say(/Modo programador/) && await waitFor(() => t.key('code-text')));
  await t.write('code-text', 'function a() {\n  if (x = 1) { return "<img src=x onerror=1>"; }\n');
  t.esc();
  p.type('busca errores en mi código');
  r.ok('busca errores sin IA: revision rapida', await t.say(/revisión rápida encontró/) && /Línea 1:.*nunca se cierra/.test(p.byId('code-body').textContent) && /Línea 2:.*asigna/.test(p.byId('code-body').textContent), p.say());
  t.esc();

  // ---- Diagramas ----
  p.type('haz un diagrama de flujo de pedir datos, validar, luego guardar');
  r.ok('diagrama dictado sin IA', await t.say(/sin IA con los pasos/) && await waitFor(() => p.d.querySelector('.diagram svg')) && p.d.querySelectorAll('.diagram text').length >= 5, p.say());
  await t.click('dia-svg');
  r.ok('descarga el SVG', t.saved.at(-1).type === 'image/svg+xml' && /\.svg$/.test(t.saved.at(-1).fileName));
  await t.write('dia-text', 'solo uno');
  await t.click('dia-draw');
  r.ok('pasos insuficientes: aviso', /al menos dos pasos/.test(p.byId('code-body').textContent));
  r.ok('sin errores en la pagina', p.errors.length === 0, p.errors.join());
  await p.close();

  // ---- Con IA ----
  const fake = await startFakeAnthropic();
  fake.reply = 'Suma dos números.\n- Recibe a y b\n```python\nreturn <b>a</b> + b\n```';
  p = await openPage({ preset: { 'last-report': today }, ai: { apiKey: 'sk-ant-test-key-1234567890', baseUrl: fake.url, model: 'm', maxTokens: 300, timeoutMs: 3000 } });
  t = tools(p);
  p.byId('btn-code').click();
  await t.write('code-text', 'def s(a, b):\n    return a + b');
  await t.click('code-explain');
  r.ok('explicacion con bloque de codigo, sin crear HTML', await waitFor(() => p.d.querySelector('.code-block code')) && p.d.querySelector('.code-block code').textContent === 'return <b>a</b> + b' && !p.d.querySelector('#code-body b'));
  t.esc();
  fake.reply = 'Hola, mundo.';
  p.type('abre mi borrador');
  await t.write('doc-text', 'ola mundo');
  await t.click('doc-correct');
  r.ok('corregir con IA y poder deshacer', await waitFor(() => t.key('doc-text').value === 'Hola, mundo.') && t.key('doc-undo'));
  r.ok('sin errores con IA', p.errors.length === 0, p.errors.join());
  await p.close();
  await fake.close();
  r.finish();
})().catch((e) => { console.error(e); process.exit(1); });
