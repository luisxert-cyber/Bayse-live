// German translation of the Privacy Policy (app/privacy/page.tsx). Keep it in step with the English, section for section.
import { COMPANY, SUPPORT_EMAIL } from '@/lib/site/offer';
import { PrivacyTable, type LegalMeta, type PrivacyProps } from './shared';

export const privacyMetaDe: LegalMeta = {
  title: 'Datenschutzerklärung',
  heading: 'Datenschutzerklärung von The BAYSE Club',
  updated: 'Zuletzt aktualisiert: 19. November 2026',
  note: 'Dies ist eine Übersetzung zu deiner Information. Weicht sie von der englischen Fassung ab, gilt die englische Fassung.',
};

const ROWS: [string, string, string][] = [
  ['Dein Name, deine E-Mail-Adresse, Anmeldedaten, dein Profil und deine Antworten beim Einstieg, etwa zu deiner Pilates-Erfahrung und deinen Trainingsvorlieben', 'Dein Konto einrichten und verwalten, deine Mitgliedschaft bereitstellen und dein Erlebnis persönlich gestalten', 'Vertrag'],
  ['Deine Mitgliedschaft, Buchungen, Teilnahme und Aktivität in der App, etwa abgeschlossene Workouts', 'Workouts auf Abruf, Live-Kurse und Coaching bereitstellen, Fortschritte festhalten und Mitteilungen zu Konto oder Buchungen senden', 'Vertrag'],
  ['Deine Rechnungsdaten, Zahlungsstatus, Transaktionen, Erstattungen und Rechnungen', 'Zahlungen über Stripe abwickeln und dein Abo verwalten. Unterlagen für Steuer und Buchhaltung aufbewahren', 'Vertrag und rechtliche Verpflichtung'],
  ['Der Status deiner Studio-Mitgliedschaft und Kontokennungen, die der BAYSE Studiobetreiber übermittelt oder die mit deinen Angaben abgeglichen werden', 'Den Zugang prüfen und aufrechterhalten, der in einer berechtigenden BAYSE Studio-Mitgliedschaft enthalten ist', 'Berechtigtes Interesse an der Bereitstellung und Prüfung des Vorteils für Studio-Mitglieder'],
  ['Dein Anzeigename, dein Profilfoto, falls hinzugefügt, deine Beiträge, Kommentare, Gruppenaktivität und Meldungen', 'Die Mitglieder-Community betreiben und Inhalte moderieren, Meldungen prüfen und Mitglieder schützen', 'Vertrag für die Community-Funktionen. Berechtigtes Interesse an einer sicheren Community'],
  ['Deine Nachrichten an die Hilfe oder an deine Trainerin sowie Sitzungsdaten wie dein Anzeigename, dein Kamera- oder Mikrofonsignal, falls aktiviert, und der Chat, falls genutzt', 'Anfragen beantworten, Hilfeanfragen bearbeiten und Live-Kurse oder Einzelstunden durchführen', 'Vertrag für Mitgliederhilfe und Sitzungen. Berechtigtes Interesse an der Beantwortung allgemeiner Anfragen'],
  ['Technische Informationen wie deine IP-Adresse, Geräte- und Browsertyp, Anmeldeaktivität und Fehlerprotokolle', 'Die App sicher halten, Missbrauch verhindern und Fehler finden', 'Berechtigtes Interesse am Betrieb und Schutz des Dienstes'],
  ['Deine E-Mail-Adresse und deine Marketing-Einstellungen', 'Angebote senden, deren Erhalt du zugestimmt hast, und deine Entscheidungen festhalten', 'Einwilligung für optionales Marketing. Berechtigtes Interesse daran, deine Abmeldung zu dokumentieren'],
  ['Optionale Analysedaten, etwa aufgerufene Bildschirme oder Interaktionen mit der App', 'Verstehen, wie Mitglieder den Dienst nutzen, und Verbesserungen erkennen', 'Einwilligung, wo wir um die Nutzung optionaler Analysen bitten'],
];

