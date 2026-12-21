// Stable preference IDs match the pixel studies. The original Talkback was P3.
export const WIDGET_ANIMATIONS = [
  { id: 'p3', name: 'Talkback', description: 'Fold into sound' },
  { id: 't01', name: 'Stylus', description: 'Trace a syllable' },
  { id: 't02', name: 'Chatter', description: 'Unfold a reply' },
  { id: 't03', name: 'Fanfare', description: 'Sound the horn' },
  { id: 't04', name: 'Mic Check', description: 'Pitch upright' },
  { id: 't05', name: 'Pocket Radio', description: 'Tune in' },
  { id: 't06', name: 'Duet', description: 'Twin ripples' },
  { id: 't07', name: 'Hi-Rise', description: 'Pop-up chorus' },
  { id: 't08', name: 'Vowel', description: 'From “ah” to “oo”' },
  { id: 't09', name: 'Harmony', description: 'Sing in turns' },
  { id: 't10', name: 'Mixtape', description: 'Roll the tape' },
  { id: 't11', name: 'Chirp', description: 'A paper songbird' },
  { id: 't12', name: 'Seamline', description: 'Ride the crease' },
  { id: 't13', name: 'Ripple', description: 'Follow the stripe' },
  { id: 't14', name: 'Peak Hold', description: 'Catch the peaks' },
  { id: 't15', name: 'Hopscotch', description: 'Three up, two up' }
] as const;

export type WidgetAnimation = (typeof WIDGET_ANIMATIONS)[number]['id'];
export const DEFAULT_WIDGET_ANIMATION: WidgetAnimation = 't02';
export const isWidgetAnimation = (value: unknown): value is WidgetAnimation =>
  WIDGET_ANIMATIONS.some(({ id }) => id === value);

export const DEFAULT_WIDGET_SCALE = 100;
export const MIN_WIDGET_SCALE = 50;
export const MAX_WIDGET_SCALE = 200;
export const WIDGET_SCALE_STEP = 5;
export const isWidgetScale = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) &&
  value >= MIN_WIDGET_SCALE && value <= MAX_WIDGET_SCALE && value % WIDGET_SCALE_STEP === 0;

export const legacyWidgetScale = (size: unknown): number =>
  size === 'large' ? 150 : size === 'medium' ? 125 : DEFAULT_WIDGET_SCALE;
