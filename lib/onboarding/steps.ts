// BAYSE onboarding: one question per screen (spec section 6).
// Pure data, shared by the onboarding UI, the server actions that save answers,
// and the plan engine. Option ids are stored in the database; labels are shown.

import { tx, type Translate } from '../i18n/translate';

export type Option = { id: string; label: string; hint?: string };

export type StepKind = 'intro' | 'name' | 'single' | 'multi' | 'number' | 'dietary' | 'wellness' | 'result' | 'health' | 'account' | 'membership' | 'payment' | 'done';

export type Step = {
  id: string;
  kind: StepKind;
  title: string;
  subtitle?: string;
  options?: Option[];
  /** Field in onboarding_answers / nutrition_preferences this step writes. */
  field?: string;
  table?: 'onboarding_answers' | 'nutrition_preferences';
  optional?: boolean;
  /** Special-category: needs explicit consent before anything is stored. */
  sensitive?: boolean;
  /** Optional personalisation asked after joining (from You), not in the sign-up flow. */
  later?: boolean;
  min?: number;
  max?: number;
};

export const GOALS: Option[] = [
  { id: 'strength_tone', label: tx('Build strength and tone') },
  { id: 'fitness', label: tx('Improve general fitness') },
  { id: 'core', label: tx('Develop core strength') },
  { id: 'posture', label: tx('Improve posture') },
  { id: 'mobility', label: tx('Improve mobility') },
  { id: 'confidence', label: tx('Build confidence') },
  { id: 'healthy_eating', label: tx('Develop healthier eating habits') },
  { id: 'healthy_weight', label: tx('Support a healthy weight') },
  { id: 'consistency', label: tx('Become more consistent') },
  { id: 'feel_better', label: tx('Feel better day to day') },
];

export const STEPS: Step[] = [
  { id: 'welcome', kind: 'intro', title: tx('Start your 7-day free trial'), subtitle: tx('Three quick questions and we will build a plan around you. 100% free for 7 days, cancel any time.') },
  { id: 'name', kind: 'name', title: tx('What should we call you?'), subtitle: tx('Your first name is for your coach. Your display name is what other members see in the community.') },
  { id: 'goals', kind: 'multi', field: 'goals', table: 'onboarding_answers', title: tx('What would you like BAYSE to help with?'), subtitle: tx('Choose as many as you like.'), options: GOALS, min: 1 },
  { id: 'experience', kind: 'single', field: 'experience', table: 'onboarding_answers', title: tx('How much Pilates have you done?'), options: [
    { id: 'new', label: tx('None yet'), hint: tx('Brand new to Pilates') },
    { id: 'beginner', label: tx('A little'), hint: tx('A handful of classes') },
    { id: 'intermediate', label: tx('Regularly'), hint: tx('Comfortable with the basics') },
    { id: 'advanced', label: tx('A lot'), hint: tx('Confident with advanced work') },
  ] },
  { id: 'sessions', kind: 'number', field: 'sessions_per_week', table: 'onboarding_answers', title: tx('How many sessions a week feels realistic?'), subtitle: tx('Be kind to yourself. We would rather you hit two than miss five.'), min: 1, max: 7 },
  { id: 'length', later: true, optional: true, kind: 'single', field: 'session_length', table: 'onboarding_answers', title: tx('How long do you usually have?'), options: [
    { id: '10-15', label: tx('10 to 15 minutes') }, { id: '20-30', label: tx('20 to 30 minutes') }, { id: '30-45', label: tx('30 to 45 minutes') },
    { id: '45-60', label: tx('45 to 60 minutes') }, { id: 'flexible', label: tx('It varies') },
  ] },
  { id: 'equipment', later: true, optional: true, kind: 'multi', field: 'equipment', table: 'onboarding_answers', title: tx('What do you have at home?'), options: [
    { id: 'mat', label: tx('A mat') }, { id: 'weights', label: tx('Weights') }, { id: 'bands', label: tx('Resistance bands') },
    { id: 'accessories', label: tx('Pilates ball, ring or blocks') }, { id: 'reformer', label: tx('A reformer') }, { id: 'none', label: tx('Nothing yet') },
  ], min: 1 },
  { id: 'programme', kind: 'result', title: tx('Your programme') },
  { id: 'health', kind: 'health', title: tx('Before you start'), subtitle: tx('A quick health check and our safety agreement. It takes about a minute.') },
  { id: 'account', kind: 'account', title: tx('Save your plan'), subtitle: tx('Create your account so your answers and programme are kept safe.') },
  { id: 'membership', kind: 'membership', title: tx('Choose your membership') },
  { id: 'payment', kind: 'payment', title: tx('Payment') },
  { id: 'done', kind: 'done', title: tx('Welcome to BAYSE') },
  // Optional, after joining: asked from You → Personalise BAYSE.
  { id: 'training', later: true, optional: true, kind: 'multi', field: 'preferred_training', table: 'onboarding_answers', title: tx('What do you enjoy?'), options: [
    { id: 'mat', label: tx('Mat Pilates') }, { id: 'reformer', label: tx('Reformer') }, { id: 'strength', label: tx('Strength') },
    { id: 'sculpt', label: tx('Sculpt') }, { id: 'mobility', label: tx('Mobility') }, { id: 'walking', label: tx('Walking') },
  ], min: 1 },
  { id: 'coaching', later: true, optional: true, kind: 'multi', field: 'coaching_style', table: 'onboarding_answers', title: tx('How do you like to be coached?'), options: [
    { id: 'live', label: tx('Live group classes') }, { id: 'on_demand', label: tx('On-demand sessions') }, { id: 'plan', label: tx('A structured plan') },
    { id: 'messaging', label: tx('Messaging an instructor') }, { id: 'mix', label: tx('A mixture') },
  ], min: 1 },
  { id: 'community', later: true, kind: 'multi', field: 'community_interests', table: 'onboarding_answers', optional: true, title: tx('What would you enjoy with other members?'), options: [
    { id: 'padel', label: tx('Padel') }, { id: 'walking', label: tx('Walking') }, { id: 'pilates_friends', label: tx('Pilates friendships') },
    { id: 'coffee', label: tx('Coffee socials') }, { id: 'accountability', label: tx('Accountability') }, { id: 'meetups', label: tx('Local meetups') },
  ] },
  { id: 'nutrition', later: true, kind: 'multi', field: 'goals', table: 'nutrition_preferences', optional: true, title: tx('Any food goals?'), subtitle: tx('Optional. BAYSE is never about strict diets.'), options: [
    { id: 'balanced', label: tx('Eat more balanced meals') }, { id: 'protein', label: tx('Increase protein') }, { id: 'cook', label: tx('Learn to cook healthy meals') },
    { id: 'plan', label: tx('Plan meals more easily') }, { id: 'habits', label: tx('Improve eating habits') },
    { id: 'guided_weight', label: tx('Professionally guided weight management') }, { id: 'none', label: tx('Not right now') },
  ] },
  { id: 'dietary', later: true, kind: 'dietary', optional: true, title: tx('How do you like to eat?'), subtitle: tx('Preferences help us suggest recipes. Allergies are health information, so we ask for your permission separately and keep them private to you.') },
  { id: 'wellness', later: true, kind: 'wellness', optional: true, sensitive: true, title: tx('Women’s wellness'), subtitle: tx('Optional and private. Only you can see this. You can change or delete it at any time.'), options: [
    { id: 'general', label: tx('General wellbeing') }, { id: 'stress_sleep', label: tx('Stress and sleep') }, { id: 'menstrual_health', label: tx('Menstrual health education') },
    { id: 'perimenopause', label: tx('Perimenopause') }, { id: 'menopause', label: tx('Menopause') }, { id: 'pregnancy_postpartum', label: tx('Pregnancy or postpartum') },
    { id: 'mobility_recovery', label: tx('Mobility and recovery') },
  ] },
];

