/**
 * Answer-first summaries for the top 30 lessons (Cycle 3, queue item 4).
 *
 * Each one is a 40-70 word direct answer to the lesson's title question, with
 * one concrete fact or example, written to be quoted as-is by search
 * snippets and AI assistants. They are reviewed in the PR like any other
 * copy, and shown as "The short answer" at the top of the lesson: on the
 * React page (via /api/topics/:slug), in the server-rendered crawler HTML,
 * in /topic/<slug>.md, in llms-full.txt and as the lesson's JSON-LD abstract.
 *
 * Nothing is written to the database: the summary is laid over the lesson
 * when it is read. A reviewed summary here wins over a generated one stored
 * on the lesson. Turn every summary off with LESSON_SUMMARIES=off (the
 * lessons then show whatever they showed before).
 *
 * How the 30 were picked (Dec 17):
 *  - the 6 homepage sample lessons (most internal links, first lessons crawled);
 *  - 8 math lessons, because Search Console demand so far is school math
 *    (grade 3/6 worksheets, GCF);
 *  - 16 of the most-asked "how does X work" questions in school science and
 *    everyday money/tech, where people and AI assistants want one direct answer.
 * Swap entries freely once Search Console shows which lessons get impressions.
 */
export const LESSON_SUMMARIES: Record<string, string> = {
  // -- Homepage sample lessons --
  "how-chatgpt-works":
    "ChatGPT is a large language model: a neural network trained on huge amounts of text to predict the next word. It writes a reply one piece at a time, each time picking a likely next word based on everything so far. Extra training with human feedback taught it to follow instructions, but it can still state wrong things confidently.",
  "cryptocurrency-basics":
    "A cryptocurrency is digital money that runs on a shared public ledger, called a blockchain, instead of a bank. Thousands of computers keep copies of the ledger and agree on which transactions are valid, and cryptography proves who owns which coins. Bitcoin, launched in 2009, was the first, and its supply is capped at 21 million coins.",
  "personal-finance-101":
    "Personal finance comes down to a few habits: spend less than you earn, keep an emergency fund of about three to six months of expenses, pay off high-interest debt first, and invest the rest early for the long term. Starting early matters most, because compound interest lets money grow on its own past growth.",
  "climate-change-science":
    "Climate change is the long-term warming of Earth caused mainly by greenhouse gases, chiefly carbon dioxide from burning coal, oil and gas. These gases let sunlight in but trap some of the heat Earth gives off, like a blanket. Carbon dioxide has risen from about 280 parts per million before 1800 to over 420 today, and the planet has warmed roughly 1.2 °C.",
  "how-the-internet-works":
    "The internet is a global network of networks that moves data in small chunks called packets. Each device has an IP address, routers pass packets hop by hop toward their destination, and TCP puts them back in order and resends any that go missing. DNS turns names like basicstutor.com into addresses, so your browser knows where to send its request.",
  "the-scientific-method":
    "The scientific method is a way of testing ideas against evidence: observe something, propose a hypothesis that could be proven wrong, make a prediction, then run an experiment or collect data to check it. If the results disagree, the idea is revised or dropped. Repeating tests and sharing results lets others confirm the findings or catch mistakes.",

  // -- Math (matches Search Console demand) --
  "factors":
    "Factors are numbers you multiply together to make another number. The factors of 12 are 1, 2, 3, 4, 6 and 12, because each one divides 12 with nothing left over. Multiples are what you get when you count by a number: the multiples of 3 are 3, 6, 9, 12 and so on. So 3 is a factor of 12, and 12 is a multiple of 3.",
  "how-prime-numbers-work":
    "A prime number is a whole number greater than 1 whose only factors are 1 and itself, like 2, 3, 5, 7 and 11. Every other whole number above 1 can be built by multiplying primes in exactly one way, for example 60 = 2 × 2 × 3 × 5. That makes primes the building blocks of all numbers, and there are infinitely many of them.",
  "understanding-probability":
    "Probability measures how likely something is, as a number from 0 (impossible) to 1 (certain). When all outcomes are equally likely, it is the number of ways the event can happen divided by the total number of outcomes. A fair die lands on 6 with probability 1/6, and rolling two sixes in a row has probability 1/6 × 1/6 = 1/36.",
  "what-is-calculus":
    "Calculus is the math of change. Derivatives measure how fast something changes at an instant, like a car's speed from its position over time. Integrals add up infinitely many tiny pieces to find a total, like distance traveled from speed, or the area under a curve. The fundamental theorem of calculus shows these two ideas undo each other.",
  "how-logarithms-work":
    "A logarithm answers the question: what power do I raise a base to, to get this number? Because 10³ = 1,000, the base-10 logarithm of 1,000 is 3. Logarithms turn multiplication into addition, which is why they are used to measure things that span huge ranges, like earthquake magnitudes, sound in decibels and pH.",
  "what-is-exponential-growth":
    "Exponential growth happens when something grows by the same percentage each period, so the bigger it gets, the faster it grows. Something that doubles each step goes 1, 2, 4, 8, 16, and after 10 doublings it is over 1,000 times larger. Compound interest, populations and early disease outbreaks all grow this way until something limits them.",
  "what-is-a-standard-deviation":
    "Standard deviation measures how spread out numbers are from their average. A small one means most values sit close to the mean; a large one means they are scattered. To find it, average the squared distances from the mean, then take the square root. In a normal bell curve, about 68% of values fall within one standard deviation of the mean.",
  "bayes-theorem-explained":
    "Bayes' theorem tells you how to update a belief when you get new evidence: P(A|B) = P(B|A) × P(A) / P(B). The key is to start from how common something is. If a disease affects 1 in 1,000 people and a test is 99% accurate, a positive result still means only about a 9% chance you have it, because false positives outnumber true ones.",

  // -- Most-asked science questions --
  "how-photosynthesis-works":
    "Photosynthesis is how plants, algae and some bacteria make food from light. Using sunlight captured by chlorophyll, they combine carbon dioxide from the air with water from the soil to make glucose, a sugar, and release oxygen as a by-product: 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂. Almost all the oxygen we breathe and the food we eat traces back to it.",
  "how-dna-works":
    "DNA is the molecule that stores the instructions for building and running a living thing. It is a double helix made of four chemical letters, A, T, C and G, where A always pairs with T and C with G. Cells read stretches of these letters, called genes, to build proteins. Human DNA has about 3 billion letter pairs.",
  "how-the-water-cycle-works":
    "The water cycle is the nonstop movement of water between the ground, the oceans and the sky, powered by the sun. Water evaporates from oceans and lakes, rises and cools into clouds (condensation), falls as rain or snow (precipitation), then flows through rivers and soil back to the sea. The same water has been cycling for billions of years.",
  "how-gravity-works":
    "Gravity is the pull between anything that has mass. The more mass two objects have and the closer they are, the stronger the pull; double the distance and the force drops to a quarter. Einstein showed that mass bends space and time, and objects follow that curve. Near Earth's surface, gravity speeds a falling object up by about 9.8 meters per second every second.",
  "how-electricity-works":
    "Electricity is the flow of electric charge, usually electrons moving through a wire. A battery or power plant creates a voltage, a push that drives charges around a closed loop called a circuit. The flow is called current, measured in amps, and every material resists it to some degree. Ohm's law ties them together: voltage = current × resistance.",
  "how-the-immune-system-works":
    "The immune system defends the body against germs in layers. Skin and mucus block most invaders; innate immune cells attack anything foreign within hours; and the adaptive system, with B cells making antibodies and T cells killing infected cells, targets one specific germ over days. Memory cells then remember it, so a second infection is stopped faster.",
  "how-vaccines-work":
    "A vaccine trains your immune system to recognize a germ without making you sick. It shows the body a harmless piece or weakened form of a virus or bacterium, or, like mRNA vaccines, instructions to make one of its proteins. The body makes antibodies and memory cells, so if the real germ arrives later, it is fought off quickly.",
  "how-evolution-works":
    "Evolution is how living things change over generations. Individuals vary because of random genetic mutations, and those whose traits help them survive and reproduce pass those traits on more often. Over many generations this natural selection shifts a population, and given enough time it produces new species. All life on Earth shares common ancestors going back more than 3.5 billion years.",
  "how-the-heart-works":
    "The heart is a muscular pump with four chambers that keeps blood moving through the body. The right side sends oxygen-poor blood to the lungs; the left side pumps oxygen-rich blood out to every organ. Valves stop blood from flowing backward, and an electrical signal from a natural pacemaker sets the beat, about 60 to 100 times a minute at rest.",
  "how-volcanoes-work":
    "A volcano is an opening where molten rock from inside the Earth reaches the surface. Deep underground, heat melts rock into magma, which is lighter than the rock around it, so it rises and collects in chambers. When pressure from gas and magma builds high enough, it erupts as lava, ash and gas. Most volcanoes sit where tectonic plates meet.",
  "how-earthquakes-happen":
    "Earthquakes happen when rocks along a fault suddenly slip. Earth's outer shell is broken into tectonic plates that slowly move, a few centimeters a year. Where plates meet, friction locks them in place and stress builds up for years; when the stress beats the friction, the rocks lurch and release energy as seismic waves that shake the ground.",

  // -- Most-asked money and tech questions --
  "how-compound-interest-works":
    "Compound interest is interest earned on your original money and on the interest it has already earned. Each period the balance grows a little larger, so the growth speeds up over time. $1,000 at 7% a year becomes about $1,967 after 10 years and about $7,612 after 30. Debt compounds the same way, which is why it can grow fast.",
  "how-inflation-works":
    "Inflation is the general rise in prices over time, which means each dollar buys a little less. It happens when spending grows faster than the supply of goods, when costs like energy and wages rise, or when too much money chases too few goods. Most central banks aim for about 2% a year and raise interest rates to cool it down.",
  "how-supply-and-demand-works":
    "Supply and demand explains how prices are set in a market. When something is scarce or many people want it, buyers compete and the price rises; when there is plenty or few want it, sellers compete and the price falls. The price settles where the amount people want to buy equals the amount sellers want to sell, called the equilibrium.",
  "how-large-language-models-work":
    "A large language model is a neural network trained to predict the next piece of text, called a token. By learning from trillions of words, it picks up grammar, facts and patterns of reasoning, stored as billions of numerical weights. To answer, it predicts one token at a time using a transformer, which lets each word weigh how much every earlier word matters.",
  "how-the-stock-market-works":
    "The stock market is where people buy and sell shares, small pieces of ownership in companies. Companies sell shares to raise money, then investors trade them with each other on exchanges like the New York Stock Exchange. Prices move with supply and demand, driven mostly by what buyers expect a company to earn in the future.",
};

/** False when LESSON_SUMMARIES=off (the rollback switch). */
export function summariesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.LESSON_SUMMARIES || "").toLowerCase() !== "off";
}

/**
 * The lesson with its reviewed summary as shortAnswer, if it has one and
 * summaries are on. Returns a copy; the stored lesson is never changed.
 */
export function withLessonSummary<T extends { slug: string }>(topic: T, env: NodeJS.ProcessEnv = process.env): T {
  const summary = summariesEnabled(env) ? LESSON_SUMMARIES[topic.slug] : undefined;
  return summary ? { ...topic, shortAnswer: summary } : topic;
}
