// Sarkastischer, aber sympathischer Erzähler für „Werwölfe“.
// Spricht über die Sprachausgabe des Geräts (Web Speech API, auf dem iPhone ohne Installation verfügbar)
// und zeigt denselben Text auf dem Bildschirm. Verrät nie geheime Rollen der Nacht.

const LINES = {
  start: [
    'Willkommen im Dorf. Hübsch hier. Leider wohnen ein paar von euch nur hier, um die anderen zu fressen. Schaut euch eure Rollen an – und bitte mit Pokerface, nicht mit dem Gesicht von gestern Abend.',
    'Schön, dass ihr alle da seid. Statistisch gesehen wird das nicht für alle so bleiben. Holt euch eure Rollen ab und versucht, unschuldig zu gucken. Ihr übt das ja sonst auch.',
    'Herzlich willkommen zu einem gemütlichen Abend voller Vertrauen, Freundschaft – und Verrat. Jede Person schaut sich jetzt heimlich ihre Rolle an. Heimlich heißt: nicht kichern.',
    'Ich bin euer Erzähler. Ich bin neutral, allwissend und ein kleines bisschen schadenfroh. Gebt das Handy herum und lernt eure Rollen kennen.',
  ],
  night: [
    'Nacht {n}. Das Dorf schläft. Also, theoretisch. Praktisch sitzen hier Menschen mit Hunger und Hintergedanken. Gebt das Handy reihum und tippt unauffällig.',
    'Es wird dunkel. Die Werwölfe bekommen Appetit, die Seherin bekommt Visionen, und alle anderen bekommen hoffentlich keine Panik. Nacht {n} beginnt.',
    'Nacht {n}. Bitte alle so tun, als würdet ihr schlafen. Ja, auch du. Dein Schnarchen war schon mal überzeugender.',
    'Die Sonne geht unter. Im Dorf hört man nur noch das Ticken der Uhr und das Knurren eines Magens. Hoffentlich vom Abendessen. Nacht {n}.',
    'Nacht {n}. Das Handy wandert jetzt von Hand zu Hand. Wer dabei auffällig grinst, macht es den anderen sehr leicht. Danke dafür.',
  ],
  victim: [
    'Guten Morgen! Leider nicht für {name}. {name} wurde heute Nacht gefressen. Ein großer Verlust – zumindest für die Gästeliste.',
    'Die Sonne geht auf, die Vögel singen, und {name} ist tot. Man kann eben nicht alles haben.',
    'Neuer Tag, neues Glück. Außer für {name}. {name} hat die Nacht nicht überlebt. War vermutlich nicht der Typ fürs frühe Aufstehen.',
    'Schlechte Nachrichten zum Frühstück: {name} ist nicht mehr unter uns. Die Werwölfe haben offensichtlich Geschmack. Oder Hunger. Oder beides.',
    'Das Dorf erwacht. Fast vollständig. {name} wurde heute Nacht erwischt. Bitte ein kurzer Moment der Stille. Okay, das reicht.',
  ],
  saved: [
    'Guten Morgen! Niemand ist gestorben. Irgendwer hat heute Nacht offenbar seinen Job gemacht. Das ist in diesem Dorf eher die Ausnahme.',
    'Alle leben noch. Die Werwölfe gehen hungrig ins Bett, und der Arzt bekommt heute ausnahmsweise ein Lob. Genießt es, das passiert nicht oft.',
    'Wunder geschehen: Die Nacht ist vorbei und alle sind noch da. Die Wölfe sind sicher stinksauer. Ich finde es ehrlich gesagt etwas langweilig.',
  ],
  day: [
    'Zeit für eine sachliche, faire Diskussion. Kleiner Scherz. Beschuldigt euch gegenseitig, und bitte mit Leidenschaft.',
    'Das Dorf versammelt sich. Jetzt wird diskutiert, gezweifelt und mit dem Finger gezeigt. Ihr wisst schon, ganz normales Familienessen.',
    'Diskussionsrunde. Denkt daran: Wer am lautesten „Ich bin unschuldig“ ruft, ist entweder unschuldig – oder sehr, sehr hungrig.',
    'Ihr habt jetzt Zeit, die Wölfe zu finden. Tipp vom Erzähler: Vertraut niemandem. Vor allem nicht dem, der am nettesten ist.',
  ],
  banished: [
    'Das Dorf hat entschieden: {name} muss gehen. Demokratie ist was Schönes. Außer für {name}.',
    '{name} wird verbannt. Packt eure Sachen, {name}. Wobei, braucht ihr nicht mehr.',
    'Mit überwältigender Mehrheit fliegt {name} raus. Ob das klug war? Das erfahrt ihr spätestens heute Nacht.',
    'Auf Wiedersehen, {name}. Ihr wart ein wertvolles Mitglied dieses Dorfes. Ungefähr so wertvoll wie ein Regenschirm in der Wüste.',
  ],
  banishedRole: [
    '{name} war übrigens: {role}. Applaus für die Menschenkenntnis. Oder auch nicht.',
    'Und {name} war … {role}. Ich sag nichts. Ich guck nur.',
    'Kleine Info am Rande: {name} war {role}. Macht daraus, was ihr wollt.',
  ],
  noBanish: [
    'Das Dorf konnte sich nicht einigen. Klassisch. Die Werwölfe bedanken sich herzlich für eure Unentschlossenheit.',
    'Niemand wird verbannt. Ein mutiger Schritt. Mutig im Sinne von: völlig planlos.',
    'Keine Einigung. Ihr seid genauso effektiv wie eine Gruppenchat-Abstimmung zum Restaurant.',
  ],
  village: [
    'Das Dorf gewinnt! Alle Werwölfe sind weg. Ihr dürft euch jetzt gegenseitig wieder vertrauen. Ich würde es trotzdem nicht tun.',
    'Sieg für das Dorf! Gegen alle Erwartungen – vor allem gegen meine. Herzlichen Glückwunsch.',
    'Die Werwölfe sind besiegt. Das Dorf jubelt, die Überlebenden umarmen sich, und die Toten schauen beleidigt zu.',
  ],
  wolves: [
    'Die Werwölfe gewinnen. Ehrlich gesagt hab ich es kommen sehen. Ihr anscheinend nicht.',
    'Sieg für die Wölfe! Das Dorf war gastfreundlich, vertrauensvoll – und am Ende sehr lecker.',
    'Die Werwölfe haben gewonnen. Liebe Dorfbewohner: Beim nächsten Mal vielleicht weniger Vertrauen und mehr Knoblauch. Ach nein, das war ja für Vampire.',
  ],
};

export function narratorText(event, vars = {}, random) {
  const list = LINES[event] ?? [];
  if (!list.length) return '';
  const line = list[random ? random.int(list.length) : 0];
  return line.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

export const NARRATOR_EVENTS = Object.keys(LINES);

let voice = null;
function pickVoice() {
  try {
    const voices = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('de'));
    // Bevorzugt natürlich klingende deutsche Stimmen (iPhone: „Anna“, „Markus“ …, Premium/Enhanced wenn installiert)
    voice = voices.find((v) => /premium|enhanced|natural/i.test(v.name)) ?? voices.find((v) => /markus|yannick|viktor|anna/i.test(v.name)) ?? voices[0] ?? null;
  } catch { voice = null; }
}
if (typeof speechSynthesis !== 'undefined') { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

export const canSpeak = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

export function speak(text) {
  if (!canSpeak() || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'de-DE'; if (voice) u.voice = voice;
    u.rate = 1.02; u.pitch = 0.95;
    speechSynthesis.speak(u);
  } catch { /* Sprachausgabe nicht verfügbar */ }
}
export function stopSpeaking() { try { if (canSpeak()) speechSynthesis.cancel(); } catch { /* egal */ } }
