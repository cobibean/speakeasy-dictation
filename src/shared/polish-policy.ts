export type CleanupStrength = import('./types.js').CleanupStrength;

export const POLISH_TIMEOUT_MS = 2_500;

const FILLER_OR_REPAIR_PATTERN =
  /\b(um+|uh+m*|er+m*|ah+|you know|i mean(?:t)?|actually|sorry|scratch that|let me rephrase|make that|correction|i take (?:that|it) back|or rather|never mind|cancel that|change that to|scratch the last|let me start over|i should say|no[, ]+(?:wait|make it)|wait a minute|strike that)\b/i;
const DISCOURSE_FILLER_PATTERN = /(?:^|[.!?,]\s*)(?:well|like|no|wait)\s*,|[.!?,]\s*(?:no|wait)\b/i;
const ADJACENT_DUPLICATE_PATTERN = /\b([a-z][a-z'’-]*)\b(?:\s+|[,.!?]\s*)\1\b/i;
// STT can omit both pauses in “Thursday, no, Friday”. Keep ordinary
// negation (“I have no plans Friday”) on the normal path.
const WEEKDAY_REPAIR_PATTERN =
  /\b(?:mon|tues|wednes|thurs|fri|satur|sun)day no (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
const FALSE_START_PATTERN = /(?:\.{2,}|…|[—–]|[\w\s]-\s|\bno[.!?]\s)/i;
const REPEATED_PHRASE_PATTERN = /\b([a-z'’]+(?: [a-z'’]+){1,3})[,.!?]? +\1\b/i;
const SENTENCE_END_PATTERN = /[.!?]$/;
const SPOKEN_PUNCTUATION =
  /\b(?:comma|period|question mark|exclamation (?:point|mark)|new (?:line|paragraph)|colon|semicolon|dot|slash|dash)\b/i;
const LIST_OR_NUMBER =
  /\b(?:bullet|list|item|number|first|second|third|next(?=,)|finally|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b/i;

// Keep the original 120-character limit per sentence. A short paragraph of
// ordinary prose can also pass unchanged, but leave lists, amounts, URLs and
// ambiguous punctuation to cleanup. Never split the text sent for cleanup.
const isSimpleParagraph = (text: string): boolean => {
  if (SPOKEN_PUNCTUATION.test(text) || LIST_OR_NUMBER.test(text)) return false;
  const sentences = text.split(/(?<=[.!?]) +/);
  return sentences.length >= 2 && sentences.length <= 4 && sentences.every(sentence =>
    sentence.length <= 120 && /^[A-Z][a-zA-Z ’',-]+[.!?]$/.test(sentence)
  );
};

export const shouldSkipLlmPolish = (
  text: string,
  cleanupStrength: CleanupStrength
): boolean => {
  const trimmed = text.trim();
  if (cleanupStrength !== 'minimal' || !trimmed || trimmed.length > 480) return false;
  const spoken = trimmed.replace(/\s+/g, ' ');
  return (
    SENTENCE_END_PATTERN.test(spoken) &&
    !FILLER_OR_REPAIR_PATTERN.test(spoken) &&
    !DISCOURSE_FILLER_PATTERN.test(spoken) &&
    !ADJACENT_DUPLICATE_PATTERN.test(spoken) &&
    !WEEKDAY_REPAIR_PATTERN.test(spoken) &&
    !FALSE_START_PATTERN.test(spoken) &&
    !REPEATED_PHRASE_PATTERN.test(spoken) &&
    (trimmed.length <= 120 || isSimpleParagraph(trimmed))
  );
};

export type PolishOperation<T = string> = (signal: AbortSignal) => Promise<T>;

export const withPolishTimeout = <T>(
  operation: PolishOperation<T>,
  fallbackText: T,
  timeoutMs = POLISH_TIMEOUT_MS
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    let settled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const finish = (action: () => void): void => {
      if (settled) {
        return;
      }

      settled = true;
      if (timeout !== undefined) {
        clearTimeout(timeout);
      }
      action();
    };

    timeout = setTimeout(() => {
      finish(() => {
        controller.abort();
        resolve(fallbackText);
      });
    }, timeoutMs);

    void Promise.resolve()
      .then(() => operation(controller.signal))
      .then(
        (value) => finish(() => resolve(value)),
        (error) => finish(() => reject(error))
      );
  });
