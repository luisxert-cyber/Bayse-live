import type { Locale } from '../config';
import type { Dictionary } from '../translate';

export const tracking: Record<Exclude<Locale, 'en'>, Dictionary> = {
  es: {
    'Minutes use class durations. Opening a live class records a join.': 'Los minutos se basan en la duración de las clases. Al abrir una clase en directo se registra el acceso.',
    'Recent activity': 'Actividad reciente',
    'Joined live class': 'Acceso a clase en directo',
    'Your training activity couldn’t load. Try again shortly.': 'No se pudo cargar tu actividad de entrenamiento. Inténtalo de nuevo en unos instantes.',
    'Completed workouts': 'Entrenamientos completados',
  },
  de: {
    'Minutes use class durations. Opening a live class records a join.': 'Die Minuten basieren auf der Kursdauer. Beim Öffnen eines Live-Kurses wird der Beitritt erfasst.',
    'Recent activity': 'Letzte Aktivitäten',
    'Joined live class': 'Live-Kurs beigetreten',
    'Your training activity couldn’t load. Try again shortly.': 'Deine Trainingsaktivität konnte nicht geladen werden. Versuche es gleich noch einmal.',
    'Completed workouts': 'Abgeschlossene Trainings',
  },
  fr: {
    'Minutes use class durations. Opening a live class records a join.': 'Les minutes se basent sur la durée des cours. L’ouverture d’un cours en direct enregistre ton accès.',
    'Recent activity': 'Activité récente',
    'Joined live class': 'Accès à un cours en direct',
    'Your training activity couldn’t load. Try again shortly.': 'Impossible de charger ton activité d’entraînement. Réessaie dans un instant.',
    'Completed workouts': 'Séances terminées',
  },
  it: {
    'Minutes use class durations. Opening a live class records a join.': 'I minuti si basano sulla durata delle lezioni. Quando apri una lezione in diretta, il tuo accesso viene registrato.',
    'Recent activity': 'Attività recente',
    'Joined live class': 'Accesso a lezione in diretta',
    'Your training activity couldn’t load. Try again shortly.': 'Non è stato possibile caricare la tua attività di allenamento. Riprova tra poco.',
    'Completed workouts': 'Allenamenti completati',
  },
  nl: {
    'Minutes use class durations. Opening a live class records a join.': 'De minuten zijn gebaseerd op de lesduur. Als je een live les opent, wordt dat geregistreerd.',
    'Recent activity': 'Recente activiteit',
    'Joined live class': 'Live les geopend',
    'Your training activity couldn’t load. Try again shortly.': 'Je trainingsactiviteit kon niet worden geladen. Probeer het zo opnieuw.',
    'Completed workouts': 'Afgeronde trainingen',
  },
};
