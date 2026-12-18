// E3. Audio visualizzazione
//
// Audio: "Euclidean rhythm with RHYTHM PHASING 5 hits over 13 beats (Macedonia authentic aksak)"
// Autore: da indicare
// Fonte: https://youtu.be/qBCfixxf_xI?si=35IopdBpRjxa6Pc6
// Licenza: da indicare (deve essere pubblico dominio o Creative Commons)
//
// Visualizzazione:
// - bassi (20-180 Hz) -> picchi ritmici che fanno cambiare la composizione
//   (posizione, rotazione, scala e colore di alcune forme);
// - medi (180-2600 Hz) -> rotazione e inclinazione lenta delle forme;
// - alti (2600-12000 Hz) -> spessore delle linee e presenza dei piccoli segni;
// - volume -> intensità del movimento e del respiro delle forme;
// - assenza di colpi per alcuni secondi -> le forme galleggiano lentamente.
//
// p5.js 2.3.3 + p5.sound.js 0.4

// ----------------------------------
// PARAMETRI
// ----------------------------------

const FILE_AUDIO = "ritmo.mp3";

const LARGHEZZA_SCENA = 800;
const ALTEZZA_SCENA = 600;
const MARGINE_SCENA = 40;

const BANDE_FFT = 1024;

const SOGLIA_PICCO_BASSI = 0.08;
const DISTANZA_MINIMA_PICCO = 10;
const SECONDI_SENZA_COLPI = 2.2;
const VELOCITA_CAMBIO = 0.12;
const VELOCITA_GALLEGGIAMENTO = 0.006;
const AMPIEZZA_GALLEGGIAMENTO = 10;
const AMPIEZZA_MOVIMENTO_LINEE = 100;
const VELOCITA_MOVIMENTO_LINEE = 0.055;
const DENSITA_PIXEL_MASSIMA = 2;

// tavolozza ispirata a Kandinsky
const COLORI = {
  sfondo: [244, 239, 228],
  nero: [24, 22, 20],
  avorio: [248, 244, 235],
  rosso: [214, 61, 46],
  giallo: [235, 196, 52],
  blu: [47, 78, 156],
  ocra: [214, 160, 74]
};

const PALETTE_FORME = [
  COLORI.rosso,
  COLORI.giallo,
  COLORI.blu,
  COLORI.nero,
  COLORI.avorio,
  COLORI.ocra
];

// ----------------------------------
// STATO
// ----------------------------------

let brano;
let fft;
let analisiVolume;

let pronto = false;
let erroreAudio = "";

let bassi = 0;
let medi = 0;
let alti = 0;
let volume = 0;

let mediaBassi = 0;
let ultimoPicco = -999;
let frameUltimoColpo = -999;

let fase = 0;
let scalaScena = 1;

let forme = [];

let lineaUnoX = 0;
let lineaUnoY = 0;
let lineaDueX = 0;
let lineaDueY = 0;
let targetLineaUnoX = 0;
let targetLineaUnoY = 0;
let targetLineaDueX = 0;
let targetLineaDueY = 0;

// ----------------------------------
// SETUP
// ----------------------------------

async function setup() {
  createCanvas(windowWidth, windowHeight);

  const densitaPixel = min(DENSITA_PIXEL_MASSIMA, window.devicePixelRatio || 1);
  pixelDensity(densitaPixel);
  frameRate(60);

  aggiornaScalaScena();
  creaComposizione();

  try {
    if (typeof loadSound !== "function" || typeof p5.FFT !== "function") {
      throw new Error("p5.sound 0.4 non caricato");
    }

    brano = await loadSound(FILE_AUDIO);

    fft = new p5.FFT(BANDE_FFT);
    fft.analyzer.normalRange = false; // analyze() restituisce decibel

    analisiVolume = new p5.Amplitude();
    analisiVolume.smooth(0.8);

    // senza connect() le analisi restano a zero
    brano.connect(fft);
    brano.connect(analisiVolume);

    brano.loop(); // prepara la ripetizione, non avvia

    pronto = true;
  } catch (e) {
    erroreAudio = String(e.message || e);
    console.error("ERRORE AUDIO:", e);
  }
}

// ----------------------------------
// SCALA
// ----------------------------------

function aggiornaScalaScena() {
  scalaScena = min(
    1,
    (width - MARGINE_SCENA * 2) / LARGHEZZA_SCENA,
    (height - MARGINE_SCENA * 2) / ALTEZZA_SCENA
  );

  scalaScena = max(0.2, scalaScena);
}

// ----------------------------------
// COMPOSIZIONE
// ----------------------------------

