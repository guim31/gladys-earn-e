# EARN-E P1

Liest den P1-Energiemonitor von [EARN-E](https://earn-e.com) in deinem lokalen
Netz: die Leistung, die du aus dem Netz beziehst und einspeist, die
Zählerstände je Tarif, Spannung und Strom jeder Phase und den Gaszähler, falls
vorhanden. Ohne Cloud, ohne Konto.

> **Ohne die Hardware entwickelt: Rückmeldungen sind willkommen.** Die
> Integration folgt den Telegrammen, die die Open-Source-Bibliotheken für
> EARN-E dokumentieren; getestet wurde sie mit simulierten Telegrammen, nicht
> mit einem echten Dongle. Erzähl uns im Gladys-Forum, wie sie mit deinem
> funktioniert.

## Was du brauchst

- Einen EARN-E-Dongle am P1-Port deines Smart Meters (Niederlande, Belgien,
  Luxemburg…), mit deinem WLAN verbunden.
- Gladys **5.2 oder neuer**, standardmäßig installiert, im **Host-Netzwerk**
  (`--network host`, wie bei der offiziellen Installation). Der Dongle sendet
  seine Messwerte nur als _Broadcast_ (UDP-Port 16121): Gladys hört sie für
  die Integration ab, was nur aus dem Host-Netzwerk möglich ist.
- Den Dongle im **selben Netz** wie Gladys: Ein Broadcast geht weder über
  einen Router noch über ein VLAN oder ein Gast-WLAN.

Nicht zu verwechseln mit den Integrationen HomeWizard, P1 Monitor und DSMR
Reader: Diese lesen andere P1-Leser über deren HTTP-API. Der EARN-E hat keine
API zum Abfragen: Er schickt seine Telegramme an das ganze Netz.

## Einrichtung

1. Installiere die Integration aus dem Store (oder **Integrationen → Von
   GitHub installieren**, `https://github.com/guim31/gladys-earn-e`) und
   **akzeptiere die Netzwerkanfrage**: Gladys hört für sie UDP-Port 16121 ab.
2. Innerhalb einer Minute (der Dongle sendet seine Zählerstände einmal pro
   Minute) erscheint der Zähler im Tab **Entdecken**: Füge ihn hinzu.
3. Optional, im Tab **Konfiguration**:
   - **IP-Adresse des Zählers**: Nur die Telegramme dieser Adresse werden
     verwendet. Leer (Standard): alle im Netz empfangenen EARN-E. Nützlich,
     wenn der Dongle eines Nachbarn im selben Netz ist.
   - **Aktualisierung der Leistung**: wie oft die Leistung in Gladys
     aktualisiert wird, 5 bis 30 Sekunden (standardmäßig 10). Zählerstände
     und Gas folgen dem Zähler.
   - **Offline nach**: Kommt so lange kein Telegramm (standardmäßig 1
     Minute), gilt der Zähler als offline.
   - **Sprache der Funktionsnamen**, beim Hinzufügen eines Zählers verwendet.
4. Die Schaltfläche **Nach EARN-E-Zählern horchen** wartet bis zu einer
   Minute und listet die empfangenen Zähler auf (Adresse, Firmware, Phasen,
   Gas).

## Die Geräte in Gladys

Ein Gerät pro Dongle, `EARN-E P1` und das Ende seiner Seriennummer. Seine
Funktionen folgen deinem Zähler:

| Funktion                          | Einheit | Aktualisierung                   |
| --------------------------------- | ------- | -------------------------------- |
| Bezugsleistung, Einspeiseleistung | W       | bei jeder Aktualisierung         |
| Zählerstand Bezug / Einspeisung   | kWh     | etwa einmal pro Minute           |
| Zählerstand je Tarif (T1, T2)     | kWh     | etwa einmal pro Minute           |
| Spannung, Strom je Phase          | V, A    | einmal pro Minute                |
| Gas (mit Gaszähler)               | m³      | wenn der Zähler ihn aktualisiert |
| WLAN-Signal (0 bis 100)           |         | einmal pro Minute                |

Ein einphasiger Zähler hat eine Spannung und einen Strom, ein Zähler ohne Gas
keine Gasfunktion. Der Gesamtzählerstand Bezug speist das
Energie-Monitoring von Gladys. Das Verbindungssymbol des Geräts wechselt auf
„nicht erreichbar“, wenn der Zähler verstummt.

## Dashboard-Widget

Das Widget **Leistung live** zeigt den Netzaustausch als Anzeige (Bezug
rechts, Einspeisung links), Bezugs- und Einspeiseleistung live, die heute
bezogene und eingespeiste Energie und das Gas des Tages, Spannung und Strom
jeder Phase und ob der Zähler noch empfangen wird. Jeder Block lässt sich in
den Widget-Einstellungen ausblenden.

## Szenen

### Auslöser

- **EARN-E-Zähler verstummt**: kein Telegramm während der in der
  Konfiguration gewählten Zeit (WLAN- oder Stromausfall). **EARN-E-Zähler
  wieder empfangen**, wenn die Telegramme zurückkommen.
- **Solarüberschuss beginnt**: Die eingespeiste Leistung bleibt 2 Minuten
  lang über einer Schwelle (100 W bis 5 kW). **Solarüberschuss endet**: Nach
  einem Überschuss bleibt sie 2 Minuten lang unter dieser Schwelle (minus 10 %
  Spielraum). Die Wartezeit verhindert, dass eine vorbeiziehende Wolke deine
  Geräte jede Minute umschaltet. Die Szene kann `power` und `threshold`
  lesen.

### Aktionen

- **Energie von heute lesen**: die seit Mitternacht bezogene und
  eingespeiste Energie, das Gas des Tages und die aktuelle Leistung, für die
  folgenden Aktionen (zum Beispiel eine tägliche Nachricht). Die Aktion schlägt fehl,
  solange heute noch kein Zählerstand empfangen wurde. Am ersten Tag zählt
  sie ab dem Start der Integration.

## Fehlerbehebung

- **Kein Zähler in Entdecken**: Prüfe, ob der Dongle mit demselben Netz wie
  Gladys verbunden ist, ob Gladys im Host-Netzwerk läuft und ob die
  Netzwerkanfrage bei der Installation akzeptiert wurde. Der Status im
  Konfigurationsbildschirm sagt, was fehlt.
- **„Gladys verweigert das Abhören von UDP-Port 16121“**: Installiere die
  Integration neu und akzeptiere die Netzwerkanfrage.
- **„Aktualisiere Gladys“**: Das Abhören von Netzwerk-Broadcasts für eine
  Integration braucht Gladys 5.2.
- Protokolle: `LOG_LEVEL=debug` zeigt jedes Abhören.

## Grenzen

- Nur was der Dongle sendet: kein aktueller Tarif, kein Stromausfallprotokoll,
  kein Wasserzähler.
- Die Energie des Tages beginnt beim ersten Zählerstand nach Mitternacht: War
  Gladys um Mitternacht gestoppt, beginnt sie später.
- Ein Telegramm wird nur gehört, während Gladys abhört: Die Integration
  fordert ein Abhören nach dem anderen an, ein Telegramm genau dazwischen geht
  verloren (das nächste kommt eine Sekunde später).
