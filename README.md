# Local Play – Mini Games im Netzwerk

Ein kleiner Multiplayer-Spielserver für Geräte im selben WLAN oder LAN. Die erste Version enthält eine Lobby mit Raumcodes und Tic-Tac-Toe für zwei Spieler.

## So startest du den Server

Du brauchst Node.js 18 oder neuer auf dem PC, der als Server dienen soll.

1. Lade dieses Repository auf den Server-PC herunter oder klone es.
2. Öffne ein Terminal im Projektordner.
3. Installiere die Abhängigkeiten mit **npm install**.
4. Starte den Server mit **npm start**.
5. Der Server läuft auf Port **3000**.

Auf dem Server-PC kannst du **http://localhost:3000** öffnen.

## Andere Geräte im Netzwerk verbinden

1. Ermittle die lokale IP-Adresse des Server-PCs.
   - Windows: Terminal oder Eingabeaufforderung öffnen und **ipconfig** ausführen. Die IPv4-Adresse des aktiven WLAN- oder Ethernet-Adapters verwenden.
   - Linux: Terminal öffnen und **hostname -I** ausführen.
2. Auf dem zweiten PC oder Handy dieselbe Adresse im Browser öffnen, ergänzt um **:3000**. Beispiel: **http://192.168.178.25:3000**
3. Ein Spieler erstellt einen Raum und teilt den fünfstelligen Code oder den angezeigten lokalen Raumlink.
4. Der zweite Spieler öffnet den Link oder gibt den Code ein.

Alle Geräte müssen im selben lokalen Netzwerk sein. Der Server-PC muss eingeschaltet bleiben und der Prozess muss weiterlaufen.

## Firewall

Beim ersten Start kann Windows fragen, ob Node.js auf das Netzwerk zugreifen darf. Erlaube den Zugriff nur für **private Netzwerke**, wenn du dem lokalen Netzwerk vertraust.

Unter Linux mit aktiviertem UFW kann der Port so freigegeben werden:

    sudo ufw allow 3000/tcp

Wenn die Seite auf dem Server-PC funktioniert, aber nicht auf anderen Geräten, prüfe zuerst die lokale IP-Adresse, die Firewall und ob dein WLAN-Gerät die Kommunikation zwischen Geräten erlaubt (keine Client-Isolation oder Gastnetz-Sperre).

## Wichtig: lokal hosten statt GitHub Pages

GitHub speichert hier den Quellcode. GitHub Pages allein reicht für dieses Spiel nicht aus, weil die Echtzeit-Verbindung einen laufenden Node.js-Server mit Socket.IO benötigt.

Der Server läuft auf deinem eigenen PC. Im Heimnetz oder Schulnetz wird er über dessen private IP-Adresse erreicht. Nach der Installation der npm-Abhängigkeiten ist für das Spielen im lokalen Netzwerk keine Internetverbindung erforderlich.

## Technischer Aufbau

- **Node.js + Express:** stellt die Webseite und den lokalen Server bereit.
- **Socket.IO:** synchronisiert Spielzüge und Raumzustände in Echtzeit.
- **Serverseitige Spielregeln:** prüfen, wer an der Reihe ist und ob ein Feld noch frei ist.
- **Raumcodes:** verbinden zwei Spieler in einer privaten Spielrunde.

## Aktueller Umfang

- Zwei Spieler pro Raum (X und O).
- Räume erstellen und per Code beitreten.
- Live-Synchronisierung der Spielzüge.
- Serverseitige Zugprüfung und Gewinner-/Unentschieden-Erkennung.
- Neue Runde starten und Raum verlassen.

Das Projekt ist ein erster LAN-Prototyp und noch nicht für öffentliche Server oder nicht vertrauenswürdige Netzwerke gehärtet.


## Ohne Installation testen (zwei Fenster auf einem PC)

Für einen schnellen Oberflächentest brauchst du Node.js nicht:

1. Öffne **two-window-test.html** direkt aus dem Repository und lade die Datei herunter.
2. Öffne die heruntergeladene HTML-Datei per Doppelklick im Browser.
3. Klicke auf **Zweites Fenster öffnen**.
4. Spiele abwechselnd in Fenster 1 (X) und Fenster 2 (O).

Diese einzelne HTML-Datei synchronisiert die beiden Fenster über die Browser-Fensterkommunikation. Sie testet den Spielablauf auf einem PC, aber nicht den Node.js-Server oder die Verbindung zwischen verschiedenen Geräten.
