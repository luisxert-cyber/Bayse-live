import type { Locale } from '../config';
import type { Dictionary } from '../translate';

export const community: Record<Exclude<Locale, 'en'>, Dictionary> = {
  es: {
    'Search Circles': 'Buscar Circles',
    'Search': 'Buscar',
    'No Circles match your search.': 'Ningún Circle coincide con tu búsqueda.',
    'Your upcoming activities': 'Tus próximas actividades',
  },
  de: {
    'Search Circles': 'Circles durchsuchen',
    'Search': 'Suchen',
    'No Circles match your search.': 'Keine Circles entsprechen deiner Suche.',
    'Your upcoming activities': 'Deine nächsten Aktivitäten',
  },
  fr: {
    'Search Circles': 'Rechercher des Circles',
    'Search': 'Rechercher',
    'No Circles match your search.': 'Aucun Circle ne correspond à ta recherche.',
    'Your upcoming activities': 'Tes prochaines activités',
  },
  it: {
    'Search Circles': 'Cerca Circle',
    'Search': 'Cerca',
    'No Circles match your search.': 'Nessun Circle corrisponde alla tua ricerca.',
    'Your upcoming activities': 'Le tue prossime attività',
  },
  nl: {
    'Search Circles': 'Circles zoeken',
    'Search': 'Zoeken',
    'No Circles match your search.': 'Geen Circles gevonden voor je zoekopdracht.',
    'Your upcoming activities': 'Je komende activiteiten',
  },
};