function creaComposizione() {
  randomSeed(13);
  noiseSeed(13);

  forme = [];

  // cerchi grandi
  aggiungiForma("cerchio", -220, -120, 180, 180, COLORI.avorio, true, 0, 0);
  aggiungiForma("cerchio", 40, -200, 110, 110, COLORI.blu, true, 0, 0.2);
  aggiungiForma("cerchio", -80, 40, 70, 70, COLORI.giallo, true, 0, 0.4);

  // cerchio rosso a destra
  aggiungiForma("cerchio", 210, -120, 120, 120, COLORI.rosso, true, 0, 1.1);

  // triangolo giallo
  aggiungiForma("triangolo", 70, 90, 220, 180, COLORI.giallo, true, 0, 0.7);

  // rettangoli sottili
  aggiungiForma("rettangolo", -40, -170, 260, 18, COLORI.nero, true, 0, 0.3);
  aggiungiForma("rettangolo", 250, 140, 28, 190, COLORI.blu, true, 0, 1.5);

  // arco
  aggiungiForma("arco", -220, 120, 240, 240, COLORI.nero, false, 3, 2.1);

  // linee lunghe
  aggiungiForma("linea", -320, -40, 320, 120, COLORI.nero, false, 2.5, 0.2);
  aggiungiForma("linea", -260, 220, 280, -240, COLORI.nero, false, 1.6, 0.8);
  aggiungiForma("linea", 80, -260, 80, 260, COLORI.nero, false, 1.2, 1.6);

  // piccoli segni
  for (let i = 0; i < 18; i++) {
    let x = random(-360, 360);
    let y = random(-250, 250);

    // evita l'angolo in basso a sinistra dove sta il testo
    if (x < -260 && y > 180) {
      x += 140;
      y -= 80;
    }

    const tipo = i % 3 === 0 ? "punto" : "linea";
    const coloreSegno = i % 4 === 0 ? COLORI.rosso : COLORI.nero;

    if (tipo === "punto") {
      aggiungiForma("punto", x, y, random(6, 12), random(6, 12), coloreSegno, true, 0, i * 0.1);
    } else {
      const dx = random(-50, 50);
      const dy = random(-50, 50);
      aggiungiForma("linea", x, y, x + dx, y + dy, coloreSegno, false, 1.2, i * 0.1);
    }
  }

  // quadratino
  aggiungiForma("rettangolo", -300, -220, 40, 40, COLORI.rosso, true, 0, 2.5);

  // forme aggiuntive per riempire la scena
  aggiungiForma("cerchio", 300, 210, 140, 140, COLORI.giallo, true, 0, 1.8);
  aggiungiForma("cerchio", -320, 40, 90, 90, COLORI.ocra, true, 0, 2.2);

  aggiungiForma("triangolo", -120, 210, 180, 150, COLORI.blu, false, 2, 1.4);
  aggiungiForma("rettangolo", 120, -40, 180, 26, COLORI.rosso, true, 0, 0.9);

  aggiungiForma("linea", -380, -260, 360, -260, COLORI.nero, false, 1.5, 0.5);
  aggiungiForma("linea", -340, -100, -120, 260, COLORI.nero, false, 1.2, 1.9);
  aggiungiForma("linea", 320, -220, 120, 260, COLORI.nero, false, 1.2, 2.0);

  aggiungiForma("arco", 260, -40, 180, 180, COLORI.rosso, false, 2.5, 2.4);
  aggiungiForma("punto", -60, 40, 8, 8, COLORI.rosso, true, 0, 0.2);
  aggiungiForma("punto", 140, -170, 12, 12, COLORI.blu, true, 0, 0.3);

  // elementi aggiuntivi
  aggiungiForma("cerchio", 330, -190, 48, 48, COLORI.avorio, true, 0, 2.7);
  aggiungiForma("cerchio", -150, -260, 34, 34, COLORI.rosso, true, 0, 2.9);
  aggiungiForma("triangolo", 290, 30, 70, 62, COLORI.blu, true, 0, 3.1);
  aggiungiForma("rettangolo", -330, 180, 70, 14, COLORI.giallo, true, 0, 3.3);
  aggiungiForma("rettangolo", 20, 230, 120, 12, COLORI.nero, true, 0, 3.5);
  aggiungiForma("arco", -60, -230, 110, 110, COLORI.ocra, false, 2, 3.7);
  aggiungiForma("punto", -350, 250, 14, 14, COLORI.rosso, true, 0, 3.9);
  aggiungiForma("punto", 350, 250, 10, 10, COLORI.nero, true, 0, 4.1);
  aggiungiForma("linea", -180, 260, -100, 210, COLORI.blu, false, 2.2, 4.3);
  aggiungiForma("linea", 180, 260, 250, 180, COLORI.rosso, false, 1.8, 4.5);
}

