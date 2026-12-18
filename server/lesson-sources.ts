/**
 * Reviewed sources for the top 30 lessons (the same 30 as lesson-summaries.ts).
 *
 * Why: the Dec 18 SEO/AEO audit found most lessons show no sources, and AI
 * answer engines favour pages that cite checkable references. Each lesson
 * here gets 2-4 real references, preferring textbooks (OpenStax, MIT),
 * government science and consumer agencies (.gov), standards bodies (IETF
 * RFCs, Common Core), and major references (Stanford Encyclopedia of
 * Philosophy, Wolfram MathWorld). Every URL was opened and checked on
 * Dec 18, 2026 before it was added. They are reviewed in the PR like copy.
 *
 * Like the summaries, nothing is written to the database: the sources are
 * laid over the lesson when it is read, as validationData.sources, which is
 * what every surface already renders (React page, crawler HTML, JSON-LD
 * citation, /topic/<slug>.md, llms-full.txt). Reviewed sources come first;
 * any sources saved by the research step follow, without duplicates.
 * Turn them all off with LESSON_SOURCES=off.
 */
export interface LessonSource {
  title: string;
  url: string;
}

const s = (title: string, url: string): LessonSource => ({ title, url });

export const LESSON_SOURCES: Record<string, LessonSource[]> = {
  // -- Homepage sample lessons --
  "how-chatgpt-works": [
    s("Introducing ChatGPT (OpenAI)", "https://openai.com/index/chatgpt/"),
    s("Training language models to follow instructions with human feedback (Ouyang et al., 2022)", "https://arxiv.org/abs/2203.02155"),
    s("Attention Is All You Need (Vaswani et al., 2017)", "https://arxiv.org/abs/1706.03762"),
  ],
  "cryptocurrency-basics": [
    s("Bitcoin: A Peer-to-Peer Electronic Cash System (Satoshi Nakamoto, 2008)", "https://bitcoin.org/bitcoin.pdf"),
    s("NIST IR 8202: Blockchain Technology Overview", "https://csrc.nist.gov/pubs/ir/8202/final"),
    s("What To Know About Cryptocurrency and Scams (U.S. Federal Trade Commission)", "https://consumer.ftc.gov/articles/what-know-about-cryptocurrency-and-scams"),
  ],
  "personal-finance-101": [
    s("MyMoney.gov (U.S. Financial Literacy and Education Commission)", "https://www.mymoney.gov/"),
    s("Evidence-Based Strategies to Build Emergency Savings (Consumer Financial Protection Bureau)", "https://files.consumerfinance.gov/f/documents/cfpb_evidence-based-strategies-build-emergency-savings_report_2020-07.pdf"),
    s("Compound Interest Calculator (Investor.gov, U.S. SEC)", "https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator"),
  ],
  "climate-change-science": [
    s("Climate Change (NASA Science)", "https://science.nasa.gov/climate-change/"),
    s("Trends in Atmospheric Carbon Dioxide (NOAA Global Monitoring Laboratory)", "https://gml.noaa.gov/ccgg/trends/"),
    s("Climate Change 2021: The Physical Science Basis, Summary for Policymakers (IPCC AR6 WG1)", "https://www.ipcc.ch/report/ar6/wg1/chapter/summary-for-policymakers/"),
  ],
  "how-the-internet-works": [
    s("How does the Internet work? (MDN Web Docs)", "https://developer.mozilla.org/en-US/docs/Learn_web_development/Howto/Web_mechanics/How_does_the_Internet_work"),
    s("RFC 791: Internet Protocol (IETF)", "https://www.rfc-editor.org/rfc/rfc791"),
    s("RFC 9293: Transmission Control Protocol (IETF)", "https://www.rfc-editor.org/rfc/rfc9293"),
    s("RFC 1034: Domain Names, Concepts and Facilities (IETF)", "https://www.rfc-editor.org/rfc/rfc1034"),
  ],
  "the-scientific-method": [
    s("Scientific Method (Stanford Encyclopedia of Philosophy)", "https://plato.stanford.edu/entries/scientific-method/"),
    s("Understanding Science: How Science Really Works (UC Museum of Paleontology, Berkeley)", "https://undsci.berkeley.edu/"),
  ],

  // -- Math --
  "factors": [
    s("Grade 4 Operations & Algebraic Thinking, 4.OA.B.4: factor pairs (Common Core State Standards)", "https://www.thecorestandards.org/Math/Content/4/OA/"),
    s("Factor (Wolfram MathWorld)", "https://mathworld.wolfram.com/Factor.html"),
    s("Multiple (Wolfram MathWorld)", "https://mathworld.wolfram.com/Multiple.html"),
  ],
  "how-prime-numbers-work": [
    s("Prime Number (Wolfram MathWorld)", "https://mathworld.wolfram.com/PrimeNumber.html"),
    s("Fundamental Theorem of Arithmetic (Wolfram MathWorld)", "https://mathworld.wolfram.com/FundamentalTheoremofArithmetic.html"),
    s("Euclid's Elements, Book IX, Proposition 20: there are infinitely many primes (Clark University)", "https://mathcs.clarku.edu/~djoyce/java/elements/bookIX/propIX20.html"),
  ],
  "understanding-probability": [
    s("Introductory Statistics 2e, Chapter 3: Probability Topics (OpenStax)", "https://openstax.org/books/introductory-statistics-2e/pages/3-introduction"),
    s("Grade 7 Statistics & Probability, 7.SP.C (Common Core State Standards)", "https://www.thecorestandards.org/Math/Content/7/SP/"),
  ],
  "what-is-calculus": [
    s("Calculus Volume 1 (OpenStax, free textbook)", "https://openstax.org/details/books/calculus-volume-1"),
    s("18.01SC Single Variable Calculus (MIT OpenCourseWare)", "https://ocw.mit.edu/courses/18-01sc-single-variable-calculus-fall-2010/"),
    s("Fundamental Theorems of Calculus (Wolfram MathWorld)", "https://mathworld.wolfram.com/FundamentalTheoremsofCalculus.html"),
  ],
  "how-logarithms-work": [
    s("College Algebra 2e, 6.3 Logarithmic Functions (OpenStax)", "https://openstax.org/books/college-algebra-2e/pages/6-3-logarithmic-functions"),
    s("Logarithm (Wolfram MathWorld)", "https://mathworld.wolfram.com/Logarithm.html"),
    s("Earthquake Magnitude, Energy Release, and Shaking Intensity (U.S. Geological Survey)", "https://www.usgs.gov/programs/earthquake-hazards/earthquake-magnitude-energy-release-and-shaking-intensity"),
  ],
  "what-is-exponential-growth": [
    s("College Algebra 2e, 6.1 Exponential Functions (OpenStax)", "https://openstax.org/books/college-algebra-2e/pages/6-1-exponential-functions"),
    s("Exponential Growth (Wolfram MathWorld)", "https://mathworld.wolfram.com/ExponentialGrowth.html"),
  ],
  "what-is-a-standard-deviation": [
    s("Introductory Statistics 2e, 2.7 Measures of the Spread of the Data (OpenStax)", "https://openstax.org/books/introductory-statistics-2e/pages/2-7-measures-of-the-spread-of-the-data"),
    s("NIST/SEMATECH e-Handbook of Statistical Methods, 1.3.5.6 Measures of Scale", "https://www.itl.nist.gov/div898/handbook/eda/section3/eda356.htm"),
  ],
  "bayes-theorem-explained": [
    s("Bayes' Theorem (Stanford Encyclopedia of Philosophy)", "https://plato.stanford.edu/entries/bayes-theorem/"),
    s("Bayes' Theorem (Wolfram MathWorld)", "https://mathworld.wolfram.com/BayesTheorem.html"),
  ],

  // -- Science --
  "how-photosynthesis-works": [
    s("Biology 2e, 8.1 Overview of Photosynthesis (OpenStax)", "https://openstax.org/books/biology-2e/pages/8-1-overview-of-photosynthesis"),
    s("Photosynthesis (National Geographic Education)", "https://education.nationalgeographic.org/resource/photosynthesis/"),
  ],
  "how-dna-works": [
    s("Deoxyribonucleic Acid (DNA) Fact Sheet (National Human Genome Research Institute)", "https://www.genome.gov/about-genomics/fact-sheets/Deoxyribonucleic-Acid-Fact-Sheet"),
    s("What is DNA? (MedlinePlus Genetics, U.S. National Library of Medicine)", "https://medlineplus.gov/genetics/understanding/basics/dna/"),
    s("Biology 2e, 14.2 DNA Structure and Sequencing (OpenStax)", "https://openstax.org/books/biology-2e/pages/14-2-dna-structure-and-sequencing"),
  ],
  "how-the-water-cycle-works": [
    s("The Water Cycle (U.S. Geological Survey Water Science School)", "https://www.usgs.gov/special-topics/water-science-school/science/water-cycle"),
    s("The Water Cycle (NOAA Education)", "https://www.noaa.gov/education/resource-collections/freshwater/water-cycle"),
    s("The Water Cycle (NASA Global Precipitation Measurement)", "https://gpm.nasa.gov/education/water-cycle"),
  ],
  "how-gravity-works": [
    s("What Is Gravity? (NASA Space Place)", "https://spaceplace.nasa.gov/what-is-gravity/en/"),
    s("University Physics Volume 1, 13.1 Newton's Law of Universal Gravitation (OpenStax)", "https://openstax.org/books/university-physics-volume-1/pages/13-1-newtons-law-of-universal-gravitation"),
  ],
  "how-electricity-works": [
    s("Electricity Explained (U.S. Energy Information Administration)", "https://www.eia.gov/energyexplained/electricity/"),
    s("College Physics 2e, 20.1 Current (OpenStax)", "https://openstax.org/books/college-physics-2e/pages/20-1-current"),
  ],
  "how-the-immune-system-works": [
    s("Overview of the Immune System (NIAID, National Institutes of Health)", "https://www.niaid.nih.gov/research/immune-system-overview"),
    s("Immune System and Disorders (MedlinePlus, U.S. National Library of Medicine)", "https://medlineplus.gov/immunesystemanddisorders.html"),
    s("Biology 2e, 42.1 Innate Immune Response (OpenStax)", "https://openstax.org/books/biology-2e/pages/42-1-innate-immune-response"),
  ],
  "how-vaccines-work": [
    s("How do vaccines work? (World Health Organization)", "https://www.who.int/news-room/feature-stories/detail/how-do-vaccines-work"),
    s("Explaining How Vaccines Work (U.S. CDC)", "https://www.cdc.gov/vaccines/basics/explaining-how-vaccines-work.html"),
    s("Vaccines Work (U.S. Department of Health and Human Services)", "https://www.hhs.gov/immunization/basics/work/index.html"),
  ],
  "how-evolution-works": [
    s("Evolution 101 (Understanding Evolution, UC Museum of Paleontology, Berkeley)", "https://evolution.berkeley.edu/evolution-101/"),
    s("Biology 2e, 18.1 Understanding Evolution (OpenStax)", "https://openstax.org/books/biology-2e/pages/18-1-understanding-evolution"),
  ],
  "how-the-heart-works": [
    s("How the Heart Works: How Blood Flows through the Heart (NHLBI, National Institutes of Health)", "https://www.nhlbi.nih.gov/health/heart/blood-flow"),
    s("Anatomy and Physiology 2e, 19.1 Heart Anatomy (OpenStax)", "https://openstax.org/books/anatomy-and-physiology-2e/pages/19-1-heart-anatomy"),
  ],
  "how-volcanoes-work": [
    s("About Volcanoes (U.S. Geological Survey Volcano Hazards Program)", "https://www.usgs.gov/programs/VHP/about-volcanoes"),
    s("Global Volcanism Program (Smithsonian Institution)", "https://volcano.si.edu/"),
    s("Volcanoes, Craters & Lava Flows (U.S. National Park Service)", "https://www.nps.gov/subjects/volcanoes/index.htm"),
  ],
  "how-earthquakes-happen": [
    s("The Science of Earthquakes (U.S. Geological Survey)", "https://www.usgs.gov/programs/earthquake-hazards/science-earthquakes"),
    s("Earthquake Magnitude, Energy Release, and Shaking Intensity (U.S. Geological Survey)", "https://www.usgs.gov/programs/earthquake-hazards/earthquake-magnitude-energy-release-and-shaking-intensity"),
  ],

  // -- Money and technology --
  "how-compound-interest-works": [
    s("What is compound interest? (Investor.gov, U.S. SEC)", "https://www.investor.gov/additional-resources/information/youth/teachers-classroom-resources/what-compound-interest"),
    s("Money Smart, Chapter 5: Compound Interest (FDIC)", "https://www.fdic.gov/consumer-resource-center/chapter-5-compound-interest"),
    s("Compound Interest Calculator (Investor.gov, U.S. SEC)", "https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator"),
  ],
  "how-inflation-works": [
    s("Inflation: Prices on the Rise (IMF Finance & Development)", "https://www.imf.org/en/Publications/fandd/issues/Series/Back-to-Basics/Inflation"),
    s("Consumer Price Index (U.S. Bureau of Labor Statistics)", "https://www.bls.gov/cpi/"),
    s("Why does the Federal Reserve aim for inflation of 2 percent over the longer run? (Federal Reserve Board)", "https://www.federalreserve.gov/faqs/economy_14400.htm"),
  ],
  "how-supply-and-demand-works": [
    s("Principles of Economics 3e, 3.1 Demand, Supply, and Equilibrium (OpenStax)", "https://openstax.org/books/principles-economics-3e/pages/3-1-demand-supply-and-equilibrium-in-markets-for-goods-and-services"),
    s("Supply and Demand: Why Markets Tick (IMF Finance & Development)", "https://www.imf.org/en/Publications/fandd/issues/Series/Back-to-Basics/Supply-and-Demand"),
  ],
  "how-large-language-models-work": [
    s("Attention Is All You Need (Vaswani et al., 2017)", "https://arxiv.org/abs/1706.03762"),
    s("Language Models are Few-Shot Learners (Brown et al., 2020)", "https://arxiv.org/abs/2005.14165"),
    s("On the Opportunities and Risks of Foundation Models (Stanford CRFM, 2021)", "https://arxiv.org/abs/2108.07258"),
  ],
  "how-the-stock-market-works": [
    s("Stocks FAQs (Investor.gov, U.S. SEC)", "https://www.investor.gov/introduction-investing/investing-basics/investment-products/stocks"),
    s("Stocks (FINRA)", "https://www.finra.org/investors/investing/investment-products/stocks"),
  ],
};

/** False when LESSON_SOURCES=off (the rollback switch). */
export function sourcesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.LESSON_SOURCES || "").toLowerCase() !== "off";
}

/**
 * The lesson with its reviewed sources placed first in validationData.sources,
 * followed by any research sources already stored (duplicates by URL dropped).
 * Returns a copy; the stored lesson is never changed. Lessons without reviewed
 * sources, or with LESSON_SOURCES=off, come back as the same object.
 */
export function withLessonSources<T extends { slug: string }>(topic: T, env: NodeJS.ProcessEnv = process.env): T {
  const reviewed = sourcesEnabled(env) ? LESSON_SOURCES[topic.slug] : undefined;
  if (!reviewed?.length) return topic;
  const raw = (topic as { validationData?: unknown }).validationData;
  const data = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const stored = Array.isArray(data.sources) ? (data.sources as { url?: unknown }[]) : [];
  const seen = new Set(reviewed.map((r) => r.url));
  const extra = stored.filter((x) => !(x && typeof x.url === "string" && seen.has(x.url)));
  return { ...topic, validationData: { ...data, sources: [...reviewed, ...extra] } };
}
