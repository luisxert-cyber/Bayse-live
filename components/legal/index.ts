// The translated legal pages, by language. English is the original and is written in the page itself.
import type { ComponentType } from 'react';
import type { Locale } from '@/lib/i18n/config';
import type { LegalMeta, PrivacyProps, TermsProps } from './shared';
import { TermsEs, termsMetaEs } from './terms-es';
import { TermsDe, termsMetaDe } from './terms-de';
import { TermsFr, termsMetaFr } from './terms-fr';
import { TermsIt, termsMetaIt } from './terms-it';
import { TermsNl, termsMetaNl } from './terms-nl';
import { PrivacyEs, privacyMetaEs } from './privacy-es';
import { PrivacyDe, privacyMetaDe } from './privacy-de';
import { PrivacyFr, privacyMetaFr } from './privacy-fr';
import { PrivacyIt, privacyMetaIt } from './privacy-it';
import { PrivacyNl, privacyMetaNl } from './privacy-nl';

type Translated<P> = Partial<Record<Locale, { meta: LegalMeta; Body: ComponentType<P> }>>;

export const TERMS: Translated<TermsProps> = {
  es: { meta: termsMetaEs, Body: TermsEs }, de: { meta: termsMetaDe, Body: TermsDe }, fr: { meta: termsMetaFr, Body: TermsFr },
  it: { meta: termsMetaIt, Body: TermsIt }, nl: { meta: termsMetaNl, Body: TermsNl },
};
export const PRIVACY: Translated<PrivacyProps> = {
  es: { meta: privacyMetaEs, Body: PrivacyEs }, de: { meta: privacyMetaDe, Body: PrivacyDe }, fr: { meta: privacyMetaFr, Body: PrivacyFr },
  it: { meta: privacyMetaIt, Body: PrivacyIt }, nl: { meta: privacyMetaNl, Body: PrivacyNl },
};

/** Community guidelines: short enough to keep in one place. */
export const GUIDELINES: Partial<Record<Locale, { title: string; updated: string; items: string[] }>> = {
  es: { title: 'Normas de la comunidad', updated: 'Última actualización: 18 de noviembre de 2026', items: [
    'Sé amable. Anima, y nunca compares cuerpos ni pesos.',
    'Cuida la seguridad: queda en lugares públicos y nunca compartas la dirección de tu casa ni los datos de otra persona.',
    'Nada de ventas, spam ni consejos médicos. Comparte experiencias, no diagnósticos.',
    'Respeta la privacidad. Lo que se comparte en un Circle se queda en el Circle.',
    'Denuncia cualquier cosa que te preocupe. Nuestro equipo de moderación revisa las denuncias y puede retirar contenido o restringir cuentas.',
  ] },
  de: { title: 'Community-Richtlinien', updated: 'Zuletzt aktualisiert: 18. November 2026', items: [
    'Sei freundlich. Ermutige andere und vergleiche niemals Körper oder Gewicht.',
    'Achte auf Sicherheit: Trefft euch an öffentlichen Orten und teile nie deine Wohnadresse oder die Daten anderer.',
    'Kein Verkauf, kein Spam, keine medizinischen Ratschläge. Teile Erfahrungen, keine Diagnosen.',
    'Respektiere die Privatsphäre. Was in einem Circle geteilt wird, bleibt im Circle.',
    'Melde alles, was dir Sorgen macht. Unser Moderationsteam prüft Meldungen und kann Inhalte entfernen oder Konten einschränken.',
  ] },
  fr: { title: 'Règles de la communauté', updated: 'Dernière mise à jour : 18 novembre 2026', items: [
    'Sois bienveillante. Encourage, ne compare jamais les corps ni les poids.',
    'Reste en sécurité : retrouvez-vous dans des lieux publics et ne partage jamais ton adresse ni les coordonnées de quelqu’un d’autre.',
    'Pas de vente, de spam ni de conseils médicaux. Partage des expériences, pas des diagnostics.',
    'Respecte la vie privée. Ce qui est partagé dans un Circle reste dans le Circle.',
    'Signale tout ce qui t’inquiète. Notre équipe de modération examine les signalements et peut retirer des contenus ou restreindre des comptes.',
  ] },
  it: { title: 'Linee guida della community', updated: 'Ultimo aggiornamento: 18 novembre 2026', items: [
    'Sii gentile. Incoraggia, e non confrontare mai corpi o pesi.',
    'Pensa alla sicurezza: incontratevi in luoghi pubblici e non condividere mai il tuo indirizzo di casa né i dati di altre persone.',
    'Niente vendite, spam o consigli medici. Condividi esperienze, non diagnosi.',
    'Rispetta la privacy. Ciò che si condivide in un Circle resta nel Circle.',
    'Segnala tutto ciò che ti preoccupa. Il nostro team di moderazione esamina le segnalazioni e può rimuovere contenuti o limitare gli account.',
  ] },
  nl: { title: 'Communityrichtlijnen', updated: 'Laatst bijgewerkt: 18 november 2026', items: [
    'Wees aardig. Moedig aan, en vergelijk nooit lichamen of gewicht.',
    'Houd het veilig: spreek af op openbare plekken en deel nooit je huisadres of de gegevens van iemand anders.',
    'Geen verkoop, spam of medisch advies. Deel ervaringen, geen diagnoses.',
    'Respecteer privacy. Wat in een Circle wordt gedeeld, blijft in de Circle.',
    'Meld alles waar je je zorgen over maakt. Onze moderatoren bekijken meldingen en kunnen content verwijderen of accounts beperken.',
  ] },
};