function aggiungiForma(tipo, x, y, w, h, coloreBase, pieno, spessore, seme) {
  const forma = {
    tipo: tipo,
    x: x,
    y: y,
    w: w,
    h: h,
    rotazione: random(-0.2, 0.2),
    colore: coloreBase.slice(),
    pieno: pieno,
    spessore: spessore,
    seme: seme,

    // bersagli verso cui la forma si muove dopo un colpo
    targetX: x,
    targetY: y,
    targetW: w,
    targetH: h,
    targetRotazione: random(-0.2, 0.2),
    targetColore: coloreBase.slice(),

    // posizione "di base" per il galleggiamento
    baseX: x,
    baseY: y,
    baseRotazione: random(-0.2, 0.2)
  };

  forme.push(forma);
}

// ----------------------------------
// DRAW
// ----------------------------------

function draw() {
  background(COLORI.sfondo[0], COLORI.sfondo[1], COLORI.sfondo[2]);

  translate(width / 2, height / 2); // origine al centro del canvas

  const inRiproduzione = pronto && brano.isPlaying();

  if (inRiproduzione) {
    const spettro = fft.analyze();

    bassi = lerp(bassi, energia(spettro, 20, 180), 0.2);
    medi = lerp(medi, energia(spettro, 180, 2600), 0.15);
    alti = lerp(alti, energia(spettro, 2600, 12000), 0.16);

    volume = lerp(
      volume,
      constrain(analisiVolume.getLevel() * 5, 0, 1),
      0.18
    );

    if (rilevaPicco(bassi)) {
      frameUltimoColpo = frameCount;
      cambiaComposizione();
    }
  } else {
    bassi = lerp(bassi, 0, 0.05);
    medi = lerp(medi, 0, 0.05);
    alti = lerp(alti, 0, 0.05);
    volume = lerp(volume, 0, 0.05);
  }

  fase += 0.01 + volume * 0.01;

  aggiornaForme(inRiproduzione);

  push();
  scale(scalaScena);
  disegnaForme();
  pop();
}

// ----------------------------------
// AUDIO
// ----------------------------------

function livello(decibel) {
  return map(decibel, -100, -30, 0, 1, true);
}

function energia(spettro, frequenzaMin, frequenzaMax) {
  const nyquist = getAudioContext().sampleRate / 2;

  const primo = constrain(
    floor(frequenzaMin / nyquist * spettro.length),
    0,
    spettro.length - 1
  );

  const ultimo = constrain(
    ceil(frequenzaMax / nyquist * spettro.length),
    primo,
    spettro.length - 1
  );

  let somma = 0;

  for (let i = primo; i <= ultimo; i++) {
    somma += livello(spettro[i]);
  }

  return somma / (ultimo - primo + 1);
}

function rilevaPicco(valore) {
  const sopraMedia = valore > mediaBassi + SOGLIA_PICCO_BASSI;
  const distante = frameCount - ultimoPicco > DISTANZA_MINIMA_PICCO;
  const picco = sopraMedia && distante;

  if (picco) {
    ultimoPicco = frameCount;
    mediaBassi = valore;
  }

  mediaBassi = lerp(mediaBassi, valore, 0.03);

  return picco;
}

// ----------------------------------
// CAMBIO COMPOSIZIONE
// ----------------------------------

function cambiaComposizione() {
  // a ogni colpo cambiano solo alcune forme, così la composizione resta leggibile
  const quante = floor(random(4, 9));

  for (let n = 0; n < quante; n++) {
    const indice = floor(random(forme.length));
    const f = forme[indice];

    cambiaForma(f);
  }

  targetLineaUnoX = random(-AMPIEZZA_MOVIMENTO_LINEE, AMPIEZZA_MOVIMENTO_LINEE);
  targetLineaUnoY = random(-AMPIEZZA_MOVIMENTO_LINEE * 0.6, AMPIEZZA_MOVIMENTO_LINEE * 0.6);
  targetLineaDueX = random(-AMPIEZZA_MOVIMENTO_LINEE, AMPIEZZA_MOVIMENTO_LINEE);
  targetLineaDueY = random(-AMPIEZZA_MOVIMENTO_LINEE * 0.6, AMPIEZZA_MOVIMENTO_LINEE * 0.6);
}

