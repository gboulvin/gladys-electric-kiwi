# Electric Kiwi

Electric-Kiwi-Konto für Gladys Assistant: Guthaben, Verbrauch und Hour-of-Power-Zeitfenster. Nur Neuseeland, Cloud-Zugriff.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Electric Kiwi** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Die Integration liest Ihr Konto über die Cloud-API von Electric Kiwi (nur Neuseeland). Die Freigabe braucht einen Browser, daher führen Sie sie einmal selbst durch:

1. Erstellen Sie im Electric-Kiwi-Entwicklerportal eine Anwendung und notieren Sie **Client-ID** und **Client-Secret**.
2. Führen Sie einmal den OAuth-Authorization-Code-Ablauf aus und bewahren Sie den **Refresh-Token** auf.
3. Fügen Sie im Tab **Konfiguration** die drei Werte ein und klicken Sie auf **Verbindung testen**.

Weitere Einstellungen: die **Schwelle für niedriges Guthaben** (NZD) des Auslösers `balance_low` und das **Aktualisierungsintervall** (mindestens 5 Minuten, standardmäßig 30 Minuten). Electric Kiwi erneuert den Refresh-Token bei jeder Nutzung: Die Integration speichert den neuesten in ihrem eigenen Speicher. Fügen Sie einen neuen ein, wenn der Zugriff widerrufen wird. Secrets landen nie in den Protokollen.

## Verwendung

Es wird ein einziges Gerät **Electric Kiwi** angelegt mit: Guthaben (NZD), Verbrauch heute (kWh), Beginn und Ende des Hour-of-Power-Zeitfensters und nächstes Abrechnungsdatum. Fügen Sie es wie jedes Gerät zu Dashboards und Szenen hinzu.

## Szenen und Dashboards

**Auslöser**

- _Hour-of-Power-Zeitfenster geändert_: Variablen `start` und `end`.
- _Guthaben niedrig_: wird ausgelöst, wenn das Guthaben unter die Schwelle fällt; Variablen `balance` und `threshold`.

**Aktionen**

- _Konto aktualisieren_: Ausgaben `balance` und `consumption`.
- _Hour-of-Power-Zeitfenster festlegen_: wählt die Startzeit (Halbstundenschritte); Ausgabe `slot`.

**Widget**: _Electric Kiwi_ zeigt Guthaben, Verbrauch heute, Hour-of-Power-Zeitfenster, nächste Abrechnung und eine Schaltfläche zum Aktualisieren.

## Grenzen

Die API-Routen und -Antworten wurden nach der öffentlichen Electric-Kiwi-API geschrieben und konnten von den automatischen Tests (ohne Netzwerk) nicht mit einem echten Konto geprüft werden. Bleibt ein Wert leer, öffnen Sie ein Issue mit den Protokollen der Integration (ohne Secrets).

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-electric-kiwi/issues).
