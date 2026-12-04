// Dutch translation of the Privacy Policy (app/privacy/page.tsx). Keep it in step with the English, section for section.
import { COMPANY, SUPPORT_EMAIL } from '@/lib/site/offer';
import { PrivacyTable, type LegalMeta, type PrivacyProps } from './shared';

export const privacyMetaNl: LegalMeta = {
  title: 'Privacybeleid',
  heading: 'Privacybeleid van The BAYSE Club',
  updated: 'Laatst bijgewerkt: 19 november 2026',
  note: 'Dit is een vertaling voor jouw gemak. Als deze afwijkt van de Engelse versie, geldt de Engelse versie.',
};

const ROWS: [string, string, string][] = [
  ['Je naam, e-mailadres, inloggegevens, profiel en antwoorden bij de start, zoals je Pilateservaring en trainingsvoorkeuren', 'Je account aanmaken en beheren, je lidmaatschap leveren en je ervaring persoonlijk maken', 'Overeenkomst'],
  ['Je lidmaatschap, boekingen, aanwezigheid en activiteit in de app, zoals voltooide workouts', 'On-demand workouts, live lessen en coaching aanbieden, voortgang vastleggen en berichten over je account of boekingen sturen', 'Overeenkomst'],
  ['Je factuurgegevens, betaalstatus, transacties, terugbetalingen en facturen', 'Betalingen via Stripe verwerken en je abonnement beheren. Gegevens bewaren voor belasting en boekhouding', 'Overeenkomst en wettelijke verplichting'],
  ['De status van je studiolidmaatschap en accountkenmerken, aangeleverd door de exploitant van de BAYSE-studio of vergeleken met informatie die je ons geeft', 'De toegang controleren en behouden die hoort bij een BAYSE-studiolidmaatschap dat in aanmerking komt', 'Gerechtvaardigd belang bij het leveren en controleren van het voordeel voor studioleden'],
  ['Je weergavenaam, profielfoto als je die toevoegt, berichten, reacties, groepsactiviteit en meldingen', 'De ledencommunity laten draaien en content modereren, meldingen onderzoeken en leden beschermen', 'Overeenkomst voor de communityfuncties. Gerechtvaardigd belang bij een veilige community'],
  ['Je berichten aan hulp of aan je instructeur, en sessiegegevens zoals je weergavenaam, camera- of microfoonbeeld en -geluid als die aanstaan, en de chat als je die gebruikt', 'Vragen en hulpverzoeken beantwoorden en live lessen of privésessies verzorgen', 'Overeenkomst voor ledenhulp en sessies. Gerechtvaardigd belang bij het beantwoorden van algemene vragen'],
  ['Technische informatie zoals je IP-adres, type apparaat en browser, inlogactiviteit en foutlogboeken', 'De app veilig houden, misbruik voorkomen en storingen opsporen', 'Gerechtvaardigd belang bij het laten werken en beschermen van de dienst'],
  ['Je e-mailadres en marketingvoorkeuren', 'Aanbiedingen sturen waarvoor je toestemming geeft en je keuzes vastleggen', 'Toestemming voor optionele marketing. Gerechtvaardigd belang bij het bijhouden van je afmelding'],
  ['Optionele analysegegevens, zoals bezochte schermen of interacties met de app', 'Begrijpen hoe leden de dienst gebruiken en verbeteringen vinden', 'Toestemming, waar we vragen om optionele analyses te gebruiken'],
];

