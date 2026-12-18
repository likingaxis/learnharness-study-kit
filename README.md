# LearnHarness Study Kit

[Scarica lo ZIP per Windows](https://github.com/likingaxis/learnharness-study-kit/archive/refs/heads/main.zip) · [LearnHarness](https://github.com/amosblomqvist/learnharness)

Due plugin indipendenti e quattro personalizzazioni del tutor per **LearnHarness Desktop 0.9.2 su Windows**. Il kit usa le API dei plugin e le impostazioni del profilo. Il programma originale resta invariato.

- **Course Manager** organizza corsi, materiali, moduli, lezioni e piani di studio in chat. Include calendario, carico complessivo, registro e suggerimenti di recupero.
- **SVG Tutor** mostra i diagrammi nella chat. Clicca per ingrandire, usa Ctrl+C per copiare un PNG oppure scarica il file SVG. Regola l'anteprima in Settings → SVG Tutor.
- **Teacher** spiega in inglese per impostazione predefinita, parte dall'intuizione e propone un quiz nativo alla prima occasione utile per applicare un concetto importante. Evita verifiche ripetitive se hai già dimostrato di saperlo usare. Dopo la correzione ti lascia il tempo di scrivere gli appunti. Puoi chiedere un'altra lingua o un ritmo diverso.

## Installazione

1. Installa LearnHarness, aprilo almeno una volta e configura un modello che supporti le chiamate agli strumenti. Chiudi completamente l'app.
2. Scarica lo ZIP dal link in alto ed **estrai tutta la cartella**. Non avviare lo script dall'interno dello ZIP.
3. Controlla [Install.ps1](Install.ps1) e i plugin prima di eseguirli. Fai doppio clic su **Install.cmd**. Non servono privilegi di amministratore, Git o Node.js. L'avvio usa Windows PowerShell con ExecutionPolicy Bypass limitato a quel processo.
4. Riapri LearnHarness. Nella barra laterale cerca **Course Manager**. In Settings → Community plugins controlla anche SVG Tutor.

L'installer abilita i plugin della community e sostituisce le quattro direttive globali Teacher con lo stesso nome. Se sono presenti altri plugin della community e la funzione è disattivata, si ferma per lasciarti verificare quei plugin nelle impostazioni. Non installa LearnHarness, Gemini, Antigravity o altri provider. Se i diagrammi escono in TikZ controlla eventuali istruzioni di altri plugin.

## Primo corso

Il profilo iniziale è vuoto. Apri **Teaching** e scrivi per esempio:

> Gestione corsi. Vorrei aggiungere il corso di Algebra. I materiali sono nella cartella C:\Users\Nome\Documents\Algebra. Analizza l'indice, proponi i moduli e chiedimi quando posso studiare prima di preparare il calendario.

Sostituisci il percorso con quello reale. Puoi anche iniziare senza materiali, indicando argomenti ed esame. Usa **Gestione corsi** all'inizio della nuova conversazione per attivare gli strumenti amministrativi. Il pulsante **Pianifica in chat** offre messaggi da copiare e permette di riaprire le chat di gestione già riconosciute.

- Discuti la bozza e chiedi eventuali correzioni. Per esempio «Sposta M2 a venerdì e lascia libero sabato. Controlla anche gli altri corsi».
- Quando sei soddisfatto, invia nella stessa chat **Confermo** seguito dal codice mostrato, senza altro testo. Ogni revisione cambia il codice. Puoi chiedere di scartare la bozza. Attendi la conferma di salvataggio.
- Per la lezione apri una **nuova chat Teaching** e scrivi «Continuiamo con il modulo M1 di Algebra». Mantieni una conversazione per modulo. Con «go on» riprendi dopo una pausa.
- Per modificare il piano torna alla chat di gestione. Puoi chiedere di visualizzare le revisioni e proporre un ripristino. Sono conservate fino a 20 revisioni dei piani. Il ripristino non elimina corsi o moduli successivi.

## Cosa viene registrato

**Oggi** mostra l'attività prevista. **Moduli** collega le chat e gli esercizi. **Calendario** mostra il mese da lunedì a domenica e le ore previste per settimana e mese. Seleziona un giorno con il mouse o con le frecce della tastiera per vedere attività e registrazioni. Il pulsante **Oggi** accanto al mese riporta alla data corrente. **Tutti i corsi** riunisce i piani in un calendario mensile. I punti colorati distinguono i corsi. Seleziona un giorno per vedere le attività e clicca su un’attività per aprire il calendario del corso. La vista segnala le giornate con più di cinque ore o più esami. È prevista una voce aggregata per corso e giorno, senza controllo delle sovrapposizioni orarie. Le date usano Europe/Rome.

In **Registro** puoi dichiarare tempo, esito e aiuti. Se indichi un'attività parziale o rinviata il plugin propone un recupero entro il budget del corso. La scadenza di una giornata non certifica l'apprendimento. I punti di ripresa automatici dipendono dalle chiamate del modello.

## Materiali e privacy

I plugin della community eseguono codice locale con i permessi dell'utente. Il kit legge i materiali senza modificarli. Indica una cartella dedicata dentro il profilo Windows, per esempio sotto Documents. Il plugin legge Markdown, TXT e CSV a pagine. Per PDF e immagini servono gli strumenti nativi disponibili. Un allegato in chat non garantisce un riferimento persistente. Per riusarlo chiedi di collegare il file al corso. Classifica gli appunti personali come tali.

**Nomi dei file, estratti, calendario e resoconti possono essere inviati al provider del modello** e conservati nelle conversazioni. Non includere segreti nei materiali. Il kit non limita gli altri strumenti di LearnHarness.

## Aggiornamento e ripristino

Chiudi l'app e ripeti l'installazione. Il kit conserva le sottocartelle data dei plugin e il percorso del profilo preesistente. Prima della copia salva configurazione, direttive Teacher e codice precedente in `%APPDATA%\LearnHarness\data\study-kit-backups\<timestamp>`. Questi backup possono contenere credenziali e vanno tenuti privati. Per migrare su un altro PC il solo ZIP non trasferisce conversazioni, appunti o progressi.

Per disattivare il kit disabilita i due plugin nelle impostazioni e le quattro personalizzazioni Teacher. Per un ripristino completo chiudi l'app, conserva una copia del profilo attuale e riporta i file del backup nelle stesse posizioni relative sotto `%APPDATA%\LearnHarness\data`. Ripristinare settings.json e plugins-state.json ripristina anche le altre preferenze di quel momento.

### Profilo facoltativo Cryptography V2

Solo per chi possiede il compendio e la roadmap nel formato originario. Dalla cartella estratta esegui `Install.cmd -CryptoRoot "C:\percorso\CRYPTOGRAPHY"` prima di creare il primo corso. Servono `crittografia unico.md` e, sotto Assets, `Cryptography_Exam_Roadmap_v2.md`, `Cryptography_Exam_Exercise_Index.md` e `Cryptography_Study_Method_Charter.md`. Il parser è specifico del piano dicembre 2026–gennaio 2027. Per tutti gli altri corsi usa la normale gestione in chat.

## Verifica per sviluppatori

Con Node.js recente esegui `node smoke.cjs` dalla radice. Il test usa una directory temporanea e verifica creazione della bozza, conferma e riapertura senza chiamare modelli esterni. Le versioni di LearnHarness successive alla 0.9.2 non sono state verificate.
