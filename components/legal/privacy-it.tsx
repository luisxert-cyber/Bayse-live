// Italian translation of the Privacy Policy (app/privacy/page.tsx). Keep it in step with the English, section for section.
import { COMPANY, SUPPORT_EMAIL } from '@/lib/site/offer';
import { PrivacyTable, type LegalMeta, type PrivacyProps } from './shared';

export const privacyMetaIt: LegalMeta = {
  title: 'Informativa sulla privacy',
  heading: 'Informativa sulla privacy di The BAYSE Club',
  updated: 'Ultimo aggiornamento: 19 novembre 2026',
  note: 'Questa è una traduzione fornita per tua comodità. In caso di differenze rispetto alla versione inglese, si applica la versione inglese.',
};

const ROWS: [string, string, string][] = [
  ['Il tuo nome, l’email, i dati di accesso, il profilo e le risposte iniziali, come la tua esperienza di Pilates e le tue preferenze di allenamento', 'Creare e gestire il tuo account, fornirti l’abbonamento e personalizzare la tua esperienza', 'Contratto'],
  ['Il tuo abbonamento, le prenotazioni, le presenze e l’attività nell’app, come gli allenamenti completati', 'Fornire allenamenti on demand, lezioni in diretta e coaching, registrare i progressi e inviare comunicazioni sull’account o sulle prenotazioni', 'Contratto'],
  ['I tuoi dati di fatturazione, lo stato dei pagamenti, le transazioni, i rimborsi e le fatture', 'Elaborare i pagamenti tramite Stripe e gestire il tuo abbonamento. Conservare la documentazione a fini fiscali e contabili', 'Contratto e obbligo di legge'],
  ['Lo stato del tuo abbonamento studio e gli identificativi dell’account, forniti dal gestore dello studio BAYSE o confrontati con le informazioni che ci dai', 'Verificare e mantenere l’accesso incluso in un abbonamento studio BAYSE idoneo', 'Legittimo interesse a fornire e verificare il vantaggio riservato alle iscritte agli studi'],
  ['Il tuo nome visualizzato, la foto del profilo se aggiunta, i post, i commenti, l’attività nei gruppi e le segnalazioni', 'Gestire la community delle iscritte e moderare i contenuti, esaminare le segnalazioni e tutelare le iscritte', 'Contratto per le funzioni della community. Legittimo interesse a mantenere sicura la community'],
  ['I tuoi messaggi all’assistenza o alla tua istruttrice, e i dati della sessione come il nome visualizzato, il video della fotocamera o l’audio del microfono se attivati, e la chat se utilizzata', 'Rispondere alle domande e alle richieste di assistenza e svolgere le lezioni in diretta o le sessioni private', 'Contratto per l’assistenza alle iscritte e le sessioni. Legittimo interesse a rispondere alle richieste generali'],
  ['Informazioni tecniche come l’indirizzo IP, il tipo di dispositivo e di browser, l’attività di accesso e i registri degli errori', 'Mantenere sicura l’app, prevenire abusi e individuare i guasti', 'Legittimo interesse a gestire e proteggere il servizio'],
  ['Il tuo indirizzo email e le preferenze di marketing', 'Inviare le offerte che accetti di ricevere e registrare le tue scelte', 'Consenso per il marketing facoltativo. Legittimo interesse a conservare traccia della tua disiscrizione'],
  ['Informazioni analitiche facoltative, come le schermate visitate o le interazioni con l’app', 'Capire come le iscritte usano il servizio e individuare miglioramenti', 'Consenso, quando chiediamo di usare strumenti analitici facoltativi'],
];

