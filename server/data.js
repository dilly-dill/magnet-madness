const PROMPTS = [
  "Text your crush at 2 AM. Confidence is high. Spelling is not.",
  "Explain to your boss why you smell like soup.",
  "Write a one star review of your own wedding.",
  "Break up with your vampire girlfriend by fridge note.",
  "Pitch a perfume called Grandma's Revenge.",
  "Apologize to your neighbour. The goat is still missing.",
  "Ask your landlord to fix the haunted bathroom.",
  "Leave a voicemail for your future self. He has made mistakes.",
  "Describe your dream house to a realtor with forty dollars.",
  "Text your ex. It has been three years. You want your hoodie back.",
  "Write the first line of your autobiography. Make it a warning.",
  "Warn the group chat. The plan has changed. There is a goat now.",
  "Propose at a funeral. You already bought the ring.",
  "Explain to the police why you were naked in the garden.",
  "Sell this haunted house. Mention the basement only once.",
  "Write a love letter to your landlord. Rent is due tomorrow.",
  "Explain the missing homework. The truth involves a raccoon.",
  "Order a pizza for your worst enemy. Be generous.",
  "Introduce yourself at your own wedding. Nobody knows you.",
  "Leave a note for the tooth fairy. You are thirty.",
  "Describe your last dream to your therapist. She is worried.",
  "Ask the wizard for a refund on your wish.",
  "Write a birthday card for someone whose name you forgot.",
  "Explain your job to grandma. She thinks you are a spy.",
  "Beg the cat for forgiveness. You stepped on the tail.",
  "Write the warning label for your personality.",
  "Text your boss: I quit. Make it poetic.",
  "Explain the smell in the fridge to your roommate.",
  "Ask a vampire for a small loan. Offer collateral.",
  "Write a eulogy for your houseplant. It deserved better.",
  "Describe the moon to someone who lives underground.",
  "Leave a five star review for the graveyard.",
  "Confess to the group chat at 2 AM. Keep it vague.",
  "Explain why there is a goat in the bathroom. Again.",
  "Write a wedding vow. You met yesterday.",
  "Complain to the moon about your neighbours.",
  "Ask mom for money. You are 34 and it is for a jetski.",
  "Text your dentist. You have feelings for her.",
  "Describe your cooking to a food critic. Lie a little.",
  "Ask the ghost in your attic to start paying rent.",
  "Write a thank you note to your enemy.",
  "Explain to your dog why you smell like another dog.",
  "Pitch a movie: the hero is a potato and the villain is dinner.",
  "Apologize to the group chat for what you said about the soup.",
  "Leave a note on the fridge: we need to talk about the clown.",
  "Describe love to a robot who just woke up.",
  "Write your dating profile. Be honest for once.",
  "Ask your future self one question. Make it count."
];

const WORDS = {
  glue: ["the","a","my","your","his","her","our","their","this","that","it","is","was","will","would","can","could","should","do","does","did","have","has","be","been","am","are","and","but","or","because","so","if","when","very","not","no","yes","please","sorry","with","without","for","to","of","in","on","under","over","again","still","just","really","too","also","now","then","here","there","all","every"],
  verbs: ["love","hate","eat","run","scream","whisper","steal","marry","blame","kiss","hide","buy","burn","call","text","lick","chase","betray","worship","forget","remember","dance","cry","sleep","wake","break","fix","sell","throw","catch","sing","dig","bury","haunt","judge","beg","confess","lie","smell","taste","touch","watch","follow","escape","explode","melt","freeze","marry","divorce","haunt","spill","drop","lose","find","keep","give","take","make","become","smell"],
  nouns: ["cat","dog","goat","potato","boss","crush","mom","dad","ghost","wizard","pirate","baby","doctor","neighbour","moon","cheese","heart","pants","money","secret","disaster","party","midnight","homework","bathroom","wedding","funeral","fridge","grandma","grandpa","landlord","vampire","sandwich","graveyard","toilet","diamond","curse","blanket","mirror","basement","attic","clown","robot","banana","soup","candle","shadow","raccoon","dentist","therapist","police","garden","basement","kitchen","bedroom","window","door","car","bus","train","ring","hoodie","jetski","pizza","cake","soup","salad","breakfast","dinner","apology","warning","dream","nightmare","mistake","lie","truth","kiss","hug","fight","dance","song","poem","letter","note","text","call","money"],
  spice: ["beautiful","suspicious","wet","tiny","enormous","haunted","delicious","forbidden","emotional","naked","sticky","tonight","yesterday","forever","outside","underground","somehow","immediately","oops","wow","help","goodbye","slowly","aggressively","accidentally","legally","illegally","romantically","desperately","quietly","loudly","secretly","finally","suddenly","probably","definitely","maybe","always","never","everywhere","nowhere","inside","upstairs","downstairs","naked","guilty","innocent","expensive","cheap","free","stolen","borrowed","broken","perfect","terrible","wonderful","horrible"],
  bits: ["n't","'s","'ll","'re","'ve","ing","ed","ly","s","er","est","un","re","!","?","..."]
};

// Remove any accidental duplicates from the pools.
for (const k of Object.keys(WORDS)) WORDS[k] = [...new Set(WORDS[k])];

// Deal a tray of 18: 5 glue, 4 verbs, 5 nouns, 2 spice, 2 bits.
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
    ...pick(WORDS.nouns, 5),
    ...pick(WORDS.spice, 2),
    ...pick(WORDS.bits, 2)
  ];
  for (let i = tray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tray[i], tray[j]] = [tray[j], tray[i]];
  }
  return tray;
}

module.exports = { PROMPTS, WORDS, dealTray };
