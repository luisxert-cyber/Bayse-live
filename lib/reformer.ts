import { tx } from './i18n/translate';
// "Have a bed at home?": reformer classes for members with their own reformer.
// Classes are filmed classes uploaded in the back office with the style "Reformer".

export const REFORMER_SAFETY = [
  tx('Check your reformer before every class: springs hooked on properly, straps and ropes not frayed, carriage moving smoothly.'),
  tx('Set it up on a flat, level floor with clear space all round, and keep children and pets away while you train.'),
  tx('Change springs only when the carriage is still and back at the stopper. Never step on or off a moving carriage.'),
  tx('Start lighter than you think. Spring colours differ between makes, so match the feel your instructor describes, not just the colour.'),
  tx('Wear grip socks and fitted clothing that won’t catch in the springs or wheels.'),
  tx('Follow your reformer maker’s instructions and weight limits.'),
];

export const REFORMER_WHAT = [
  [tx('Filmed in our studios'), tx('Full reformer classes taught by the BAYSE studio team, the same style you know from class.')],
  [tx('Spring guidance'), tx('Every class tells you the springs to use for each section, with easier and harder options.')],
  [tx('Every level'), tx('From foundations for new home-reformer owners to Strong classes for regulars.')],
  [tx('Short or full length'), tx('Quick 15-minute sessions and full 45-minute classes.')],
] as const;
