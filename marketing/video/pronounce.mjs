// How the voice must say words it would get wrong. Captions keep the written form.
// Vtopia is said "vee-TOH-pee-uh", like utopia with a V — always, including "vtopia.world".
// Kokoro's phonemizer turns "Veetopia" into /viːtˈoʊpiə/ (same stress as "utopia" /juːtˈoʊpiə/).
export const SPOKEN_NAME = 'Veetopia'
export const forSpeech = text =>
  text.replace(/\bvtopia(\s*(?:dot|\.)\s*world)?\b/gi, (_, w) => SPOKEN_NAME + (w ? ' dot world' : ''))