/** The sign-up journey: goals, experience and availability first. Everything else waits until after joining. */
export const FLOW: Step[] = STEPS.filter((s) => !s.later);
export const LATER_STEPS: Step[] = STEPS.filter((s) => s.later);
export const STEP_IDS = FLOW.map((s) => s.id);

/** Position in the sign-up journey, or -1 for an optional later question. */
export function stepIndex(id: string): number {
  return STEP_IDS.indexOf(id);
}

/** Next screen in the sign-up journey. Later questions return null (they go back to Personalise). */
export function nextStepId(id: string): string | null {
  const i = stepIndex(id);
  return i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1].id : null;
}

export function prevStepId(id: string): string | null {
  const i = stepIndex(id);
  return i > 0 ? FLOW[i - 1].id : null;
}

/** A step with its title, subtitle and answers in the visitor's language. Ids, and what is saved, are unchanged. */
export function localiseStep(step: Step, t: Translate): Step {
  return {
    ...step, title: t(step.title), subtitle: step.subtitle ? t(step.subtitle) : undefined,
    options: step.options?.map((o) => ({ ...o, label: t(o.label), hint: o.hint ? t(o.hint) : undefined })),
  };
}

// The one sessions-a-week question allows 1 to 7: its out-of-range message, marked so it is translated.
export const SESSIONS_RANGE_ERROR = tx('Choose between 1 and 7.');

export const PERSONALISE_PATH = '/you/personalise';

/** Validate a submitted answer for a question step. Returns the cleaned value or an error. */
export function validateAnswer(step: Step, raw: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  const allowed = new Set((step.options ?? []).map((o) => o.id));
  if (step.kind === 'single') {
    if (raw == null || raw === '') return step.optional ? { ok: true, value: null } : { ok: false, error: tx('Please choose one.') };
    if (typeof raw !== 'string' || !allowed.has(raw)) return { ok: false, error: tx('That is not one of the options.') };
    return { ok: true, value: raw };
  }
  if (step.kind === 'multi' || step.kind === 'wellness') {
    const arr = Array.isArray(raw) ? raw : raw == null || raw === '' ? [] : [raw];
    if (!arr.every((v) => typeof v === 'string' && allowed.has(v))) return { ok: false, error: tx('That is not one of the options.') };
    let uniq = Array.from(new Set(arr as string[]));
    if (uniq.includes('none') && uniq.length > 1) uniq = uniq.filter((v) => v !== 'none');
    if (!step.optional && uniq.length < (step.min ?? 1)) return { ok: false, error: tx('Please choose at least one.') };
    return { ok: true, value: uniq };
  }
  if (step.kind === 'number') {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isInteger(n) || n < (step.min ?? 1) || n > (step.max ?? 7)) return { ok: false, error: `Choose between ${step.min ?? 1} and ${step.max ?? 7}.` };
    return { ok: true, value: n };
  }
  return { ok: true, value: raw };
}
