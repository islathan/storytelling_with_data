# Videoskript: Orbit of History (Abgabe 29.11.2026)

Ca. 10 min Mock-up/Demo + 2 min Reflexion (Vorgabe: `swd-ws2026-formales.pdf`, S. 26).
Sprecher: **E** = Elias, **M** = Matthias. Die Aufteilung ist ein Vorschlag, einfach tauschen.
Bei normalem Sprechtempo (ca. 130 Wörter/min) ergibt der Text etwa 11–12 min. Zeiten sind Richtwerte.

Vorbereitung:
- `npm run dev` starten (für Play together: Handys im selben Netz/Hotspot, ggf. `sudo ufw allow 5173/tcp`), Browser im Vollbild (1920×1080), Ton an (Taste M), Zoom 100 %.
- Explore-Filter vorher zurücksetzen (Seite neu laden).
- Für die Reflexion: das v1-Konzept (`concepts/v1_2026-10-07_submitted/…pdf`) und die Tabelle aus `concepts/README.md` als Folie bereitlegen.

Zahlen im Text, die `scripts/prep-data.mjs` beim Build prüft: 7.500 Starts, 62 % UdSSR-Anteil 1965–69, 66 % Erfolgsquote in den 60ern, Spitze 1982 mit 165 Starts, 265 Starts 2024, China überholt Russland 2016. Aus `CLAUDE.md`: 226 bemannte Starts 1957–69 gegenüber 120 in 2010–24. Die Zahlen in den Draw-Runden werden im Spiel berechnet: im Video vom Bildschirm ablesen.

---

## 1. Einstieg (0:00–0:45) · E

**Bild:** Story-Modus läuft ab 1957, Globus dreht sich.

> Hallo, wir sind Elias Sohm und Matthias Hefel, und das ist „Orbit of History“, unser Prototyp für Storytelling with Data.
> Wir haben den Datensatz „Space Missions and Launches 1957 bis 2024“ von Kaggle gewählt: 7.500 Raketenstarts von 35 Startplätzen über fast 70 Jahre.
> Unsere Frage war: Wie kann man so viele Starts erlebbar machen, sodass man nicht nur eine Tabelle sieht, sondern spürt, wann und wo die Raumfahrt explodiert ist und wann sie fast stillstand?
> Unsere Antwort ist ein interaktiver 3D-Globus im Browser, mit drei Modi: Story, Play und Explore.

## 2. Datensatz und Aufbereitung (0:45–1:45) · E

**Bild:** kurz `launches.csv` und `launch_sites.csv`, dann `scripts/prep-data.mjs`.

> Der Datensatz besteht aus fünf CSV-Dateien. Die wichtigste ist `launches.csv` mit Datum, Rakete, Startplatz, Land, Orbit, Missionstyp und Erfolg. Die Startplätze haben echte Koordinaten, das macht den Globus überhaupt erst möglich.
> Ein Node-Skript macht daraus beim Build eine einzige kompakte JSON-Datei: Starts werden mit Startplätzen und Raketen verknüpft, Kategorien werden zu Indizes. UdSSR und Russland fassen wir zu einem Block zusammen, damit man die Linie über 1991 hinweg verfolgen kann. So bleiben sieben Länderblöcke mit festen Farben.
> Jede Zahl, die die Seite nennt, prüft das Skript beim Build. Ändern sich die Daten, bricht der Build ab statt falsche Aussagen anzuzeigen.
> Wichtig: Die Daten wirken teilweise synthetisch. Es gibt zum Beispiel mehr bemannte Starts in den 60ern als in den letzten 15 Jahren. Darauf kommen wir im Spiel noch zurück.

## 3. Visualisierungsmetapher (1:45–2:45) · E

**Bild:** Explore öffnen, nah an Florida oder Baikonur zoomen, eine Startwelle laufen lassen.

> Unsere Metapher ist der Blick aus dem Orbit auf die Erde. Jeder Startplatz ist ein Anker auf dem Globus. Läuft die Zeit, fliegt jede Rakete als Lichtspur hoch.
> Die Höhe, in der sie landet, zeigt den Orbit: niedrige Umlaufbahn, geostationär oder interplanetar. So entstehen mit der Zeit Schalen aus Nutzlasten rund um die Erde.
> Die Farbe zeigt das Land. Fehlstarts bleiben als roter Punkt am Startplatz zurück.
> Der Globus selbst ist bewusst einfarbig: Kontinente aus Punkten, keine Textur. Farbig ist nur, was aus den Daten kommt.
> Die Zeit von 1957 bis 2024 ist die Hauptachse, sie treibt alle drei Modi an.

## 4. Story-Modus (2:45–4:00) · M

**Bild:** zurück auf Tab „01 Story“, von vorne laufen lassen. Bei den Kapiteltexten kurz pausieren.

