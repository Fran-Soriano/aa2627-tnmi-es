
// Dati: tutte le strade, i corsi d'acqua e gli edifici con quota dell'area reale di Londra (Covent Garden, West End, Bloomsbury, South Bank), bbox -0.1450,51.5000,-0.1050,51.5200; incluso il Tamigi; geometrie, tipi di via e altezze usate come valori numerici.
// Fonte: OpenStreetMap contributors (licenza ODbL), estratti via OSM API /map in quattro riquadri uniti senza duplicati e salvati in es4/strade.json e es4/edifici.json; altezza degli edifici da "height" o da "building:levels" (livelli x 3.2 m).
// Suono: ogni linea di strada appena tracciata produce una nota: il tipo di via sceglie il timbro, l'orientamento e la lunghezza del tratto danno frequenza e volume; ogni edificio appena cresciuto produce una nota con frequenza dall'altezza reale e volume dal lato del footprint e dalla crescita. Ciò che si sente è ciò che appare.
// Parte visiva: gli stessi dati decidono le linee delle strade, il footprint, l'altezza e il ritmo di crescita dei volumi wireframe e la suddivisione delle facciate.
// Crediti: dati cartografici © OpenStreetMap contributors (ODbL). Esercitazione E4, Tecniche dei nuovi media integrati 2026/27.

const FILE_STRADE = "strade.json";
const FILE_EDIFICI = "edifici.json";

// ----------------------------------
// SCENA
// ----------------------------------

const LARGHEZZA_SCENA = 780;
const ALTEZZA_SCENA = 580;

const COLORE_SFONDO = [5, 15, 32];

// ----------------------------------
// VELOCITA' DI COSTRUZIONE
// ----------------------------------

const PUNTI_STRADA_AL_SECONDO = 25;
// i palazzi crescono più lentamente delle strade: restano zone nuove anche dopo l'ultimo fiume
const EDIFICI_AL_SECONDO = 0.8;

const STRADE_INSIEME = 16;
const EDIFICI_INSIEME = 20;

// ----------------------------------
// PROSPETTIVA
// ----------------------------------

// fuoco fissato in pixel: la scena resta centrata entro 800x600 qualunque sia la finestra
const FUOCO = 590;

// scala cartografica fissa: ampliando l'area i palazzi non rimpiccioliscono
const LAT_CENTRO = 51.51;
const LON_CENTRO = -0.125;
const SCALA_CARTOGRAFICA = 47500; // unità della scena per grado di latitudine

const SCALA_ALTEZZA = 0.85;

// IMPORTANTE: valori ridotti per una visuale ravvicinata
const CAMERA_INIZIO = {
  quota: 20,
  distanza: 90
};

const CAMERA_FINALE = {
  quota: 38,
  distanza: 185
};

// smorzamento della camera, espresso al secondo e indipendente dal frame rate
const VELOCITA_PAN = 0.45;
const VELOCITA_QUOTA = 0.7;

// ----------------------------------
// SPESSORE LINEE
// ----------------------------------

const SPESSORE_FIUME = 1.5;
const SPESSORE_PRINCIPALE = 1.05;
const SPESSORE_SECONDARIA = 0.65;
const SPESSORE_EDIFICIO = 0.8;
const SPESSORE_FINESTRE = 0.4;

// ----------------------------------
// AUDIO
// ----------------------------------

const FREQUENZA_MINIMA = 90;
const FREQUENZA_MASSIMA = 520;

const FREQUENZA_FIUME_MIN = 55;
const FREQUENZA_FIUME_MAX = 140;

const FREQUENZA_EDIFICIO_MIN = 110;
const FREQUENZA_EDIFICIO_MAX = 620;

// volumi delle note
const VOLUME_MIN = 0.12;
const VOLUME_MAX = 0.35;
const VOLUME_FIUME = 0.28;

// durata delle singole note
const NOTA_DURATA = 0.16;

// intervallo tra gli eventi sonori durante la costruzione
const INTERVALLO_SUONO = 150;

// ----------------------------------
// VARIABILI GLOBALI
// ----------------------------------

let strade = [];
let edifici = [];

let indiceStrada = 0;
let indiceEdificio = 0;

let stradeAttive = [];
let edificiAttivi = [];

