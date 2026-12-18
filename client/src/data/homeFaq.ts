/**
 * Home page FAQ. Shown on the page (HomeFaq) and served to crawlers and AI
 * engines (server/seo.ts: snapshot + FAQPage JSON-LD), so keep answers
 * factual and in sync with how the product actually works.
 */
export const HOME_FAQ: { q: string; a: string }[] = [
  {
    q: "What is BasicsTutor?",
    a: "BasicsTutor explains any topic from first principles: the few basic truths it rests on, rebuilt step by step with analogies, a quiz and a printable reference sheet. It also has a homework helper, a kids' tutor and test prep, all built on the same idea: understand it, don't memorize it.",
  },
  {
    q: "Is BasicsTutor free?",
    a: "Yes. Lessons, homework help, the kids' tutor and test prep are free while BasicsTutor is in early access. You don't need an account to use the tutor or homework help.",
  },
  {
    q: "Does the homework helper just give the answer?",
    a: "No. It works out the problem privately first, then guides the student one step at a time with questions and hints that get more specific only when they're stuck. The goal is that the student can do the next one alone.",
  },
  {
    q: "What ages and subjects does it cover?",
    a: "Homework help covers kindergarten to grade 12 in math, science, reading, writing and social studies. The kids' tutor covers math, reading and writing for kindergarten to grade 8. Lessons come in kid, teen and adult levels.",
  },
  {
    q: "How do you make sure lessons are accurate?",
    a: "Each lesson is written with AI, checked by a separate fact-checking step, and corrected when readers flag a problem. Our most-read lessons list checkable sources, such as free textbooks and government science agencies, at the end of the lesson, and we are adding them to more lessons.",
  },
  {
    q: "Is it safe for kids?",
    a: "Every tutor message is safety-checked, homework photos are read once and not kept, and tutor sessions are deleted after 30 days. Kids are asked not to share names, schools or other personal details.",
  },
];