> Wer die Seite öffnet, landet im Story-Modus. Die ganze Geschichte läuft in etwa 50 Sekunden ab, mit großem Jahreszähler und Startzähler.
> An jedem Kapitelanfang erscheint ein kurzer Text und die Kamera fliegt in die passende Region.
> Kapitel eins, das Rennen 1957 bis 1969: Die UdSSR stellt Ende der 60er 62 Prozent aller Starts, und nur zwei Drittel der Starts gelingen.
> Kapitel zwei, Kalter-Krieg-Routine: Die Spitze liegt 1982 mit 165 Starts.
> Kapitel drei, der Einbruch nach 1990: Die Starts gehen deutlich zurück.
> Kapitel vier, der neue Boom: 2016 startet China zum ersten Mal mehr Raketen als Russland, und 2024 gibt es einen Rekord von 265 Starts.
> Am Ende bleibt der volle Himmel stehen, dann beginnt die Schleife von vorne. Man kann den Globus jederzeit selbst drehen, die Kamera lässt einen dann in Ruhe.

## 5. Play: Draw the Space Race (4:00–6:30) · M

**Bild:** Tab „02 Play“. Runde 1 spielen: absichtlich eine gleichmäßig steigende Linie zeichnen. Auflösung zeigen, Text vorlesen. Runde 4 kurz zeigen, dann Zusammenfassung.

> Das Herzstück ist das Spiel „Draw the Space Race“. Die Idee kommt aus der Vorlesung und aus der Forschung: Wer zuerst selbst eine Vorhersage macht, versteht und merkt sich die echten Daten besser (Kim et al. 2017, bekannt aus „You Draw It“ der New York Times).
> Es gibt vier Runden. Die ersten fünf Jahre, 1957 bis 1961, sind vorgegeben, den Rest zeichnet man selbst mit Maus oder Finger.
> Runde eins: Wie viele Raketen wurden pro Jahr gestartet? Ich zeichne, was die meisten erwarten würden, eine stetig steigende Linie.
> *(auflösen)* Dann wird die echte Linie Schritt für Schritt aufgedeckt. Gleichzeitig spielt der Globus genau diese Starts ab. Die Fläche zwischen meiner und der echten Linie ist schattiert, und der größte Fehler wird markiert. Der Text darunter erklärt, was man gerade sieht: Spitze, Einbruch, Rekord.
> Die anderen Runden fragen nach dem Anteil der Fehlstarts, dem Anteil der UdSSR und Russlands und nach bemannten Starts. Dabei filtert der Globus jeweils mit: nur Fehlstarts, nur UdSSR/Russland, nur bemannte Starts.
> *(Runde 4)* Die letzte Runde ist die Überraschung: Laut diesem Datensatz gab es in den 60ern 226 bemannte Starts, in den letzten 15 Jahren nur 120. Das stimmt mit der echten Geschichte nicht überein. Wie beim Spinat-Beispiel aus der Vorlesung zeigt das: Daten sind nicht automatisch Wahrheit.
> *(Zusammenfassung)* Am Ende gibt es eine Punktzahl, Mini-Charts aller Runden und ein Bild zum Teilen.

**Play together** (optional, falls Zeit; dafür ca. 30 s bei Guess the Sky kürzen). **Bild:** auf dem Play-Startscreen „Play together“, QR-Code mit einem oder zwei Handys scannen (gleiches WLAN oder Hotspot), eine Runde auf den Handys zeichnen.

> Das Spiel geht auch zu mehreren: Der große Bildschirm zeigt einen QR-Code, bis zu acht Handys treten bei und werden zum Zeichenblock. Jeder zeichnet seine Linie auf dem Handy, der Bildschirm zeigt, wer schon fertig ist. Bei der Auflösung erscheinen alle Linien gleichzeitig über der echten Kurve, danach eine Rangliste. Das funktioniert lokal über den Entwicklungsserver, die öffentliche Website bleibt ohne Installation spielbar.

## 6. Guess the Sky (6:30–7:15) · M

**Bild:** „Or guess the year in the daily sky“, eine Runde spielen.

> Als Nebenspiel gibt es „Guess the Sky“: Man sieht einen Himmel voller Nutzlasten und die Starts eines Jahres, und muss das Jahr raten. Die Zeitleiste darunter zeigt die Starts pro Jahr als Balken.
> Jeden Tag gibt es dieselben fünf Jahre für alle, wie bei Wordle, mit einem teilbaren Ergebnis.

## 7. Explore (7:15–10:00) · E

**Bild:** Tab „03 Explore“. In dieser Reihenfolge: drehen und zoomen, Startplatz anklicken, Filter, Heatmap, Cluster, Trends.

