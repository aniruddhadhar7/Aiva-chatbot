// Curated, local questions keep practice usable without an API key or paid service.
const q = (question, options, correctOption, explanation) => ({question, options, correctOption, explanation});
export const practiceQuestions = {
  "C Output & Pointer MCQs": [
    q("What does `sizeof(char)` evaluate to in C?", ["1", "2", "4", "It depends on the character"], "A", "The C standard defines sizeof(char) as exactly one byte."),
    q("What does `*p` mean when `p` is a valid pointer to an integer?", ["The address of p", "The integer pointed to by p", "The size of p", "A new pointer"], "B", "The unary * operator dereferences p and accesses the object it points to.")
  ],
  "Java Core & OOPs MCQs": [
    q("Which Java keyword prevents a method from being overridden?", ["static", "final", "private", "abstract"], "B", "A final method cannot be overridden by subclasses."),
    q("Which method compares the contents of two Java strings?", ["equals()", "==", "compareAddress()", "same()"], "A", "String.equals() compares character contents; == compares references.")
  ],
  "C++ & STL MCQs": [
    q("Which STL container provides constant-time random access?", ["std::list", "std::vector", "std::set", "std::queue"], "B", "std::vector stores elements contiguously and supports constant-time indexing."),
    q("Which keyword allows a derived class to override a base-class method through a base pointer?", ["virtual", "inline", "static", "constexpr"], "A", "A virtual base method enables dynamic dispatch when overridden in a derived class.")
  ],
  "Python Scripting MCQs": [
    q("Which Python collection is immutable?", ["list", "set", "dict", "tuple"], "D", "A tuple cannot be modified after creation, unlike a list, set or dictionary."),
    q("What is the result of `len([1, 2, 3])`?", ["2", "3", "4", "An error"], "B", "The list has three elements, so len returns 3.")
  ],
  "DSA & Complexity MCQs": [
    q("What is the worst-case time complexity of binary search on a sorted array?", ["O(1)", "O(log n)", "O(n)", "O(n²)"], "B", "Binary search halves the remaining search range at each step."),
    q("Which data structure follows first-in, first-out order?", ["Stack", "Queue", "Heap", "Tree"], "B", "A queue removes elements in the order in which they were added.")
  ],
  "DBMS & SQL Queries MCQs": [
    q("Which SQL clause filters grouped results after aggregation?", ["WHERE", "ORDER BY", "HAVING", "FROM"], "C", "HAVING filters groups after GROUP BY and aggregate functions have been applied."),
    q("What does a primary key identify?", ["A unique row", "Every duplicate value", "Only a table name", "A database server"], "A", "A primary key uniquely identifies each row in a table and cannot be NULL.")
  ],
  "OS & Networks MCQs": [
    q("Which protocol establishes a reliable, ordered byte stream?", ["UDP", "TCP", "IP", "ARP"], "B", "TCP provides reliable, ordered delivery using acknowledgements and retransmission."),
    q("Which operating-system component chooses the next process to run?", ["Scheduler", "Compiler", "Assembler", "Linker"], "A", "The CPU scheduler selects a runnable process or thread for execution.")
  ]
};

export function selectPracticeQuestion(category, recent = [], random = Math.random) {
  const pool = practiceQuestions[category] || Object.values(practiceQuestions).flat();
  const asked = new Set((Array.isArray(recent) ? recent : []).filter(x => typeof x === "string").map(x => x.trim().toLowerCase()));
  const unseen = pool.filter(item => !asked.has(item.question.trim().toLowerCase()));
  const candidates = unseen.length ? unseen : pool;
  return candidates[Math.floor(random() * candidates.length)];
}
