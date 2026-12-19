# Electric Kiwi

Compte Electric Kiwi pour Gladys Assistant : solde, consommation et créneau Hour of Power. Nouvelle-Zélande uniquement, accès cloud.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis la boutique des intégrations externes.
2. Cherchez **Electric Kiwi** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

L'intégration lit votre compte via l'API cloud d'Electric Kiwi (Nouvelle-Zélande uniquement). L'écran d'autorisation demande un navigateur : vous le faites une fois vous-même.

1. Créez une application sur le portail développeur Electric Kiwi et notez son **identifiant client** et son **secret client**.
2. Lancez une fois le flux OAuth « authorization code » et conservez le **jeton de rafraîchissement** obtenu.
3. Dans l'onglet **Configuration**, collez les trois valeurs, puis cliquez sur **Tester la connexion**.

Autres réglages : le **seuil de solde bas** (NZD) du déclencheur `balance_low` et l'**intervalle de rafraîchissement** (5 minutes minimum, 30 minutes par défaut). Electric Kiwi renouvelle le jeton à chaque usage : l'intégration garde le dernier dans son stockage. Collez-en un nouveau si l'accès est révoqué. Les secrets ne sont jamais écrits dans les logs.

## Utilisation

Un seul appareil **Electric Kiwi** est créé, avec : solde (NZD), consommation du jour (kWh), début et fin du créneau Hour of Power, et date de la prochaine facture. Ajoutez-le à vos tableaux de bord et scènes comme n'importe quel appareil.

## Scènes et tableaux de bord

**Déclencheurs**

- _Créneau Hour of Power modifié_ : variables `start` et `end`.
- _Solde bas_ : part quand le solde passe sous le seuil ; variables `balance` et `threshold`.

**Actions**

- _Actualiser le compte_ : sorties `balance` et `consumption`.
- _Choisir le créneau Hour of Power_ : choisit l'heure de début (par demi-heure) ; sortie `slot`.

**Widget** : _Electric Kiwi_ affiche le solde, la consommation du jour, le créneau Hour of Power, la prochaine facture et un bouton d'actualisation.

## Limites

Les routes et réponses de l'API ont été écrites d'après l'API publique d'Electric Kiwi et n'ont pas pu être vérifiées sur un vrai compte par les tests automatiques (sans réseau). Si une valeur reste vide, ouvrez une issue avec les logs de l'intégration (sans les secrets).

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-electric-kiwi/issues).