> Explore ist der freie Modus, und hier zeigen wir die vier Interaktionsarten aus der Aufgabenstellung.
> **Navigation im Raum:** Man dreht und zoomt den Globus mit Maus oder Touch. Klickt man auf einen Startplatz, fliegt die Kamera hin.
> **Detailinformationen:** Die Karte zum Startplatz zeigt Starts bis zum gewählten Jahr, Erfolgsquote, die häufigsten Raketen, die Verteilung der Orbits und eine Zeitreihe. Klickt man auf einen einzelnen Start, sieht man Rakete, Mission, Orbit, Nutzlast und bei einem Fehlstart die Ursache.
> **Filter:** Land, Erfolg oder Fehlstart, nur bemannte Starts, Orbit, Missionstyp und Ära. Die Filter wirken direkt im Shader, deshalb bleibt alles flüssig, auch während die Zeit läuft. *(Zum Beispiel nur Fehlstarts der USA einschalten.)*
> Die Zeitleiste unten zeigt die vier Kapitel als Bänder. Man kann abspielen oder springen.
> **Heatmap und Cluster:** Die Heatmap färbt die Oberfläche nach der Zahl der Starts in den letzten fünf Jahren. *(Zeit von 1980 auf 2020 ziehen: Der Schwerpunkt wandert von der Sowjetunion nach Florida und China.)* Zoomt man heraus, fassen sich nahe Startplätze wie die in Florida zu einem Cluster zusammen. Zoomt man hinein, trennen sie sich wieder.
> Dazu kommt der Trends-Chart: Starts pro Jahr nach Land, mit denselben Filtern. Ein Klick springt zu diesem Jahr, über die Legende blendet man Länder aus.
> Ein Detail aus den Daten, das man hier findet: In den 70ern und 80ern war Plesetsk aktiver als Baikonur, und alle europäischen Starts von 1990 bis 2009 starten in Kourou, also in Südamerika.

## 8. Reflexion zum Plan vom 07.10. (10:00–12:00) · E und M

**Bild:** Folie mit der Tabelle aus `concepts/README.md` („From the 07.10 plan (v1) to the prototype“), daneben das v1-Konzept.

**E:**
> Zum Schluss: Was ist aus unserem Plan vom 7. Oktober geworden?
> Gehalten hat das Grundgerüst: Globus mit Startplätzen als Anker, Zeit als Animationsachse, die vier Kapitel, alle sechs geplanten Filter, Detailkarten, Heatmap und Cluster. Auch das Ziel, dass man die Seite ohne Installation per Link öffnen kann, haben wir erreicht: Es ist eine statische Website.
> Geändert hat sich die Darstellung der Starts. Geplant waren Lichtsäulen über dem Startplatz, deren Höhe das Jahr zeigt. Daraus wurden Raketen, die in Orbit-Schalen fliegen. Damit zeigt die Höhe etwas Echtes, nämlich den Orbit, und die Zeit läuft über die Animation. Statt einer Erdtextur gibt es Kontinente aus Punkten.

**M:**
> Am meisten verändert hat sich das Storytelling. Im Konzept war der Story-Modus eine reine Führung. Im zweiten Konzept kam ein Handy-Spiel dazu, bei dem man Starts mitklopfen musste. Im Test hat das nicht funktioniert: Man kommt mit dem Tippen nicht hinterher. Danach hatten wir ein Höher-Tiefer-Quiz, und zum Schluss das Zeichenspiel. Es lässt die ganze Kurve vorhersagen und zeigt den Unterschied zwischen Erwartung und Daten direkt.
> Gestrichen haben wir WebXR. Es war gebaut, aber ohne Headset nur im Emulator zeigbar. Die Handy-Steuerung aus dem zweiten Konzept lief nicht auf einer statischen Seite. Sie ist jetzt nur noch als optionaler Mehrspielermodus fürs Zeichenspiel da, lokal im selben Netz. Blender-Modelle haben wir nie gebraucht, die Raketen sind Punkte auf der Grafikkarte.
> Unser wichtigstes Learning: Erst ein Test mit echten Menschen zeigt, ob eine Interaktion trägt. Und die Schwächen eines Datensatzes muss man nicht verstecken, man kann sie zum Teil der Geschichte machen.
> Danke fürs Zuschauen!

---

Quellen für die Folie bzw. Einblendung:
- Datensatz: https://www.kaggle.com/datasets/sergionefedov/space-missions-and-7500-launches-1957-2024
- Kim, Y.-S., Reinecke, K., Hullman, J. (2017): Explaining the Gap: Visualizing One's Predictions Improves Recall and Comprehension of Data. CHI 2017.
- Shneiderman, B. (1996): The Eyes Have It. (Overview first, zoom and filter, then details on demand; im v1-Konzept zitiert.)
- NYT „You Draw It“ und das Spinat-Beispiel: Vorlesungsfolien in `docs/lecture/`.
