# EARN-E P1

Lit le moniteur d'énergie P1 [EARN-E](https://earn-e.com) sur votre réseau
local : la puissance tirée du réseau et celle que vous y renvoyez, les index de
chaque tarif, la tension et le courant de chaque phase, et le compteur de gaz
s'il y en a un. Sans cloud, sans compte.

> **Développée sans le matériel : vos retours sont les bienvenus.**
> L'intégration suit les trames documentées par les bibliothèques libres
> EARN-E ; elle a été testée avec des trames simulées, pas avec un vrai
> module. Dites-nous sur le forum Gladys comment elle se comporte avec le
> vôtre.

## Ce qu'il faut

- Un module EARN-E branché sur le port P1 de votre compteur communicant
  (Pays-Bas, Belgique, Luxembourg…) et connecté à votre Wi-Fi.
- Gladys **5.2 ou plus**, installé de façon standard, sur le **réseau de
  l'hôte** (`--network host`, comme l'installation officielle). Le module ne
  fait que _diffuser_ ses mesures (port UDP 16121) : Gladys les écoute pour
  l'intégration, ce qui n'est possible que depuis le réseau de l'hôte.
- Le module sur le **même réseau** que Gladys : une diffusion ne traverse ni
  un routeur, ni un VLAN, ni un Wi-Fi invité.

À ne pas confondre avec les intégrations HomeWizard, P1 Monitor et DSMR
Reader : elles lisent d'autres lecteurs P1, par leur API HTTP. L'EARN-E n'a
pas d'API à interroger : il pousse ses trames sur tout le réseau.

## Installation

1. Installez l'intégration depuis le store (ou **Intégrations → Installer
   depuis GitHub**, `https://github.com/guim31/gladys-earn-e`) et **acceptez
   la demande réseau** : Gladys écoutera le port UDP 16121 pour elle.
2. En une minute (le module envoie ses index une fois par minute), le
   compteur apparaît dans l'onglet **Découverte** : ajoutez-le.
3. Facultatif, dans l'onglet **Configuration** :
   - **Adresse IP du compteur** : seules les trames de cette adresse sont
     utilisées. Vide (par défaut) : tous les EARN-E entendus sur le réseau.
     Utile quand le module d'un voisin partage le réseau.
   - **Rafraîchissement de la puissance** : fréquence de mise à jour de la
     puissance dans Gladys, de 5 à 30 secondes (10 par défaut). Les index et
     le gaz suivent le compteur.
   - **Hors ligne après** : sans aucune trame pendant cette durée (1 minute
     par défaut), le compteur est considéré hors ligne.
   - **Langue des noms des fonctionnalités**, utilisée à l'ajout d'un
     compteur.
4. Le bouton **Écouter les compteurs EARN-E** attend jusqu'à une minute et
   liste les compteurs entendus (adresse, micrologiciel, phases, gaz).

## Les appareils dans Gladys

Un appareil par module, nommé `EARN-E P1` suivi de la fin de son numéro de
série. Ses fonctionnalités suivent votre compteur :

| Fonctionnalité                | Unité | Mise à jour                         |
| ----------------------------- | ----- | ----------------------------------- |
| Puissance importée, exportée  | W     | à chaque rafraîchissement           |
| Index import / export (total) | kWh   | environ une fois par minute (index) |
| Index par tarif (T1, T2)      | kWh   | environ une fois par minute         |
| Tension, courant par phase    | V, A  | une fois par minute                 |
| Gaz (avec un compteur de gaz) | m³    | quand le compteur le met à jour     |
| Signal Wi-Fi (de 0 à 100)     |       | une fois par minute                 |

Un compteur monophasé a une tension et un courant, un compteur sans gaz pas
de fonctionnalité gaz. L'index import total alimente le suivi d'énergie de
Gladys. Le badge de connexion de l'appareil passe à « injoignable » quand le
compteur se tait.

## Widget du tableau de bord

Le widget **Puissance en direct** montre les échanges avec le réseau en jauge
(import à droite, export à gauche), les puissances importée et exportée en
direct, l'énergie importée et exportée aujourd'hui et le gaz du jour, la
tension et le courant de chaque phase, et si le compteur est toujours
entendu. Chaque bloc peut être masqué dans les réglages du widget.

## Scènes

### Déclencheurs

- **Le compteur EARN-E ne répond plus** : aucune trame pendant le délai
  choisi dans la configuration (coupure Wi-Fi ou courant). **Le compteur
  EARN-E répond à nouveau** quand les trames reviennent.
- **Le surplus solaire commence** : la puissance renvoyée au réseau reste
  au-dessus d'un seuil (de 100 W à 5 kW) pendant 2 minutes. **Le surplus
  solaire s'arrête** : après un surplus, elle reste sous ce seuil (moins une
  marge de 10 %) pendant 2 minutes. Ce délai évite qu'un nuage qui passe
  bascule vos appareils chaque minute. La scène peut lire `power` et
  `threshold`.

### Actions

- **Lire l'énergie du jour** : l'énergie importée et exportée depuis minuit,
  le gaz du jour et la puissance actuelle, pour les actions suivantes (un
  message quotidien, par exemple). Elle échoue tant qu'aucun index n'a été
  reçu aujourd'hui. Le premier jour, elle compte depuis le démarrage de
  l'intégration.

## Dépannage

- **Aucun compteur dans Découverte** : vérifiez que le module est connecté
  au même réseau que Gladys, que Gladys tourne sur le réseau de l'hôte, et
  que la demande réseau a été acceptée à l'installation. L'état affiché dans
  l'écran de configuration dit ce qui manque.
- **« Gladys refuse d'écouter le port UDP 16121 »** : réinstallez
  l'intégration et acceptez la demande réseau.
- **« Mettez Gladys à jour »** : l'écoute des diffusions réseau pour une
  intégration demande Gladys 5.2.
- Logs : `LOG_LEVEL=debug` montre chaque écoute.

## Limites

- Seulement ce que le module diffuse : pas de tarif en cours, pas de journal
  des coupures, pas de compteur d'eau.
- L'énergie du jour part du premier index entendu après minuit : si Gladys
  était arrêté à minuit, elle part plus tard.
- Une trame n'est entendue que pendant une écoute de Gladys : l'intégration
  demande une écoute après l'autre, une trame tombée entre deux est perdue
  (la suivante arrive une seconde plus tard).