export function PrivacyIt({ mail }: PrivacyProps) {
  return (
    <>
      <h2>Chi è responsabile delle tue informazioni?</h2>
      <p>Northwest Reformer Pilates Ltd, che opera come The BAYSE Club, è il titolare del trattamento delle informazioni personali oggetto di questa informativa. L’informativa si applica all’app e al sito web di BAYSE Club, compresi il tuo account, gli allenamenti on demand, le lezioni in diretta, il coaching privato e la community delle iscritte. Per domande o per esercitare i tuoi diritti, scrivi a {mail} oppure per posta a {COMPANY.name}, {COMPANY.office}. Numero di registrazione {COMPANY.number}. Trattiamo le tue informazioni personali secondo la normativa britannica applicabile in materia di protezione dei dati, compresi lo UK GDPR e il Data Protection Act 2018. L’informativa sulla privacy degli studi BAYSE spiega come BAYSE tratta le informazioni relative ai servizi in studio.</p>

      <h2>Che cosa raccogliamo e perché</h2>
      <PrivacyTable head={['Informazioni', 'Come le usiamo', 'La nostra base giuridica']} rows={ROWS} />
      <p>Riceviamo informazioni da te, dal tuo uso dell’app e, ove applicabile, da Stripe e dal gestore dello studio BAYSE che fornisce il tuo abbonamento. Alcuni dati dell’account e di pagamento ci servono per attivare un abbonamento a pagamento. Senza questi dati potremmo non riuscire a creare il tuo account o a gestire il tuo abbonamento.</p>

      <h2>Informazioni sulla salute e sessioni private</h2>
      <p>Prima della tua prima lezione ti chiediamo di completare un breve controllo di salute (domande a risposta sì o no sulla tua salute) e di accettare i nostri termini su salute e sicurezza. Usiamo le tue risposte per aiutarti ad allenarti in sicurezza, e chiediamo il tuo consenso esplicito prima di conservarle. Le tue risposte possono essere viste solo da te e dagli amministratori di BAYSE. Se prenoti una sessione privata, alla tua istruttrice viene comunicato soltanto se ci hai segnalato un problema di salute, così che possa chiedertene; non vede le tue risposte. Le altre iscritte e gli inserzionisti non vedono mai queste informazioni. Ti chiediamo di confermare il controllo di salute ogni 12 mesi e conserviamo ogni registrazione datata finché il tuo account è aperto, e in seguito solo se necessario per un’azione legale.</p>
      <p>Se scegli di condividere informazioni su un infortunio, una gravidanza, una condizione medica o un’altra questione di salute tramite un modulo privato di valutazione o di coaching, le usiamo per parlare di esercizi o adattamenti adatti. Chiediamo il tuo consenso esplicito prima di usare queste informazioni a tale scopo. Puoi revocarlo in qualsiasi momento scrivendo a {SUPPORT_EMAIL}. La revoca vale per l’uso futuro e può incidere sulle indicazioni che possiamo offrirti. Condividiamo i dettagli pertinenti con l’istruttrice che ti segue, ove necessario a tale scopo.</p>
      <p>Quando partecipi a una lezione di gruppo in diretta, le altre partecipanti possono vedere il tuo nome visualizzato e il tuo video, sentirti se il microfono è attivo e leggere i messaggi che condividi con il gruppo. Il coaching privato si svolge su Zoom. Se una sessione deve essere registrata, spieghiamo la finalità, la base giuridica, chi potrà vederla e il periodo di conservazione prima che inizi la registrazione.</p>

      <h2>Pagamenti, fornitori di servizi e visibilità nella community</h2>
      <p>Stripe gestisce i pagamenti con carta. The BAYSE Club riceve informazioni su pagamenti e abbonamenti, come lo stato delle transazioni, gli importi e le date di rinnovo. Stripe tratta i dati completi della carta attraverso il proprio servizio di pagamento. Leggi l’<a href="https://stripe.com/gb/privacy" className="underline">informativa sulla privacy di Stripe</a>.</p>
      <p>Condividiamo le informazioni, ove necessario, con le istruttrici e con i fornitori che ci aiutano a gestire l’app, tra cui Netlify per l’hosting, Supabase per gli account e l’archiviazione dei dati, Zoom per le sessioni video, e fornitori di email transazionali o di distribuzione video. Possiamo inoltre condividere informazioni pertinenti con i nostri commercialisti, consulenti professionali o con le autorità, ove necessario per il loro lavoro o richiesto dalla legge.</p>
      <p>Il tuo nome visualizzato, la foto del profilo se aggiunta e i tuoi contributi nella community possono essere visibili alle altre iscritte che hanno accesso all’area in cui li condividi. Per le informazioni sulla salute usa i nostri canali privati di contatto o di coaching.</p>

      <h2>Trasferimenti internazionali</h2>
      <p>Alcuni fornitori possono conservare informazioni personali al di fuori del Regno Unito o accedervi dall’estero. Quando la normativa britannica sulla protezione dei dati richiede garanzie, ci basiamo su una decisione di adeguatezza del Regno Unito o su garanzie contrattuali come lo UK International Data Transfer Agreement o lo UK Addendum alle clausole contrattuali tipo dell’UE, a seconda dei casi. Puoi contattarci per conoscere le garanzie che si applicano alle tue informazioni.</p>

      <h2>Come proteggiamo le tue informazioni</h2>
      <p>Adottiamo misure tecniche e organizzative per proteggere le informazioni personali e limitiamo l’accesso alle persone che ne hanno bisogno per fornire, assistere o proteggere il servizio.</p>

      <h2>Per quanto tempo conserviamo le informazioni</h2>
      <p>Conserviamo i dati dell’account, delle prenotazioni e degli allenamenti finché servono a fornirti l’abbonamento. Dopo la chiusura conserviamo solo le informazioni necessarie per uno scopo specifico, come la contabilità, la risposta a richieste ancora aperte, la sicurezza o le azioni legali. Stabiliamo per quanto tempo conservarle considerando il motivo per cui sono state raccolte, gli obblighi di legge applicabili ed eventuali controversie in corso.</p>
      <p>Riesaminiamo le informazioni sulla salute rispetto alla finalità di coaching o di sicurezza per cui sono state raccolte e le conserviamo solo finché servono a tale finalità, salvo che sussista un diverso motivo legittimo. Quando ti disiscrivi dal marketing, possiamo conservare traccia della tua scelta per poterla rispettare. Quando le informazioni non servono più, le cancelliamo o le rendiamo anonime ove opportuno.</p>

      <h2>Cookie e messaggi</h2>
      <p>Usiamo cookie essenziali e sistemi simili di archiviazione nel browser per funzioni come l’accesso e la sicurezza della tua sessione. Tra questi c’è un identificativo casuale del dispositivo che ci permette di limitare quanti dispositivi possono usare un abbonamento; non è usato per pubblicità o tracciamento. Quando è richiesto il consenso per tecnologie facoltative di analisi o pubblicità, lo chiediamo prima di usarle. Se l’app usa un tracciamento facoltativo che richiede il consenso, puoi rivedere le tue scelte e revocare il consenso dai controlli dei cookie.</p>
      <p>Puoi disiscriverti dal marketing con il link presente nelle nostre email o contattandoci. Continuerai a ricevere i messaggi di servizio relativi al tuo account, ai pagamenti e alle prenotazioni.</p>

      <h2>I tuoi diritti in materia di privacy</h2>
      <p>Puoi chiedere di accedere alle tue informazioni personali, di correggerle, cancellarle, limitarne l’uso o riceverne una copia portabile, quando questi diritti si applicano. Puoi revocare il consenso in qualsiasi momento quando ci basiamo su di esso.</p>
      <p>Puoi opporti al marketing diretto in qualsiasi momento. Puoi anche opporti al trattamento basato sul legittimo interesse.</p>

      <h2>Aggiornare o eliminare le tue informazioni</h2>
      <p>Puoi aggiornare nell’app i dati dell’account a tua disposizione. Per assistenza o per chiedere l’eliminazione dell’account, scrivi a {SUPPORT_EMAIL}. Potremmo dover verificare la tua identità prima di dare seguito a una richiesta. Ti spieghiamo se dobbiamo conservare informazioni per un motivo legittimo, come obblighi contabili o un’azione legale in corso. La revoca del consenso non pregiudica il trattamento che era lecito prima della revoca.</p>

      <h2>Reclami</h2>
      <p>Se hai dubbi su come trattiamo le tue informazioni, scrivi a {SUPPORT_EMAIL}. Puoi anche presentare reclamo all’<a href="https://ico.org.uk/make-a-complaint/" className="underline">Information Commissioner’s Office</a>, l’autorità britannica per la protezione dei dati.</p>
    </>
  );
}