function cambiaForma(f) {
  const ampiezza = 70 + volume * 90;

  let nuovoX = constrain(f.baseX + random(-ampiezza, ampiezza), -360, 360);
  let nuovoY = constrain(f.baseY + random(-ampiezza, ampiezza), -260, 260);
  let nuovaRotazione = f.baseRotazione + random(-0.8, 0.8);
  let nuovoW = f.w;
  let nuovoH = f.h;

  if (f.tipo === "linea") {
    const dx = (f.w - f.x) * random(0.7, 1.3);
    const dy = (f.h - f.y) * random(0.7, 1.3);
    nuovoW = nuovoX + dx;
    nuovoH = nuovoY + dy;
  } else if (f.tipo === "cerchio" || f.tipo === "punto" || f.tipo === "arco") {
    const diametro = constrain(f.w * random(0.75, 1.35), 8, 340);
    nuovoW = diametro;
    nuovoH = diametro;
  } else {
    nuovoW = constrain(f.w * random(0.75, 1.35), 8, 340);
    nuovoH = constrain(f.h * random(0.75, 1.35), 8, 320);
  }

  // i cerchi non devono sovrapporsi
  if (f.tipo === "cerchio") {
    let trovato = false;

    for (let tentativo = 0; tentativo < 12; tentativo++) {
      if (!cerchiSiSovrappongono(f, nuovoX, nuovoY, nuovoW)) {
        trovato = true;
        break;
      }

      nuovoX = constrain(f.baseX + random(-ampiezza, ampiezza), -360, 360);
      nuovoY = constrain(f.baseY + random(-ampiezza, ampiezza), -260, 260);
    }

    if (!trovato) {
      return;
    }
  }

  f.targetX = nuovoX;
  f.targetY = nuovoY;
  f.targetRotazione = nuovaRotazione;
  f.targetW = nuovoW;
  f.targetH = nuovoH;

  // il colore cambia a volte, non a ogni colpo
  if (random() < 0.45) {
    f.targetColore = random(PALETTE_FORME).slice();
  }

  // dopo un cambiamento la nuova posizione diventa la base del galleggiamento
  f.baseX = lerp(f.baseX, f.targetX, 0.35);
  f.baseY = lerp(f.baseY, f.targetY, 0.35);
  f.baseRotazione = lerp(f.baseRotazione, f.targetRotazione, 0.35);
}

function cerchiSiSovrappongono(forma, x, y, diametro) {
  const raggio = diametro / 2;

  for (let i = 0; i < forme.length; i++) {
    const altra = forme[i];

    if (altra === forma) continue;
    if (altra.tipo !== "cerchio") continue;

    const dx = x - altra.targetX;
    const dy = y - altra.targetY;
    const distanza = sqrt(dx * dx + dy * dy);
    const distanzaMinima = raggio + altra.targetW / 2 + 18;

    if (distanza < distanzaMinima) {
      return true;
    }
  }

  return false;
}

// ----------------------------------
// AGGIORNAMENTO FORME
// ----------------------------------

function aggiornaForme(inRiproduzione) {
  const secondiDaColpo = (frameCount - frameUltimoColpo) / 60;
  const galleggia = inRiproduzione && secondiDaColpo > SECONDI_SENZA_COLPI;

  lineaUnoX = lerp(lineaUnoX, targetLineaUnoX, VELOCITA_MOVIMENTO_LINEE);
  lineaUnoY = lerp(lineaUnoY, targetLineaUnoY, VELOCITA_MOVIMENTO_LINEE);
  lineaDueX = lerp(lineaDueX, targetLineaDueX, VELOCITA_MOVIMENTO_LINEE);
  lineaDueY = lerp(lineaDueY, targetLineaDueY, VELOCITA_MOVIMENTO_LINEE);

  for (let i = 0; i < forme.length; i++) {
    const f = forme[i];

    // movimento verso il bersaglio deciso dall'ultimo colpo
    f.x = lerp(f.x, f.targetX, VELOCITA_CAMBIO);
    f.y = lerp(f.y, f.targetY, VELOCITA_CAMBIO);
    f.w = lerp(f.w, f.targetW, VELOCITA_CAMBIO);
    f.h = lerp(f.h, f.targetH, VELOCITA_CAMBIO);
    f.rotazione = lerp(f.rotazione, f.targetRotazione, VELOCITA_CAMBIO);

    f.colore[0] = lerp(f.colore[0], f.targetColore[0], 0.08);
    f.colore[1] = lerp(f.colore[1], f.targetColore[1], 0.08);
    f.colore[2] = lerp(f.colore[2], f.targetColore[2], 0.08);

    // galleggiamento leggero nei momenti senza colpi
    if (galleggia) {
      const t = frameCount * VELOCITA_GALLEGGIAMENTO + f.seme;
      const dx = sin(t * 1.1) * AMPIEZZA_GALLEGGIAMENTO;
      const dy = cos(t * 0.9 + 0.5) * AMPIEZZA_GALLEGGIAMENTO * 0.7;
      const dr = sin(t * 0.7) * 0.03;

      if (f.tipo !== "cerchio") {
        f.targetX = lerp(f.targetX, f.baseX + dx, 0.02);
        f.targetY = lerp(f.targetY, f.baseY + dy, 0.02);
      }

      f.targetRotazione = lerp(f.targetRotazione, f.baseRotazione + dr, 0.02);
    }
  }
}

