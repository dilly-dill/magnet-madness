const PROMPTS = [
  "Text your crush. You have no chill.",
  "Explain to your boss why you were late. Again.",
  "Write a one star review of this restaurant.",
  "Break up with someone by note on the fridge.",
  "Pitch a movie where the hero is a potato.",
  "Apologize to your neighbour about the goat.",
  "Leave a voicemail for your future self.",
  "Describe your dream house to a very cheap realtor.",
  "Ask your mom for money. You are 34.",
  "Write the first line of your autobiography.",
  "Warn the group chat about tonight.",
  "Propose. You forgot the ring.",
  "Explain to the police why you were in the garden at 3 AM.",
  "Sell this haunted house in one sentence.",
  "Text your ex. It has been three years.",
  "Write a love letter to your landlord.",
  "Explain why the homework is missing. The truth is worse.",
  "Order a pizza for your enemy.",
  "Introduce yourself at your own wedding.",
  "Leave a note for the tooth fairy. You are an adult.",
  "Describe your last dream to your therapist.",
  "Ask the wizard for one more wish.",
  "Write a birthday card for someone you forgot.",
  "Explain to grandma what you do for work.",
  "Beg the cat for forgiveness.",
  "Write the warning label for your personality.",
  "Text your boss: I quit. Make it fancy.",
  "Explain the smell in the fridge to your roommate.",
  "Pitch a perfume called Regret.",
  "Ask a vampire for a small loan.",
  "Write a eulogy for your houseplant.",
  "Describe the moon to someone who has never seen it.",
  "Leave a review for the graveyard. Four stars.",
  "Confess something to the group chat at 2 AM.",
  "Explain why there is a goat in the bathroom.",
  "Write a wedding vow. You met yesterday."
];

const WORDS = {
  glue: ["the","a","my","your","his","her","our","this","that","it","is","was","will","be","and","but","because","so","very","not","no","yes","please","sorry","with","without","for","to","of","in","on","under","over","again","still","just","really"],
  verbs: ["love","hate","eat","run","scream","whisper","steal","marry","blame","kiss","hide","buy","burn","call","text","lick","chase","betray","worship","forget","remember","dance","cry","sleep","wake","break","fix","sell","throw","catch","sing"],
  nouns: ["cat","goat","potato","boss","crush","mom","dad","ghost","wizard","pirate","baby","doctor","neighbour","moon","cheese","heart","pants","money","secret","disaster","party","midnight","homework","bathroom","wedding","funeral","fridge","grandma","landlord","vampire","sandwich","graveyard","toilet","diamond","curse","blanket","mirror","basement","attic","clown","robot","banana","soup","candle","shadow"],
  spice: ["beautiful","suspicious","wet","tiny","enormous","haunted","delicious","forbidden","emotional","naked","sticky","tonight","yesterday","forever","outside","underground","somehow","immediately","oops","wow","help","goodbye","slowly","aggressively","accidentally","legally","illegally","romantically"]
};

// Deal a tray of 15: 5 glue, 4 verbs, 4 nouns, 2 spice.
function dealTray() {
  const pick = (arr, n) => {
    const copy = [...arr];
    const out = [];
    for (let i = 0; i < n && copy.length; i++) {
      out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
    }
    return out;
  };
  const tray = [
    ...pick(WORDS.glue, 5),
    ...pick(WORDS.verbs, 4),
    ...pick(WORDS.nouns, 4),
    ...pick(WORDS.spice, 2)
  ];
  // Shuffle the tray itself so categories are mixed up.
  for (let i = tray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tray[i], tray[j]] = [tray[j], tray[i]];
  }
  return tray;
}

module.exports = { PROMPTS, WORDS, dealTray };
