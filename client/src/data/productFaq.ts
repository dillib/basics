/**
 * The four product areas plus worksheets, and a short FAQ for each area page.
 * Shown on the pages (ProductFaq, MoreWaysToLearn) and served to crawlers and
 * AI engines (server/seo.ts: snapshots + FAQPage JSON-LD), so keep answers
 * factual and in sync with how the product works.
 */

export const PRODUCT_AREAS: { href: string; name: string; blurb: string }[] = [
  { href: "/topics", name: "Learn any topic", blurb: "Lessons that explain any subject from first principles, for kids, teens and adults." },
  { href: "/homework", name: "Homework help", blurb: "Snap or type a problem and work it out step by step, kindergarten to grade 12." },
  { href: "/test-prep", name: "Test prep", blurb: "Paste practice questions and learn the ideas they test, with hints and answers." },
  { href: "/tutor", name: "Tutor for kids", blurb: "A patient one-on-one tutor for math, reading and writing, kindergarten to grade 8." },
  { href: "/worksheets", name: "Math worksheets", blurb: "Free worksheets for kindergarten to grade 8. Print them with answer keys or play online." },
];

export const PRODUCT_FAQ: Record<string, { q: string; a: string }[]> = {
  "/topics": [
    { q: "What is a first-principles lesson?", a: "It starts from the few basic truths a topic rests on and builds the rest from them, step by step, with analogies and examples. You learn why something works, not just the facts about it." },
    { q: "Can I get a lesson on a topic that isn't in the library?", a: "Yes. Type any topic and BasicsTutor writes a new lesson in about 30 seconds, at a kid, teen or adult level." },
    { q: "Are the lessons free?", a: "Yes. Every lesson in the library is free to read while BasicsTutor is in early access, with a quiz and a printable reference sheet." },
    { q: "How accurate are the lessons?", a: "Each lesson is written with AI, checked by a separate fact-checking step and corrected when readers flag a problem. Our most-read lessons list checkable sources at the end of the lesson, and we are adding them to more lessons." },
  ],
  "/homework": [
    { q: "Does homework help give me the answer?", a: "No. It works out the problem privately first, then guides you one step at a time with questions and hints that get more specific only when you're stuck, so you can do the next one alone." },
    { q: "What grades and subjects does it cover?", a: "Kindergarten to grade 12: math, science, reading, writing and social studies." },
    { q: "Can I upload a whole worksheet?", a: "Yes. Take a photo of the page and the tutor goes through the problems one at a time." },
    { q: "Do I need an account?", a: "No. It's free with no sign-up. Photos are read once and not kept, and sessions are deleted after 30 days." },
  ],
  "/test-prep": [
    { q: "How does test prep work?", a: "Paste your practice questions or a photo of them. BasicsTutor groups them by the ideas they test, explains each idea with a worked example, then lets you try every question with hints." },
    { q: "Will it just show me the answers?", a: "Answers appear after you've had a try, so you find out what you know and what to practice." },
    { q: "What kinds of tests does it help with?", a: "School quizzes and unit tests, homework sets and practice exams in any subject, as long as you can paste or photograph the questions." },
    { q: "Is test prep free?", a: "Yes, while BasicsTutor is in early access." },
  ],
  "/tutor": [
    { q: "What ages is the tutor for?", a: "Kindergarten to grade 8. It helps with math, reading and writing, and younger kids can read aloud and talk instead of typing." },
    { q: "Does the tutor do my child's homework?", a: "No. It asks questions and gives hints one step at a time so your child does the thinking. In writing, your child writes every word." },
    { q: "Is it safe for kids?", a: "There are no accounts and no names. Every message is safety-checked, photos are not kept and sessions are deleted after 30 days." },
    { q: "How much does it cost?", a: "It's free while BasicsTutor is in early access, with no sign-up." },
  ],
};