// ----------------------------------
// DISEGNO
// ----------------------------------


function disegnaForme() {
  // alcune linee sottili di costruzione, come nei disegni
  disegnaLineeCostruzione();

  for (let i = 0; i < forme.length; i++) {
    disegnaForma(forme[i], i);
  }
}

function disegnaLineeCostruzione() {
  push();
  stroke(COLORI.nero[0], COLORI.nero[1], COLORI.nero[2]);
  strokeWeight(0.8);

  const spostamento = medi * 25;
  const oscillazione = sin(fase * 1.7) * volume * 12;

  line(
    -LARGHEZZA_SCENA / 2 + 20 + lineaUnoX,
    -120 + spostamento + lineaUnoY + oscillazione,
    LARGHEZZA_SCENA / 2 - 20 + lineaUnoX,
    -80 - spostamento + lineaUnoY - oscillazione
  );
  line(
    -LARGHEZZA_SCENA / 2 + 40 + lineaDueX,
    180 - spostamento + lineaDueY - oscillazione,
    LARGHEZZA_SCENA / 2 - 60 + lineaDueX,
    120 + spostamento + lineaDueY + oscillazione
  );

  pop();
}

function disegnaForma(f, indice) {
  // evita la zona del testo in basso a sinistra
  if (f.tipo === "punto") {
    const limiteX = -LARGHEZZA_SCENA / 2 + 260;
    const limiteY = ALTEZZA_SCENA / 2 - 60;
    if (f.x < limiteX && f.y > limiteY) {
      return;
    }
  }

  push();
  translate(f.x, f.y);
  rotate(f.rotazione + medi * 0.05 * sin(f.seme + indice * 0.1));

  if (f.pieno) {
    noStroke();
    fill(f.colore[0], f.colore[1], f.colore[2]);
  } else {
    noFill();
    stroke(f.colore[0], f.colore[1], f.colore[2]);
    strokeWeight(max(0.6, f.spessore + alti * 1.2));
  }

  if (f.tipo === "cerchio") {
    const pulsazione = 1 + bassi * 0.08;
    const diametro = f.w * pulsazione;
    circle(0, 0, diametro);
  } else if (f.tipo === "rettangolo") {
    rectMode(CENTER);
    rect(0, 0, f.w, f.h);
  } else if (f.tipo === "triangolo") {
    triangle(
      -f.w / 2, f.h / 2,
      f.w / 2, f.h / 2,
      0, -f.h / 2
    );
  } else if (f.tipo === "linea") {
    // le linee sono memorizzate con due punti (x,y)-(w,h), quindi disegno in coordinate locali
    const x2 = f.w - f.x;
    const y2 = f.h - f.y;
    line(0, 0, x2, y2);
  } else if (f.tipo === "arco") {
    arc(0, 0, f.w, f.w, PI * 0.1, PI * 1.2);
  } else if (f.tipo === "punto") {
    circle(0, 0, f.w);
  }

  pop();
}

// ----------------------------------
// INTERFACCIA
// ----------------------------------

// ----------------------------------
// INTERAZIONE
// ----------------------------------

function avviaPausa() {
  if (!pronto) return;

  userStartAudio();

  if (brano.isPlaying()) {
    brano.pause();
  } else {
    brano.play();
  }
}

function mousePressed() {
  avviaPausa();
}

function keyPressed(event) {
  if (key === " " || keyCode === ENTER) {
    avviaPausa();
    if (event) event.preventDefault();
    return false;
  }

  const tasto = String(key).toUpperCase();

  if (tasto === "P") {
    saveCanvas("preview", "png");
    return false;
  }

  return true;
}

// ----------------------------------
// RIDIMENSIONAMENTO
// ----------------------------------

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  aggiornaScalaScena();
}