let stradeFinite = 0;
let edificiFinite = 0;

// indice dell'elemento sonoro corrente
let indiceAudio = -1;
let genereAudio = "";

// gestione della sequenza sonora
let prossimoSuono = 0;
let alternaSuono = false;

let latMin = Infinity;
let latMax = -Infinity;
let lonMin = Infinity;
let lonMax = -Infinity;

let camera;

let asseAvanti;
let asseDestra;
let asseSu;

let oscillatore;
let oscillatoreAvviato = false;

let notaInizio = 0;
let notaAttiva = false;

let datiCaricati = false;
let animazioneAvviata = false;
let audioAvviato = false;
let richiestaAudio = false;
let animazioneCompletata = false;

let centroMappa = { x: 0, z: 0 };

// ----------------------------------
// VETTORI
// ----------------------------------

function sottrai(a, b) {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
    z: a.z - b.z
  };
}

function prodottoScalare(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function prodottoIncrociato(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

function normalizza(v) {
  const l = Math.sqrt(prodottoScalare(v, v)) || 1;

  return {
    x: v.x / l,
    y: v.y / l,
    z: v.z / l
  };
}

// ----------------------------------
// CAMERA E PROIEZIONE
// ----------------------------------

function aggiornaAssiCamera() {
  asseAvanti = normalizza(
    sottrai(camera.target, camera.pos)
  );

  asseDestra = normalizza(
    prodottoIncrociato(
      { x: 0, y: 1, z: 0 },
      asseAvanti
    )
  );

  asseSu = prodottoIncrociato(
    asseAvanti,
    asseDestra
  );
}

function proietta(p) {
  const relativo = sottrai(p, camera.pos);

  const profondita = prodottoScalare(
    relativo,
    asseAvanti
  );

  if (profondita < 1) return null;

  return {
    x: width / 2 +
      prodottoScalare(relativo, asseDestra) *
      FUOCO / profondita,

    y: height / 2 -
      prodottoScalare(relativo, asseSu) *
      FUOCO / profondita
  };
}

function disegnaSegmento(a, b) {
  const pa = proietta(a);
  const pb = proietta(b);

  if (pa && pb) {
    line(pa.x, pa.y, pb.x, pb.y);
  }
}

function disegnaPolilinea(punti) {
  let iniziato = false;

  beginShape();

  for (const punto of punti) {
    const q = proietta(punto);

    if (!q) continue;

    vertex(q.x, q.y);
    iniziato = true;
  }

  endShape();

  return iniziato;
}

// ----------------------------------
// CLASSE STRADE
// ----------------------------------

class StrisciaStrada {
  constructor(nome, tipo, punti, kind, indice) {
    this.nome = nome;
    this.tipo = tipo;
    this.kind = kind || "street";
    this.punti = punti;

    this.principale = this.kind === "main";

    const primo = this.punti[0];

    const angolo = Math.atan2(
      primo.z - centroMappa.z,
      primo.x - centroMappa.x
    );

    const raggio = Math.max(
      LARGHEZZA_SCENA,
      ALTEZZA_SCENA
    ) * 1.4;

    this.origine = {
      x: centroMappa.x + Math.cos(angolo) * raggio,
      y: 0,
      z: centroMappa.z + Math.sin(angolo) * raggio
    };

    this.puntiDisegnati = 0;
    this.attivo = false;
    this.finito = false;
  }

  aggiorna(dt) {
    if (!this.attivo || this.finito) return;

    this.puntiDisegnati +=
      dt * PUNTI_STRADA_AL_SECONDO;

    if (this.puntiDisegnati >= this.punti.length) {
      this.puntiDisegnati = this.punti.length;
      this.finito = true;
    }
  }

  disegna() {
    if (!this.attivo || this.punti.length < 2) return;

    if (this.kind === "river") {
      stroke(105, 205, 255, 220);
      strokeWeight(SPESSORE_FIUME);

    } else if (this.principale) {
      stroke(245, 250, 255, 240);
      strokeWeight(SPESSORE_PRINCIPALE);

    } else {
      stroke(160, 205, 235, 190);
      strokeWeight(SPESSORE_SECONDARIA);
    }

    noFill();

    const avanzamento = constrain(
      this.puntiDisegnati / this.punti.length,
      0,
      1
    );

    const n = Math.floor(this.puntiDisegnati);

    const primo = this.punti[0];

    const coda = {
      x: lerp(this.origine.x, primo.x, avanzamento),
      y: 0,
      z: lerp(this.origine.z, primo.z, avanzamento)
    };

    const visibili = [coda];

    for (let i = 0; i < n; i++) {
      if (i >= this.punti.length) break;

      visibili.push({
        x: this.punti[i].x,
        y: 0,
        z: this.punti[i].z
      });
    }

    if (n >= 1 && n < this.punti.length) {
      const a = this.punti[n - 1];
      const b = this.punti[n];

      const frazione = this.puntiDisegnati - n;

      visibili.push({
        x: lerp(a.x, b.x, frazione),
        y: 0,
        z: lerp(a.z, b.z, frazione)
      });
    }

    disegnaPolilinea(visibili);
  }

  // suona una nota ricavata dall'orientamento e dalla lunghezza del tratto che si sta disegnando
  suona() {
    if (!oscillatore || !audioAvviato) return;
    if (getAudioContext().state !== "running") return;

    const tipo =
      this.kind === "river"
        ? "sine"
        : this.principale
          ? "triangle"
          : "sine";

    const valori = valoriStrada(this);

    avviaNota(tipo, valori.frequenza, valori.volume);
  }
}

// ----------------------------------
// CLASSE EDIFICI 3D
// ----------------------------------

class EdificioWireframe {
  constructor(nome, altezzaMetri, footprint) {
    this.nome = nome;
    this.base = footprint;

    let altezza = parseFloat(altezzaMetri);

    if (!Number.isFinite(altezza) || altezza <= 0) {
      altezza = 12;
    }

    this.altezza = constrain(
      altezza,
      3,
      100
    ) * SCALA_ALTEZZA;

    // lato più lungo del footprint: guida la suddivisione delle facciate e il volume del suono
    this.latoMax = 0;

    for (let i = 0; i < footprint.length; i++) {
      const a = footprint[i];
      const b = footprint[(i + 1) % footprint.length];
      this.latoMax = Math.max(
        this.latoMax,
        Math.hypot(b.x - a.x, b.z - a.z)
      );
    }

    this.avanzamento = 0;
    this.iniziato = false;
  }

  aggiorna(dt) {
    if (!this.iniziato) return;

    this.avanzamento = Math.min(
      1,
      this.avanzamento + dt * EDIFICI_AL_SECONDO
    );
  }

  disegna() {
    if (!this.iniziato || this.base.length < 3) return;

    const quota = this.altezza * this.avanzamento;

    const piano = this.base.map(p => ({
      x: p.x,
      y: 0,
      z: p.z
    }));

    const sommità = this.base.map(p => ({
      x: p.x,
      y: quota,
      z: p.z
    }));

    // BASE
    stroke(175, 225, 250, 190);
    strokeWeight(SPESSORE_EDIFICIO);
    noFill();

    disegnaPolilinea([
      ...piano,
      piano[0]
    ]);

    // MONTANTI
    stroke(240, 249, 255, 230);

    for (let i = 0; i < piano.length; i++) {
      disegnaSegmento(piano[i], sommità[i]);
    }

    // TETTO
    if (quota > 0.1) {
      stroke(240, 249, 255, 240);

      disegnaPolilinea([
        ...sommità,
        sommità[0]
      ]);
    }

    this.disegnaFacciate(quota);
  }

  disegnaFacciate(quota) {
    if (quota < 1) return;

    const altezzaPiano = 3.2;

    const numeroPiani = Math.max(
      1,
      Math.floor(quota / altezzaPiano)
    );

    for (let i = 0; i < this.base.length; i++) {
      const a = this.base[i];
      const b = this.base[(i + 1) % this.base.length];

      const lunghezza = Math.hypot(
        b.x - a.x,
        b.z - a.z
      );

      if (lunghezza < 1) continue;

      const divisioni = constrain(
        Math.floor(lunghezza / 3),
        1,
        22
      );

      // LINEE ORIZZONTALI DEI PIANI
      stroke(155, 210, 240, 165);
      strokeWeight(SPESSORE_FINESTRE);

      for (let p = 1; p <= numeroPiani; p++) {
        const y = Math.min(
          p * altezzaPiano,
          quota
        );

        disegnaSegmento(
          { x: a.x, y, z: a.z },
          { x: b.x, y, z: b.z }
        );
      }

      // LINEE VERTICALI DELLE FINESTRE
      for (let d = 1; d < divisioni; d++) {
        const t = d / divisioni;

        const x = lerp(a.x, b.x, t);
        const z = lerp(a.z, b.z, t);

        stroke(190, 230, 250, 145);
        strokeWeight(SPESSORE_FINESTRE);

        for (let p = 0; p < numeroPiani; p++) {
          const y1 = p * altezzaPiano + 0.8;

          const y2 = Math.min(
            (p + 1) * altezzaPiano - 0.6,
            quota
          );

          if (y2 <= y1) continue;

          disegnaSegmento(
            { x, y: y1, z },
            { x, y: y2, z }
          );
        }
      }
    }
  }

  // suona una nota ricavata dall'altezza reale e dalla dimensione del footprint
  suona() {
    if (!oscillatore || !audioAvviato) return;
    if (getAudioContext().state !== "running") return;

    // L'altezza reale dell'edificio determina la frequenza
    const frequenza = map(
      constrain(this.altezza, 3, 85),
      3,
      85,
      FREQUENZA_EDIFICIO_MIN,
      FREQUENZA_EDIFICIO_MAX
    );

    // Il lato del footprint e l'avanzamento determinano il volume
    const volume =
      map(
        constrain(this.latoMax, 1, 40),
        1,
        40,
        VOLUME_MIN,
        VOLUME_MAX
      ) * (0.5 + 0.5 * this.avanzamento);

    avviaNota("triangle", frequenza, volume);
  }
}

// ----------------------------------
// SETUP
// ----------------------------------

async function setup() {
  createCanvas(windowWidth, windowHeight);
  cursor(HAND);

  pixelDensity(Math.min(displayDensity(), 2));
  frameRate(60);

  background(...COLORE_SFONDO);

  try {
    const datiStrade = await loadJSON(FILE_STRADE);
    const datiEdifici = await loadJSON(FILE_EDIFICI);

    if (!datiStrade.ways || !datiEdifici.buildings) {
      throw new Error("Struttura dei file JSON non valida.");
    }

    calcolaLimiti(datiStrade.ways);

    creaStrade(datiStrade.ways);
    creaEdifici(datiEdifici.buildings);

    // Ordine dal centro verso l'esterno: la costruzione parte vicino alla camera
    strade.sort((a, b) =>
      (a.punti[0].x ** 2 + a.punti[0].z ** 2) -
      (b.punti[0].x ** 2 + b.punti[0].z ** 2)
    );

    edifici.sort((a, b) =>
      (a.base[0].x ** 2 + a.base[0].z ** 2) -
      (b.base[0].x ** 2 + b.base[0].z ** 2)
    );

    inizializzaCamera();
    inizializzaAudio();

    datiCaricati = true;

    // se l'utente ha cliccato mentre i dati stavano ancora caricando
    if (richiestaAudio) {
      avviaAudio();
    }

  } catch (errore) {
    console.error("Errore nel caricamento dei dati:", errore);
  }
}

// ----------------------------------
// LIMITI GEOGRAFICI
// ----------------------------------

function calcolaLimiti(ways) {
  latMin = Infinity;
  latMax = -Infinity;
  lonMin = Infinity;
  lonMax = -Infinity;

  for (const way of ways) {
    for (const punto of way.points || []) {
      const lat = Number(punto[0]);
      const lon = Number(punto[1]);

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      latMin = Math.min(latMin, lat);
      latMax = Math.max(latMax, lat);

      lonMin = Math.min(lonMin, lon);
      lonMax = Math.max(lonMax, lon);
    }
  }

  if (
    !Number.isFinite(latMin) ||
    !Number.isFinite(lonMin) ||
    latMax === latMin ||
    lonMax === lonMin
  ) {
    throw new Error("Coordinate geografiche non valide.");
  }
}

// ----------------------------------
// CONVERSIONE COORDINATE
// ----------------------------------

function mappaSuolo(lat, lon) {
  const rapporto = Math.cos(
    LAT_CENTRO * Math.PI / 180
  );

  return {
    x: (lon - LON_CENTRO) * rapporto * SCALA_CARTOGRAFICA,

    z: -(lat - LAT_CENTRO) * SCALA_CARTOGRAFICA
  };
}

// ----------------------------------
// CREAZIONE STRADE
// ----------------------------------

function creaStrade(ways) {
  strade = [];

  for (let i = 0; i < ways.length; i++) {
    const way = ways[i];
    const punti = [];

    for (const punto of way.points || []) {
      punti.push(
        mappaSuolo(punto[0], punto[1])
      );
    }

    if (punti.length < 2) continue;

    strade.push(
      new StrisciaStrada(
        way.name || "",
        way.highway || "",
        punti,
        way.kind || "street",
        i
      )
    );
  }
}

// ----------------------------------
// CREAZIONE EDIFICI
// ----------------------------------

function creaEdifici(buildings) {
  edifici = [];

  for (const edificio of buildings) {
    const footprint = [];

    for (const punto of edificio.points || []) {
      footprint.push(
        mappaSuolo(punto[0], punto[1])
      );
    }

    if (footprint.length < 3) continue;

    let altezza = edificio.height;

    if (!altezza && edificio.levels) {
      altezza = Number(edificio.levels) * 3.2;
    }

    if (!altezza && edificio["building:levels"]) {
      altezza = Number(edificio["building:levels"]) * 3.2;
    }

    edifici.push(
      new EdificioWireframe(
        edificio.name || "",
        altezza || 12,
        footprint
      )
    );
  }
}

// ----------------------------------
// INIZIALIZZAZIONE CAMERA
// ----------------------------------

function inizializzaCamera() {
  camera = {
    pos: {
      x: 0,
      y: CAMERA_INIZIO.quota,
      z: -CAMERA_INIZIO.distanza
    },

    target: {
      x: 0,
      y: 0,
      z: 0
    }
  };

  aggiornaAssiCamera();
}

// ----------------------------------
// INIZIALIZZAZIONE AUDIO
// ----------------------------------

function inizializzaAudio() {
  // un solo oscillatore: viene riutilizzato per tutti gli elementi
  oscillatore = new p5.Oscillator(220, "sine");
  oscillatore.amp(0);
}

// ----------------------------------
// ANIMAZIONE PRINCIPALE
// ----------------------------------

function draw() {
  background(...COLORE_SFONDO);

  if (!datiCaricati) return;

  const dt = Math.min(deltaTime / 1000, 0.04);

  if (animazioneAvviata) {
    aggiornaCostruzione(dt);

    // il suono segue continuamente gli elementi che stanno venendo costruiti
    aggiornaSuonoCostruzione();

    aggiornaNota();
    aggiornaCamera(dt);
    aggiornaAssiCamera();
  }

  // STRADE
  for (const strada of strade) {
    strada.disegna();
  }

  // EDIFICI
  for (const edificio of edifici) {
    edificio.disegna();
  }
}

// ----------------------------------
// COSTRUZIONE CONTINUA
// ----------------------------------

function aggiornaCostruzione(dt) {

  // AVVIO STRADE
  while (
    stradeAttive.length < STRADE_INSIEME &&
    indiceStrada < strade.length
  ) {
    const indice = indiceStrada++;

    strade[indice].attivo = true;
    stradeAttive.push(indice);
  }

  // AGGIORNAMENTO STRADE
  for (let k = stradeAttive.length - 1; k >= 0; k--) {
    const indice = stradeAttive[k];

    strade[indice].aggiorna(dt);

    if (strade[indice].finito) {
      stradeAttive.splice(k, 1);
      stradeFinite++;
    }
  }

  // AVVIO EDIFICI
  // Gli edifici iniziano mentre le strade sono ancora in costruzione.
  if (indiceStrada > 0 || strade.length === 0) {
    while (
      edificiAttivi.length < EDIFICI_INSIEME &&
      indiceEdificio < edifici.length
    ) {
      const indice = indiceEdificio++;

      edifici[indice].iniziato = true;
      edificiAttivi.push(indice);
    }
  }

  // AGGIORNAMENTO EDIFICI
  for (let k = edificiAttivi.length - 1; k >= 0; k--) {
    const indice = edificiAttivi[k];

    edifici[indice].aggiorna(dt);

    if (edifici[indice].avanzamento >= 1) {
      edificiAttivi.splice(k, 1);
      edificiFinite++;
    }
  }

  // COMPLETAMENTO TOTALE: solo quando tutti i dati sono stati disegnati
  if (
    indiceStrada >= strade.length &&
    stradeAttive.length === 0 &&
    indiceEdificio >= edifici.length &&
    edificiAttivi.length === 0
  ) {
    animazioneCompletata = true;

    genereAudio = "";
    indiceAudio = -1;
  }
}

// ----------------------------------
// CENTRO DELLA COSTRUZIONE
// ----------------------------------

function centroInLavorazione() {
  // Media delle punte in costruzione: la camera segue il fronte nuovo senza saltare da un indice all'altro.
  let sommaX = 0;
  let sommaZ = 0;
  let quanti = 0;

  for (const indice of stradeAttive) {
    const strada = strade[indice];

    const i = Math.min(
      Math.floor(strada.puntiDisegnati),
      strada.punti.length - 1
    );

    const punto = strada.punti[i];

    if (!punto) continue;

    sommaX += punto.x;
    sommaZ += punto.z;
    quanti++;
  }

  for (const indice of edificiAttivi) {
    const base = edifici[indice].base;

    if (!base.length) continue;

    let x = 0;
    let z = 0;

    for (const p of base) {
      x += p.x;
      z += p.z;
    }

    sommaX += x / base.length;
    sommaZ += z / base.length;
    quanti++;
  }

  if (quanti === 0) return null;

  return {
    x: sommaX / quanti,
    z: sommaZ / quanti
  };
}

// ----------------------------------
// MOVIMENTO CAMERA
// ----------------------------------

function aggiornaCamera(dt) {

  const progressoStrade = strade.length > 0
    ? (
        stradeFinite +
        stradeAttive.reduce(
          (s, i) =>
            s +
            strade[i].puntiDisegnati /
            strade[i].punti.length,
          0
        )
      ) / strade.length
    : 1;

  const progressoEdifici = edifici.length > 0
    ? (
        edificiFinite +
        edificiAttivi.reduce(
          (s, i) => s + edifici[i].avanzamento,
          0
        )
      ) / edifici.length
    : 1;

  const progresso = constrain(
    progressoStrade * 0.5 +
    progressoEdifici * 0.5,
    0,
    1
  );

  // ZOOM OUT LIMITATO
  const distanza = lerp(
    CAMERA_INIZIO.distanza,
    CAMERA_FINALE.distanza,
    easeInOut(progresso)
  );

  const quota = lerp(
    CAMERA_INIZIO.quota,
    CAMERA_FINALE.quota,
    easeInOut(progresso)
  );

  // INSEGUIMENTO DEL CANTIERE: mira sempre all'elemento più recente, senza tornare indietro
  const passo = 1 - Math.exp(-VELOCITA_PAN * dt);
  const centro = centroInLavorazione();

  if (centro) {
    camera.target.x = lerp(camera.target.x, centro.x, passo);
    camera.target.z = lerp(camera.target.z, centro.z, passo);
  }

  camera.target.y = 0;

  // LA CAMERA RIMANE VICINA E GUARDA LA CITTA'
  camera.pos.x = camera.target.x + distanza * 0.06;
  camera.pos.z = camera.target.z - distanza;

  camera.pos.y = lerp(
    camera.pos.y,
    quota,
    1 - Math.exp(-VELOCITA_QUOTA * dt)
  );
}

function easeInOut(t) {
  return t * t * (3 - 2 * t);
}

// ----------------------------------
// AUDIO: SINCRONIZZAZIONE CON LA COSTRUZIONE
// ----------------------------------

function aggiornaSuonoCostruzione() {
  if (!audioAvviato || !oscillatoreAvviato) return;
  if (getAudioContext().state !== "running") return;

  if (millis() < prossimoSuono) return;

  const ciSonoStrade = stradeAttive.length > 0;
  const ciSonoEdifici = edificiAttivi.length > 0;

  if (!ciSonoStrade && !ciSonoEdifici) return;

  let scegliStrada = false;

  if (ciSonoStrade && ciSonoEdifici) {
    // Alterna strade ed edifici quando vengono costruiti contemporaneamente
    scegliStrada = alternaSuono;
    alternaSuono = !alternaSuono;

  } else if (ciSonoStrade) {
    scegliStrada = true;
  }

  if (scegliStrada) {
    const indiceCorrente =
      stradeAttive[stradeAttive.length - 1];

    indiceAudio = indiceCorrente;
    genereAudio = "strada";

    strade[indiceCorrente].suona();

  } else {
    const indiceCorrente =
      edificiAttivi[edificiAttivi.length - 1];

    indiceAudio = indiceCorrente;
    genereAudio = "edificio";

    edifici[indiceCorrente].suona();
  }

  prossimoSuono = millis() + INTERVALLO_SUONO;
}

// ----------------------------------
// AUDIO: STRADE E FIUMI
// ----------------------------------

// orientamento e lunghezza del tratto sono gli stessi valori usati per disegnare la strada
function valoriStrada(strada) {
  const i = Math.min(
    Math.floor(strada.puntiDisegnati),
    strada.punti.length - 2
  );

  const a = strada.punti[Math.max(0, i)];
  const b = strada.punti[Math.max(0, i) + 1];

  if (!a || !b) {
    return {
      frequenza: FREQUENZA_MINIMA,
      volume: VOLUME_MIN
    };
  }

  const angolo = Math.abs(
    Math.atan2(
      b.z - a.z,
      b.x - a.x
    )
  );

  const tratto = constrain(
    Math.hypot(
      b.x - a.x,
      b.z - a.z
    ),
    1,
    40
  );

  // FIUMI: suono più grave, morbido e continuo
  if (strada.kind === "river") {
    return {
      frequenza: map(
        angolo,
        0,
        Math.PI,
        FREQUENZA_FIUME_MIN,
        FREQUENZA_FIUME_MAX
      ),
      volume: VOLUME_FIUME
    };
  }

  // STRADE PRINCIPALI E SECONDARIE
  return {
    frequenza: map(
      angolo,
      0,
      Math.PI,
      FREQUENZA_MINIMA,
      FREQUENZA_MASSIMA
    ),

    volume: map(
      tratto,
      1,
      40,
      VOLUME_MIN,
      VOLUME_MAX
    )
  };
}

// ----------------------------------
// AUDIO: GENERAZIONE DELLE NOTE
// ----------------------------------

function avviaNota(tipo, frequenza, volume) {
  if (!oscillatore || !audioAvviato) return;
  if (getAudioContext().state !== "running") return;

  oscillatore.setType(tipo);
  oscillatore.freq(frequenza);

  // Impostazione diretta del volume per garantire l'emissione della nota
  oscillatore.amp(volume, 0);

  notaInizio = millis();
  notaAttiva = true;
}

function aggiornaNota() {
  if (!notaAttiva || !audioAvviato) return;

  if (millis() - notaInizio < NOTA_DURATA * 1000) return;

  oscillatore.amp(0, 0);
  notaAttiva = false;
}

// ----------------------------------
// INTERAZIONE AUDIO
// ----------------------------------

function mousePressed() {
  cursor(ARROW);
  richiestaAudio = true;
  avviaAudio();
}

function keyPressed() {
  cursor(ARROW);
  richiestaAudio = true;
  avviaAudio();
}

async function avviaAudio() {
  richiestaAudio = true;
  animazioneAvviata = true;

  if (!oscillatore) return;

  await userStartAudio();

  if (getAudioContext().state !== "running") {
    await getAudioContext().resume();
  }

  audioAvviato = true;

  if (!oscillatoreAvviato) {
    oscillatore.start();
    oscillatoreAvviato = true;
  }

  // Il primo suono parte in base all'elemento che si sta costruendo
  prossimoSuono = 0;

  if (stradeAttive.length > 0) {
    const indice = stradeAttive[stradeAttive.length - 1];

    indiceAudio = indice;
    genereAudio = "strada";

    strade[indice].suona();

  } else if (edificiAttivi.length > 0) {
    const indice = edificiAttivi[edificiAttivi.length - 1];

    indiceAudio = indice;
    genereAudio = "edificio";

    edifici[indice].suona();
  }
}

// ----------------------------------
// FULLSCREEN
// ----------------------------------

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