export function PrivacyNl({ mail }: PrivacyProps) {
  return (
    <>
      <h2>Wie is verantwoordelijk voor je gegevens?</h2>
      <p>Northwest Reformer Pilates Ltd, handelend onder de naam The BAYSE Club, is de verwerkingsverantwoordelijke voor de persoonsgegevens waarop dit beleid betrekking heeft. Dit beleid geldt voor de app en de website van BAYSE Club, inclusief je account, on-demand workouts, live lessen, privécoaching en de ledencommunity. Voor vragen of om je privacyrechten uit te oefenen mail je naar {mail} of schrijf je naar {COMPANY.name}, {COMPANY.office}. Ondernemingsnummer {COMPANY.number}. We verwerken je persoonsgegevens volgens de toepasselijke Britse wetgeving voor gegevensbescherming, waaronder de UK GDPR en de Data Protection Act 2018. Het privacybeleid van de BAYSE-studio’s legt uit hoe BAYSE omgaat met gegevens over diensten in de studio.</p>

      <h2>Wat we verzamelen en waarom</h2>
      <PrivacyTable head={['Gegevens', 'Hoe we ze gebruiken', 'Onze rechtsgrond']} rows={ROWS} />
      <p>We krijgen gegevens van jou, uit je gebruik van de app en, waar van toepassing, van Stripe en van de exploitant van de BAYSE-studio die je lidmaatschap levert. Bepaalde account- en betaalgegevens hebben we nodig om een betaald lidmaatschap op te zetten. Zonder die gegevens kunnen we je account mogelijk niet aanmaken of je abonnement niet verwerken.</p>

      <h2>Gezondheidsgegevens en privésessies</h2>
      <p>Vóór je eerste les vragen we je een korte gezondheidscheck in te vullen (ja-neevragen over je gezondheid) en akkoord te gaan met onze voorwaarden voor gezondheid en veiligheid. We gebruiken je antwoorden om je te helpen veilig te bewegen, en we vragen je uitdrukkelijke toestemming voordat we ze opslaan. Je antwoorden zijn alleen zichtbaar voor jou en voor de beheerders van BAYSE. Als je een privésessie boekt, krijgt je instructeur alleen te horen of je ons een gezondheidsprobleem hebt gemeld, zodat die ernaar kan vragen; je antwoorden ziet de instructeur niet. Andere leden en adverteerders zien deze gegevens nooit. We vragen je de gezondheidscheck elke 12 maanden te bevestigen en bewaren elke gedateerde registratie zolang je account open is, en daarna alleen als dat nodig is voor een rechtsvordering.</p>
      <p>Als je ervoor kiest om via een privéformulier voor screening of coaching informatie te delen over een blessure, zwangerschap, medische aandoening of een ander gezondheidsonderwerp, gebruiken we die om geschikte oefeningen of aanpassingen te bespreken. We vragen je uitdrukkelijke toestemming voordat we deze gegevens daarvoor gebruiken. Je kunt die op elk moment intrekken door te mailen naar {SUPPORT_EMAIL}. Het intrekken geldt voor toekomstig gebruik en kan invloed hebben op de begeleiding die we kunnen bieden. We delen relevante gegevens met de instructeur die je begeleidt waar dat voor dit doel nodig is.</p>
      <p>Als je meedoet aan een live groepsles, kunnen andere deelnemers je weergavenaam en video zien, je horen als je microfoon aanstaat en berichten lezen die je met de groep deelt. Privécoaching vindt plaats via Zoom. Als een sessie wordt opgenomen, leggen we vóór het begin van de opname het doel, de rechtsgrond, wie de opname kan bekijken en de bewaartermijn uit.</p>

      <h2>Betalingen, dienstverleners en zichtbaarheid in de community</h2>
      <p>Stripe verwerkt kaartbetalingen. The BAYSE Club ontvangt betaal- en abonnementsgegevens zoals transactiestatus, bedragen en verlengingsdata. Stripe verwerkt de volledige kaartgegevens via zijn betaaldienst. Lees het <a href="https://stripe.com/gb/privacy" className="underline">privacybeleid van Stripe</a>.</p>
      <p>We delen gegevens waar nodig met instructeurs en met aanbieders die ons helpen de app te laten draaien, waaronder Netlify voor hosting, Supabase voor accounts en gegevensopslag, Zoom voor videosessies, en aanbieders van transactionele e-mail of videolevering. We kunnen ook relevante gegevens delen met onze accountants, professionele adviseurs of autoriteiten waar dat nodig is voor hun werk of wettelijk verplicht is.</p>
      <p>Je weergavenaam, je profielfoto als je die toevoegt en je bijdragen in de community kunnen zichtbaar zijn voor andere leden met toegang tot de plek waar je ze deelt. Gebruik voor gezondheidsgegevens onze privékanalen voor contact of coaching.</p>

      <h2>Internationale doorgiften</h2>
      <p>Sommige aanbieders kunnen persoonsgegevens buiten het Verenigd Koninkrijk opslaan of daar toegang toe hebben. Waar de Britse wetgeving voor gegevensbescherming waarborgen vereist, gebruiken we een Brits adequaatheidsbesluit of contractuele waarborgen zoals de UK International Data Transfer Agreement of het UK Addendum bij de standaardcontractbepalingen van de EU, afhankelijk van de situatie. Je kunt contact met ons opnemen voor de waarborgen die voor jouw gegevens gelden.</p>

      <h2>Hoe we je gegevens beschermen</h2>
      <p>We nemen technische en organisatorische maatregelen om persoonsgegevens te beschermen en beperken de toegang tot mensen die die nodig hebben om de dienst te leveren, te ondersteunen of te beschermen.</p>

      <h2>Hoe lang we gegevens bewaren</h2>
      <p>We bewaren account-, boekings- en trainingsgegevens zolang ze nodig zijn om je lidmaatschap te leveren. Na het sluiten bewaren we alleen gegevens die nodig zijn voor een specifiek doel, zoals de boekhouding, het afhandelen van openstaande verzoeken, beveiliging of rechtsvorderingen. Hoe lang we ze bewaren bepalen we aan de hand van de reden waarom ze zijn verzameld, de toepasselijke wettelijke eisen en een eventueel lopend geschil.</p>
      <p>We toetsen gezondheidsgegevens aan het coaching- of veiligheidsdoel waarvoor ze zijn verzameld en bewaren ze alleen zolang ze daarvoor nodig zijn, tenzij er een andere rechtmatige reden is. Als je je afmeldt voor marketing, kunnen we je afmelding vastleggen zodat we die kunnen respecteren. Als gegevens niet meer nodig zijn, verwijderen we ze of maken we ze waar passend anoniem.</p>

      <h2>Cookies en berichten</h2>
      <p>We gebruiken essentiële cookies en vergelijkbare browseropslag voor functies zoals inloggen en het beveiligen van je sessie. Daaronder valt een willekeurige apparaatcode waarmee we beperken hoeveel apparaten één lidmaatschap kunnen gebruiken; die wordt niet gebruikt voor advertenties of tracking. Waar toestemming nodig is voor optionele analyse- of advertentietechnologie, vragen we die voordat we ze gebruiken. Als de app optionele tracking gebruikt waarvoor toestemming nodig is, kun je je keuzes bekijken en je toestemming intrekken via de cookie-instellingen.</p>
      <p>Je kunt je afmelden voor marketing via de link in onze e-mails of door contact met ons op te nemen. Je blijft serviceberichten ontvangen over je account, betalingen en boekingen.</p>

      <h2>Je privacyrechten</h2>
      <p>Je kunt vragen om inzage in je persoonsgegevens, om ze te corrigeren, te wissen, het gebruik ervan te beperken of een overdraagbare kopie te ontvangen, waar deze rechten gelden. Je kunt je toestemming op elk moment intrekken waar we ons daarop baseren.</p>
      <p>Je kunt op elk moment bezwaar maken tegen direct marketing. Je kunt ook bezwaar maken tegen verwerking op basis van een gerechtvaardigd belang.</p>

      <h2>Je gegevens bijwerken of verwijderen</h2>
      <p>De accountgegevens die voor jou beschikbaar zijn, kun je in de app bijwerken. Voor hulp of om verwijdering van je account aan te vragen mail je naar {SUPPORT_EMAIL}. Mogelijk moeten we je identiteit controleren voordat we een verzoek uitvoeren. We leggen uit of we gegevens moeten bewaren om een rechtmatige reden, zoals boekhoudverplichtingen of een lopende rechtsvordering. Het intrekken van toestemming heeft geen invloed op verwerking die rechtmatig was voordat je die introk.</p>

      <h2>Klachten</h2>
      <p>Heb je zorgen over hoe we met je gegevens omgaan, mail dan naar {SUPPORT_EMAIL}. Je kunt ook een klacht indienen bij de <a href="https://ico.org.uk/make-a-complaint/" className="underline">Information Commissioner’s Office</a>, de Britse toezichthouder voor gegevensbescherming.</p>
    </>
  );
}