export function PrivacyDe({ mail }: PrivacyProps) {
  return (
    <>
      <h2>Wer ist für deine Daten verantwortlich?</h2>
      <p>Northwest Reformer Pilates Ltd, tätig unter dem Namen The BAYSE Club, ist Verantwortlicher für die personenbezogenen Daten, die unter diese Erklärung fallen. Diese Erklärung gilt für die App und die Website von BAYSE Club, einschließlich deines Kontos, der Workouts auf Abruf, der Live-Kurse, des privaten Coachings und der Mitglieder-Community. Bei Fragen oder um deine Datenschutzrechte auszuüben, schreibe an {mail} oder per Post an {COMPANY.name}, {COMPANY.office}. Handelsregisternummer {COMPANY.number}. Wir verarbeiten deine personenbezogenen Daten nach dem geltenden Datenschutzrecht des Vereinigten Königreichs, einschließlich der UK GDPR und des Data Protection Act 2018. Die Datenschutzerklärung der BAYSE Studios erläutert, wie BAYSE Daten zu Leistungen im Studio verarbeitet.</p>

      <h2>Was wir erheben und warum</h2>
      <PrivacyTable head={['Daten', 'Wofür wir sie nutzen', 'Unsere Rechtsgrundlage']} rows={ROWS} />
      <p>Wir erhalten Daten von dir, aus deiner Nutzung der App und gegebenenfalls von Stripe und dem BAYSE Studiobetreiber, der deine Mitgliedschaft bereitstellt. Bestimmte Konto- und Zahlungsdaten benötigen wir, um eine kostenpflichtige Mitgliedschaft einzurichten. Ohne diese Daten können wir dein Konto möglicherweise nicht anlegen oder dein Abo nicht abwickeln.</p>

      <h2>Gesundheitsdaten und Einzelstunden</h2>
      <p>Vor deinem ersten Kurs bitten wir dich, einen kurzen Gesundheitscheck auszufüllen (Ja-/Nein-Fragen zu deiner Gesundheit) und unseren Bedingungen zu Gesundheit und Sicherheit zuzustimmen. Wir nutzen deine Antworten, um dir sicheres Training zu ermöglichen, und bitten um deine ausdrückliche Einwilligung, bevor wir sie speichern. Deine Antworten können nur du und die Administratoren von BAYSE sehen. Wenn du eine Einzelstunde buchst, erfährt deine Trainerin nur, ob du uns eine gesundheitliche Einschränkung mitgeteilt hast, damit sie dich danach fragen kann; deine Antworten sieht sie nicht. Andere Mitglieder und Werbetreibende sehen diese Daten nie. Wir bitten dich, den Gesundheitscheck alle 12 Monate zu bestätigen, und bewahren jeden datierten Eintrag auf, solange dein Konto besteht, danach nur, soweit dies für einen Rechtsanspruch erforderlich ist.</p>
      <p>Wenn du über ein privates Screening- oder Coaching-Formular Angaben zu einer Verletzung, einer Schwangerschaft, einer Erkrankung oder einem anderen Gesundheitsthema machst, nutzen wir sie, um geeignete Übungen oder Anpassungen zu besprechen. Wir bitten um deine ausdrückliche Einwilligung, bevor wir diese Daten zu diesem Zweck verwenden. Du kannst sie jederzeit per E-Mail an {SUPPORT_EMAIL} widerrufen. Der Widerruf gilt für die künftige Nutzung und kann sich auf die Beratung auswirken, die wir anbieten können. Relevante Angaben geben wir an die Trainerin weiter, die dich betreut, soweit dies für diesen Zweck nötig ist.</p>
      <p>Wenn du an einem Live-Gruppenkurs teilnimmst, können andere Teilnehmerinnen deinen Anzeigenamen und dein Video sehen, dich hören, wenn dein Mikrofon aktiviert ist, und Nachrichten lesen, die du mit der Gruppe teilst. Privates Coaching findet über Zoom statt. Soll eine Sitzung aufgezeichnet werden, erklären wir vor Beginn der Aufzeichnung Zweck, Rechtsgrundlage, wer sie sehen kann und die Aufbewahrungsdauer.</p>

      <h2>Zahlungen, Dienstleister und Sichtbarkeit in der Community</h2>
      <p>Stripe wickelt Kartenzahlungen ab. The BAYSE Club erhält Zahlungs- und Abodaten wie Transaktionsstatus, Beträge und Verlängerungsdaten. Die vollständigen Kartendaten verarbeitet Stripe über seinen Zahlungsdienst. Lies die <a href="https://stripe.com/gb/privacy" className="underline">Datenschutzerklärung von Stripe</a>.</p>
      <p>Wir geben Daten, soweit erforderlich, an Trainerinnen und an Anbieter weiter, die uns beim Betrieb der App unterstützen, darunter Netlify für das Hosting, Supabase für Konten und Datenspeicherung, Zoom für Videositzungen sowie Anbieter für Transaktions-E-Mails oder Videobereitstellung. Außerdem können wir relevante Daten an unsere Steuerberater, fachlichen Berater oder Behörden weitergeben, soweit dies für deren Arbeit erforderlich oder gesetzlich vorgeschrieben ist.</p>
      <p>Dein Anzeigename, dein Profilfoto, falls hinzugefügt, und deine Beiträge in der Community können für andere Mitglieder sichtbar sein, die Zugang zu dem Bereich haben, in dem du sie teilst. Nutze für Gesundheitsdaten unsere privaten Kontakt- oder Coaching-Kanäle.</p>

      <h2>Internationale Übermittlungen</h2>
      <p>Manche Anbieter können personenbezogene Daten außerhalb des Vereinigten Königreichs speichern oder darauf zugreifen. Wo das Datenschutzrecht des Vereinigten Königreichs Schutzmaßnahmen verlangt, stützen wir uns auf eine Angemessenheitsregelung des Vereinigten Königreichs oder auf vertragliche Garantien wie das UK International Data Transfer Agreement oder das UK Addendum zu den EU-Standardvertragsklauseln, je nach Fall. Du kannst uns nach den Schutzmaßnahmen fragen, die für deine Daten gelten.</p>

      <h2>Wie wir deine Daten schützen</h2>
      <p>Wir setzen technische und organisatorische Maßnahmen ein, um personenbezogene Daten zu schützen, und beschränken den Zugriff auf Personen, die ihn benötigen, um den Dienst bereitzustellen, zu betreuen oder zu schützen.</p>

      <h2>Wie lange wir Daten aufbewahren</h2>
      <p>Konto-, Buchungs- und Trainingsdaten bewahren wir auf, solange sie für deine Mitgliedschaft benötigt werden. Nach der Schließung bewahren wir nur Daten auf, die für einen bestimmten Zweck nötig sind, etwa für die Buchhaltung, die Bearbeitung offener Anfragen, die Sicherheit oder Rechtsansprüche. Wie lange wir sie aufbewahren, richtet sich nach dem Grund der Erhebung, den geltenden gesetzlichen Anforderungen und einem etwaigen laufenden Streitfall.</p>
      <p>Gesundheitsdaten prüfen wir im Hinblick auf den Coaching- oder Sicherheitszweck, zu dem sie erhoben wurden, und bewahren sie nur so lange auf, wie sie dafür benötigt werden, sofern kein anderer rechtmäßiger Grund besteht. Wenn du dich vom Marketing abmeldest, können wir deine Abmeldung dokumentieren, um sie zu beachten. Werden Daten nicht mehr benötigt, löschen wir sie oder anonymisieren sie, wo das angemessen ist.</p>

      <h2>Cookies und Nachrichten</h2>
      <p>Wir verwenden notwendige Cookies und ähnliche Speicher im Browser für Funktionen wie die Anmeldung und die Sicherheit deiner Sitzung. Dazu gehört eine zufällige Gerätekennung, mit der wir begrenzen, wie viele Geräte eine Mitgliedschaft nutzen können; sie wird nicht für Werbung oder Tracking verwendet. Wo für optionale Analyse- oder Werbetechnologien eine Einwilligung erforderlich ist, fragen wir, bevor wir sie einsetzen. Nutzt die App optionales Tracking, das eine Einwilligung erfordert, kannst du deine Auswahl in den Cookie-Einstellungen prüfen und die Einwilligung widerrufen.</p>
      <p>Vom Marketing kannst du dich über den Link in unseren E-Mails oder durch eine Nachricht an uns abmelden. Servicemitteilungen zu deinem Konto, deinen Zahlungen und Buchungen erhältst du weiterhin.</p>

      <h2>Deine Datenschutzrechte</h2>
      <p>Du kannst Auskunft über deine personenbezogenen Daten verlangen, sie berichtigen oder löschen lassen, ihre Nutzung einschränken oder eine übertragbare Kopie erhalten, soweit diese Rechte gelten. Eine Einwilligung kannst du jederzeit widerrufen, wenn wir uns darauf stützen.</p>
      <p>Direktmarketing kannst du jederzeit widersprechen. Du kannst auch einer Verarbeitung widersprechen, die auf berechtigten Interessen beruht.</p>

      <h2>Deine Daten aktualisieren oder löschen</h2>
      <p>Die Kontodaten, die dir in der App zur Verfügung stehen, kannst du dort aktualisieren. Für Hilfe oder um die Löschung deines Kontos zu beantragen, schreibe an {SUPPORT_EMAIL}. Möglicherweise müssen wir deine Identität prüfen, bevor wir eine Anfrage bearbeiten. Wir erklären, wenn wir Daten aus einem rechtmäßigen Grund aufbewahren müssen, etwa wegen Buchhaltungspflichten oder eines laufenden Rechtsanspruchs. Der Widerruf einer Einwilligung berührt nicht die Verarbeitung, die vor dem Widerruf rechtmäßig war.</p>

      <h2>Beschwerden</h2>
      <p>Wenn du Bedenken hast, wie wir mit deinen Daten umgehen, schreibe an {SUPPORT_EMAIL}. Du kannst dich auch beim <a href="https://ico.org.uk/make-a-complaint/" className="underline">Information Commissioner’s Office</a> beschweren, der Datenschutzbehörde des Vereinigten Königreichs.</p>
    </>
  );
}
