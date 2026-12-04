// French translation of the Privacy Policy (app/privacy/page.tsx). Keep it in step with the English, section for section.
import { COMPANY, SUPPORT_EMAIL } from '@/lib/site/offer';
import { PrivacyTable, type LegalMeta, type PrivacyProps } from './shared';

export const privacyMetaFr: LegalMeta = {
  title: 'Politique de confidentialité',
  heading: 'Politique de confidentialité de The BAYSE Club',
  updated: 'Dernière mise à jour : 19 novembre 2026',
  note: 'Ceci est une traduction fournie pour ton confort. En cas de différence avec la version anglaise, la version anglaise s’applique.',
};

const ROWS: [string, string, string][] = [
  ['Ton nom, ton e-mail, tes identifiants, ton profil et tes réponses à l’inscription, comme ton expérience du Pilates et tes préférences d’entraînement', 'Créer et gérer ton compte, fournir ton abonnement et personnaliser ton expérience', 'Contrat'],
  ['Ton abonnement, tes réservations, ta participation et ton activité dans l’appli, comme les séances terminées', 'Fournir les séances à la demande, les cours en direct et le coaching, enregistrer tes progrès et envoyer des informations sur ton compte ou tes réservations', 'Contrat'],
  ['Tes informations de facturation, l’état des paiements, les transactions, les remboursements et les factures', 'Traiter les paiements via Stripe et gérer ton abonnement. Conserver des registres à des fins fiscales et comptables', 'Contrat et obligation légale'],
  ['Le statut de ton abonnement studio et les identifiants de ton compte, fournis par l’exploitant du studio BAYSE ou rapprochés des informations que tu nous donnes', 'Vérifier et maintenir l’accès inclus dans un abonnement studio BAYSE éligible', 'Intérêt légitime à fournir et à vérifier l’avantage réservé aux membres des studios'],
  ['Ton nom affiché, ta photo de profil si tu en ajoutes une, tes publications, commentaires, activité dans les groupes et signalements', 'Animer la communauté des membres et modérer les contenus, examiner les signalements et protéger les membres', 'Contrat pour les fonctionnalités de communauté. Intérêt légitime à préserver la sécurité de la communauté'],
  ['Tes messages à l’aide ou à ton instructrice, et les informations de séance comme ton nom affiché, l’image de ta caméra ou le son de ton micro s’ils sont activés, et le chat s’il est utilisé', 'Répondre aux questions et aux demandes d’aide, et assurer les cours en direct ou les séances privées', 'Contrat pour l’aide aux membres et les séances. Intérêt légitime à répondre aux demandes générales'],
  ['Des informations techniques comme ton adresse IP, le type d’appareil et de navigateur, l’activité de connexion et les journaux d’erreurs', 'Sécuriser l’appli, prévenir les abus et diagnostiquer les pannes', 'Intérêt légitime à exploiter et à protéger le service'],
  ['Ton adresse e-mail et tes préférences marketing', 'Envoyer les offres que tu acceptes de recevoir et enregistrer tes choix', 'Consentement pour le marketing facultatif. Intérêt légitime à conserver une trace de ton refus'],
  ['Des informations d’analyse facultatives, comme les écrans consultés ou les interactions avec l’appli', 'Comprendre comment les membres utilisent le service et repérer des améliorations', 'Consentement lorsque nous demandons à utiliser des outils d’analyse facultatifs'],
];

