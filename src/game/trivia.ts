export type TriviaQuestion = {
  id: string;
  prompt: string;
  choices: readonly [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
  hostLine: string;
  tier: "warmup" | "reserve";
  play: boolean;
};

const bank: TriviaQuestion[] = [
  {
    id: "q01",
    prompt: "In 1705, Colchester, Connecticut postponed Thanksgiving. Why?",
    choices: [
      "A shortage of turkeys",
      "A molasses shortage",
      "Conflict with Native tribes",
      "Extreme cold that made outdoor cooking impossible",
    ],
    correct: 1,
    hostLine:
      "The river froze, the shipment could not arrive, and the town would not sit down without molasses for pie, beans, and cake. The vote was October 29, 1705.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q02",
    prompt: "What did Calvin Coolidge receive for Thanksgiving in 1926, and then refuse to eat?",
    choices: ["A live raccoon", "A live bald eagle", "A crate of cranberries", "A silver carving set"],
    correct: 0,
    hostLine: "She was sent from Mississippi to be eaten. The Coolidges kept her and named her Rebecca at Christmas.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q03",
    prompt: "Swanson has said which product came out of a 1953 mountain of leftover Thanksgiving turkey?",
    choices: ["The microwave", "Vacuum-sealed turkey packaging", "The electric carving knife", "The TV dinner"],
    correct: 3,
    hostLine: "The company pointed to about 260 tons of frozen birds. Frozen meals already existed. This is the story they told.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q04",
    prompt: "How long did the 1621 Plymouth harvest gathering last?",
    choices: ["One day", "Three days", "Two days", "A full week"],
    correct: 1,
    hostLine: "The gathering ran for three days in the fall of 1621.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q05",
    prompt: "Which of these was almost certainly not on that 1621 table?",
    choices: ["Venison", "Wild fowl", "Corn dishes", "Pumpkin pie as we know it"],
    correct: 3,
    hostLine: "There was no butter or wheat flour for a crust like ours. The Wampanoag brought five deer.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q06",
    prompt: "Who spent years campaigning to make Thanksgiving a national holiday?",
    choices: ["Sarah Josepha Hale", "Harriet Beecher Stowe", "Louisa May Alcott", "Amelia Simmons"],
    correct: 0,
    hostLine: 'She also wrote "Mary Had a Little Lamb." Lincoln made the day a national holiday in 1863.',
    tier: "warmup",
    play: true,
  },
  {
    id: "q07",
    prompt: "Which president moved Thanksgiving earlier in 1939 to stretch the Christmas shopping season?",
    choices: ["Herbert Hoover", "Franklin D. Roosevelt", "Harry Truman", "Calvin Coolidge"],
    correct: 1,
    hostLine: "Some states refused. People called it Franksgiving. Congress later set the fourth Thursday, in 1941.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q08",
    prompt: "Who made the Thanksgiving turkey pardon a yearly White House ceremony?",
    choices: ["Abraham Lincoln", "John F. Kennedy", "George H.W. Bush", "Ronald Reagan"],
    correct: 2,
    hostLine: "Kennedy spared one bird in 1963 and said they would let it grow. Bush is the one who made the pardon annual.",
    tier: "warmup",
    play: true,
  },
  {
    id: "q09",
    prompt: "What is the heaviest turkey on record, by dressed weight?",
    choices: ["50 pounds", "86 pounds", "65 pounds", "100 pounds"],
    correct: 1,
    hostLine: "A British bird named Tyson, recorded on December 12, 1989.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q10",
    prompt: "About how fast can a wild turkey fly in a short burst, and how fast can it run?",
    choices: [
      "About 15 mph in the air and 5 mph on the ground",
      "About 90 mph in the air and 40 mph on the ground",
      "About 55 mph in a burst and 20 mph on the ground",
      "It cannot fly, but it runs about 35 mph",
    ],
    correct: 2,
    hostLine: "The flight is a short burst. The run is what usually gets it into the woods.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q11",
    prompt: "About how many turkeys are eaten in the U.S. at Thanksgiving?",
    choices: ["15 million", "30 million", "70 million", "46 million"],
    correct: 3,
    hostLine: "The figure people pass around the table is about 46 million.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q12",
    prompt: "Which amino acid gets blamed for the Thanksgiving nap?",
    choices: ["Tryptophan", "Melatonin", "Serotonin", "Tyrosine"],
    correct: 0,
    hostLine: "The plate is large and full of starch. Tryptophan takes the blame anyway.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q13",
    prompt: "Which state raises the most turkeys?",
    choices: ["North Carolina", "Minnesota", "Arkansas", "Texas"],
    correct: 1,
    hostLine: "Minnesota leads the country. North Carolina and Arkansas are the usual guesses.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q14",
    prompt: "What did the Wampanoag bring to the 1621 gathering?",
    choices: ["Barrels of corn", "A large quantity of fish", "Squash and beans", "Five deer"],
    correct: 3,
    hostLine: "Five deer. The rest of the table was what the harvest and the hunt had already put there.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q15",
    prompt: "When did Marcus Urann first sell canned cranberry sauce?",
    choices: ["1912", "1890", "1900", "1925"],
    correct: 0,
    hostLine: "Urann started canning it in 1912. Ocean Spray, the cooperative, came in 1930.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q16",
    prompt: "In what year was the Plymouth harvest feast?",
    choices: ["1607", "1621", "1619", "1630"],
    correct: 1,
    hostLine: "1621. The national holiday came much later.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q17",
    prompt: "Which Native nation was at that feast?",
    choices: ["Narragansett", "Pequot", "Wampanoag", "Mohawk"],
    correct: 2,
    hostLine: "The Wampanoag. The gathering is remembered with them, not as a Plymouth-only table.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q18",
    prompt: "Which president made Thanksgiving a national holiday in 1863?",
    choices: ["George Washington", "Thomas Jefferson", "Ulysses S. Grant", "Abraham Lincoln"],
    correct: 3,
    hostLine: "Lincoln, in 1863, after Sarah Josepha Hale's long campaign.",
    tier: "reserve",
    play: true,
  },
  {
    id: "q19",
    prompt: "What is the scientific name of the wild turkey?",
    choices: ["Meleagris gallopavo", "Gallus gallus", "Pavo cristatus", "Numida meleagris"],
    correct: 0,
    hostLine: "Meleagris gallopavo. A gimme only if the table asks for one.",
    tier: "reserve",
    play: false,
  },
  {
    id: "q20",
    prompt: "Which Thursday in November is Thanksgiving, by law since 1941?",
    choices: ["The third Thursday", "The fourth Thursday", "The last Thursday, always", "The first Thursday"],
    correct: 1,
    hostLine: "The fourth Thursday. Easy to skip.",
    tier: "reserve",
    play: false,
  },
];

export function triviaDeck(): TriviaQuestion[] {
  return bank.filter((question) => question.play);
}

export function triviaDoubled(index: number): boolean {
  const deck = triviaDeck();
  const warmupLast = deck.filter((question) => question.tier === "warmup").length - 1;
  return index === warmupLast || index === deck.length - 1;
}