export function PrivacyFr({ mail }: PrivacyProps) {
  return (
    <>
      <h2>Qui est responsable de tes informations ?</h2>
      <p>Northwest Reformer Pilates Ltd, exerçant sous le nom The BAYSE Club, est le responsable du traitement des informations personnelles couvertes par cette politique. Cette politique s’applique à l’appli et au site web de BAYSE Club, y compris ton compte, les séances à la demande, les cours en direct, le coaching privé et la communauté des membres. Pour toute question ou pour exercer tes droits, écris à {mail} ou par courrier à {COMPANY.name}, {COMPANY.office}. Numéro d’immatriculation {COMPANY.number}. Nous traitons tes informations personnelles conformément au droit britannique applicable en matière de protection des données, notamment le UK GDPR et le Data Protection Act 2018. La politique de confidentialité des studios BAYSE explique comment BAYSE traite les informations relatives aux services en studio.</p>

      <h2>Ce que nous collectons et pourquoi</h2>
      <PrivacyTable head={['Informations', 'Comment nous les utilisons', 'Notre base légale']} rows={ROWS} />
      <p>Nous obtenons des informations auprès de toi, à partir de ton utilisation de l’appli et, le cas échéant, auprès de Stripe et de l’exploitant du studio BAYSE qui fournit ton abonnement. Certaines informations de compte et de paiement nous sont nécessaires pour mettre en place un abonnement payant. Sans elles, nous pourrions ne pas pouvoir créer ton compte ou traiter ton abonnement.</p>

      <h2>Informations de santé et séances privées</h2>
      <p>Avant ton premier cours, nous te demandons de remplir un court bilan de santé (des questions par oui ou par non sur ta santé) et d’accepter nos conditions de santé et de sécurité. Nous utilisons tes réponses pour t’aider à pratiquer en toute sécurité, et nous te demandons ton consentement explicite avant de les enregistrer. Tes réponses ne peuvent être vues que par toi et par les administrateurs de BAYSE. Si tu réserves une séance privée, ton instructrice est seulement informée du fait que tu nous as signalé un problème de santé, afin de pouvoir t’en parler ; elle ne voit pas tes réponses. Les autres membres et les annonceurs ne voient jamais ces informations. Nous te demandons de confirmer le bilan de santé tous les 12 mois et conservons chaque enregistrement daté tant que ton compte est ouvert, puis seulement si cela est nécessaire dans le cadre d’une action en justice.</p>
      <p>Si tu choisis de partager des informations sur une blessure, une grossesse, un problème médical ou une autre question de santé dans un formulaire privé de bilan ou de coaching, nous les utilisons pour discuter des exercices ou des adaptations qui conviennent. Nous te demandons ton consentement explicite avant d’utiliser ces informations à cette fin. Tu peux le retirer à tout moment en écrivant à {SUPPORT_EMAIL}. Le retrait vaut pour l’avenir et peut avoir une incidence sur les conseils que nous pouvons te donner. Nous partageons les informations utiles avec l’instructrice qui t’accompagne lorsque cela est nécessaire à cette fin.</p>
      <p>Lorsque tu rejoins un cours collectif en direct, les autres participantes peuvent voir ton nom affiché et ta vidéo, t’entendre si ton micro est activé et lire les messages que tu partages avec le groupe. Le coaching privé a lieu sur Zoom. Si une séance doit être enregistrée, nous expliquons la finalité, la base légale, les personnes qui pourront la voir et la durée de conservation avant le début de l’enregistrement.</p>

      <h2>Paiements, prestataires et visibilité dans la communauté</h2>
      <p>Stripe gère les paiements par carte. The BAYSE Club reçoit des informations de paiement et d’abonnement telles que l’état des transactions, les montants et les dates de renouvellement. Stripe traite les données complètes de la carte par l’intermédiaire de son service de paiement. Consulte la <a href="https://stripe.com/gb/privacy" className="underline">politique de confidentialité de Stripe</a>.</p>
      <p>Nous partageons des informations, lorsque cela est nécessaire, avec les instructrices et les prestataires qui nous aident à faire fonctionner l’appli, notamment Netlify pour l’hébergement, Supabase pour les comptes et le stockage des données, Zoom pour les séances vidéo, ainsi que des prestataires d’e-mails transactionnels ou de diffusion vidéo. Nous pouvons aussi partager des informations utiles avec nos comptables, nos conseillers professionnels ou les autorités lorsque cela est nécessaire à leur mission ou exigé par la loi.</p>
      <p>Ton nom affiché, ta photo de profil si tu en ajoutes une et tes contributions dans la communauté peuvent être visibles par les autres membres ayant accès à l’espace où tu les partages. Utilise nos canaux privés de contact ou de coaching pour les informations de santé.</p>

      <h2>Transferts internationaux</h2>
      <p>Certains prestataires peuvent stocker des informations personnelles en dehors du Royaume-Uni ou y accéder depuis l’étranger. Lorsque le droit britannique de la protection des données exige des garanties, nous nous appuyons sur une décision d’adéquation britannique ou sur des garanties contractuelles telles que le UK International Data Transfer Agreement ou le UK Addendum aux clauses contractuelles types de l’UE, selon le cas. Tu peux nous contacter pour connaître les garanties qui s’appliquent à tes informations.</p>

      <h2>Comment nous protégeons tes informations</h2>
      <p>Nous appliquons des mesures techniques et organisationnelles pour protéger les informations personnelles et limitons l’accès aux personnes qui en ont besoin pour fournir, assister ou protéger le service.</p>

      <h2>Combien de temps nous conservons les informations</h2>
      <p>Nous conservons les données de compte, de réservation et d’entraînement tant qu’elles sont nécessaires à la fourniture de ton abonnement. Après la clôture, nous ne conservons que les informations nécessaires à une finalité précise, comme la comptabilité, la réponse aux demandes en cours, la sécurité ou les actions en justice. Nous fixons la durée de conservation en tenant compte de la raison de la collecte, des exigences légales applicables et de tout litige en cours.</p>
      <p>Nous réexaminons les informations de santé au regard de la finalité de coaching ou de sécurité pour laquelle elles ont été collectées et ne les conservons que tant qu’elles sont nécessaires à cette finalité, sauf autre motif légitime. Lorsque tu te désabonnes du marketing, nous pouvons conserver une trace de ton refus afin de le respecter. Lorsque les informations ne sont plus nécessaires, nous les supprimons ou les anonymisons le cas échéant.</p>

      <h2>Cookies et messages</h2>
      <p>Nous utilisons des cookies essentiels et un stockage similaire dans le navigateur pour des fonctions comme la connexion et la sécurité de ta session. Cela comprend un identifiant d’appareil aléatoire qui nous permet de limiter le nombre d’appareils pouvant utiliser un même abonnement ; il n’est pas utilisé pour la publicité ni le suivi. Lorsque le consentement est requis pour des technologies facultatives d’analyse ou de publicité, nous le demandons avant de les utiliser. Si l’appli utilise un suivi facultatif nécessitant un consentement, tu peux revoir tes choix et retirer ton consentement dans les réglages des cookies.</p>
      <p>Tu peux te désabonner du marketing grâce au lien présent dans nos e-mails ou en nous contactant. Tu continueras à recevoir les messages de service concernant ton compte, tes paiements et tes réservations.</p>

      <h2>Tes droits</h2>
      <p>Tu peux demander à accéder à tes informations personnelles, à les rectifier, à les effacer, à en limiter l’utilisation ou à en recevoir une copie portable lorsque ces droits s’appliquent. Tu peux retirer ton consentement à tout moment lorsque nous nous fondons sur celui-ci.</p>
      <p>Tu peux t’opposer au marketing direct à tout moment. Tu peux aussi t’opposer à un traitement fondé sur l’intérêt légitime.</p>

      <h2>Mettre à jour ou supprimer tes informations</h2>
      <p>Tu peux mettre à jour dans l’appli les informations de compte qui te sont accessibles. Pour obtenir de l’aide ou demander la suppression de ton compte, écris à {SUPPORT_EMAIL}. Nous pouvons avoir besoin de vérifier ton identité avant de donner suite à une demande. Nous t’expliquons si nous devons conserver des informations pour un motif légitime, comme des obligations comptables ou une action en justice en cours. Le retrait du consentement n’affecte pas le traitement qui était licite avant ce retrait.</p>

      <h2>Réclamations</h2>
      <p>Si tu as une inquiétude sur la façon dont nous traitons tes informations, écris à {SUPPORT_EMAIL}. Tu peux aussi introduire une réclamation auprès de l’<a href="https://ico.org.uk/make-a-complaint/" className="underline">Information Commissioner’s Office</a>, l’autorité britannique de protection des données.</p>
    </>
  );
}
