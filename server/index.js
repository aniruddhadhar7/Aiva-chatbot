import "dotenv/config";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { selectPracticeQuestion } from "./practiceQuestions.js";

dotenv.config({ path: fileURLToPath(new URL(".env", import.meta.url)), quiet: true });

const app = express();
app.use(cors());
app.use(express.json());

// Extract all available API keys into a resilient multi-key pool
const getAvailableApiKeys = (customHeaderKey = "") => {
  const keys = new Set();
  if (customHeaderKey && typeof customHeaderKey === "string" && customHeaderKey.trim()) {
    keys.add(customHeaderKey.trim());
  }
  if (process.env.GEMINI_API_KEYS) {
    process.env.GEMINI_API_KEYS.split(",").forEach((k) => {
      if (k.trim()) keys.add(k.trim());
    });
  }
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    keys.add(process.env.GEMINI_API_KEY.trim());
  }
  return Array.from(keys);
};

// Priority list of fast models with fallback
const CANDIDATE_MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
].filter(Boolean);

// Clean JSON response string safely
const cleanJson = (text) => {
  if (!text) return null;
  try {
    // Strip only an outer JSON fence. Code fences inside JSON strings are data.
    const cleaned = text.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```\s*$/i, "$1");
    return JSON.parse(cleaned);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
};

// Robust multi-key and multi-model caller with automatic failover
async function callGeminiWithKeyAndModelRotation(customHeaderKey, apiCallFn, {models = CANDIDATE_MODELS, signal} = {}) {
  const apiKeys = getAvailableApiKeys(customHeaderKey);
  let lastError = null;

  for (const currentKey of apiKeys) {
    const aiInstance = new GoogleGenAI({ apiKey: currentKey });
    for (const modelName of models) {
      try {
        if (signal?.aborted) throw new Error("Request timed out");
        const result = await apiCallFn(aiInstance, modelName);
        return result;
      } catch (err) {
        if (signal?.aborted) throw err;
        if (err.partialResponse) throw err;
        console.warn(`[Failover] Model (${modelName}) failed: ${err.message}`);
        lastError = err;
        // If error is 429 quota or rate limit, break out of this key to try the next key immediately
        if (err.message && (err.message.includes("429") || err.message.includes("quota") || err.message.includes("RESOURCE_EXHAUSTED"))) {
          break;
        }
      }
    }
  }

  throw lastError || new Error("No available Gemini API key responded");
}

// Smart Local Fallback Response Engine for Common Placement Concepts
const getLocalSmartResponse = (promptText = "") => {
  const query = promptText.toLowerCase();

  if (query.includes("malloc") && query.includes("calloc")) {
    return `### Difference between \`malloc()\` and \`calloc()\` in C:

| Feature | \`malloc()\` | \`calloc()\` |
| :--- | :--- | :--- |
| **Full Form** | Memory Allocation | Contiguous Allocation |
| **Arguments** | 1 argument: \`malloc(size_t size)\` | 2 arguments: \`calloc(size_t num, size_t size)\` |
| **Initialization**| Allocates uninitialized memory (contains **garbage values**). | Initializes all allocated bytes to **zero (0)**. |
| **Speed** | Marginally faster as it skips initialization. | Slightly slower due to zero-clearing. |
| **Return Value** | Returns \`void*\` pointer to first byte, or \`NULL\` on failure. | Returns \`void*\` pointer to first byte, or \`NULL\` on failure. |

\`\`\`c
// Example Usage:
int *arr1 = (int*) malloc(5 * sizeof(int)); // Garbage values
int *arr2 = (int*) calloc(5, sizeof(int));  // All elements are 0
\`\`\`
`;
  }

  if (query.includes("acid") || query.includes("dbms")) {
    return `### ACID Properties in DBMS (Fund Transfer Example)

1. **Atomicity (All or Nothing)**: Either all operations of a transaction execute successfully, or none do. If money is deducted from Account A, it must reach Account B; if power fails midway, it rolls back.
2. **Consistency**: The database remains in a valid state before and after the transaction (Total sum in Account A + B remains unchanged).
3. **Isolation**: Concurrent transactions execute without interfering with one another.
4. **Durability**: Once committed, changes persist permanently even in the event of a system crash.`;
  }

  if (query.includes("oops") || query.includes("pillar")) {
    return `### 4 Pillars of OOPs (Object-Oriented Programming):

1. **Encapsulation**: Bundling data (variables) and methods (functions) inside a single unit (class) and restricting direct access using private access modifiers (getters/setters).
2. **Abstraction**: Hiding internal implementation details and exposing only the essential interface (using abstract classes or interfaces).
3. **Inheritance**: Mechanism where a child class acquires properties and behaviors from a parent class (\`extends\` / \`:\`), promoting code reusability.
4. **Polymorphism**: Ability of a message or function to be processed in more than one form (Compile-time Method Overloading & Runtime Method Overriding).`;
  }

  return `### Key Concept Summary for: "${promptText}"

* **Definition & Core Purpose**: In technical interviews, start by defining the term directly in 1-2 clear sentences.
* **Working Mechanism**: Explain how memory, time complexity, or execution flow works under the hood.
* **Trade-offs / Alternatives**: Compare with standard alternatives (e.g. Array vs Linked List, TCP vs UDP, Stack vs Heap).
* **Placement Tip**: Mention edge cases and write a quick code snippet with proper syntax when discussing this in the interview round.`;
};

// Curated Anti-Repeat High-Yield Campus Placement Question Bank
const FALLBACK_QUESTIONS = {
  "Placement Technical MCQ & Pseudo-Code": [
    {
      question: "What will be the output of the following C code snippet?\n```c\n#include <stdio.h>\n\nint main() {\n    int a = 10, b = 20;\n    if (a = 5) {\n        b = 30;\n    }\n    printf(\"%d %d\", a, b);\n    return 0;\n}\n```",
      options: [
        "A) 10 20",
        "B) 5 30",
        "C) 10 30",
        "D) Compilation Error"
      ],
      correctOption: "B",
      explanation: "In the `if (a = 5)` statement, it is an assignment operator (`=`), not a comparison (`==`). The value 5 is assigned to `a`, which evaluates to truthy (non-zero). Hence, the if block executes, setting `b = 30`. Output is `5 30`.",
      topic: "Placement Technical MCQ & Pseudo-Code",
      difficulty: "Easy",
      companyTag: "TCS NQT / Infosys",
      pyqFrequency: "Asked in 85% Technical MCQ Rounds",
      expectedKeyPoints: ["Assignment vs comparison operator in C", "Non-zero integer evaluated as truthy in conditional"]
    },
    {
      question: "What is the time complexity of searching an element in a balanced Binary Search Tree (AVL / Red-Black Tree) containing N elements?",
      options: [
        "A) O(1)",
        "B) O(log N)",
        "C) O(N)",
        "D) O(N log N)"
      ],
      correctOption: "B",
      explanation: "In a balanced BST, the height of the tree is strictly bounded by O(log N). Every comparison eliminates half the remaining subtrees, making search time complexity O(log N).",
      topic: "Placement Technical MCQ & Pseudo-Code",
      difficulty: "Easy",
      companyTag: "Accenture / Cognizant",
      pyqFrequency: "Top Technical MCQ PYQ",
      expectedKeyPoints: ["Balanced tree height property", "Logarithmic search time"]
    },
    {
      question: "What is the output of the following Python code?\n```python\nx = [1, 2, 3]\ny = x\ny.append(4)\nprint(x)\n```",
      options: [
        "A) [1, 2, 3]",
        "B) [1, 2, 3, 4]",
        "C) [4, 1, 2, 3]",
        "D) TypeError"
      ],
      correctOption: "B",
      explanation: "In Python, lists are mutable objects. The assignment `y = x` copies the object reference, not the list itself. Modifying `y` directly affects `x` since both point to the same memory location in heap.",
      topic: "Placement Technical MCQ & Pseudo-Code",
      difficulty: "Easy",
      companyTag: "Wipro / Capgemini",
      pyqFrequency: "Core Python Assessment Question",
      expectedKeyPoints: ["Reference assignment in Python lists", "Mutability mechanics"]
    },
    {
      question: "Which of the following sorting algorithms is Stable and guarantees O(N log N) worst-case time complexity?",
      options: [
        "A) QuickSort",
        "B) MergeSort",
        "C) HeapSort",
        "D) SelectionSort"
      ],
      correctOption: "B",
      explanation: "MergeSort always divides the array in half and merges sorted sub-arrays, guaranteeing O(N log N) time in best, average, and worst cases while preserving relative order of equal elements (Stable). QuickSort is not stable and has O(N^2) worst case; HeapSort is not stable.",
      topic: "Placement Technical MCQ & Pseudo-Code",
      difficulty: "Easy",
      companyTag: "Amazon / Microsoft / Zoho",
      pyqFrequency: "Universal Placement MCQ",
      expectedKeyPoints: ["Stability in sorting algorithms", "Worst case complexity comparison"]
    },
    {
      question: "What will be the output of the following Java snippet?\n```java\nString s1 = \"Java\";\nString s2 = new String(\"Java\");\nSystem.out.println(s1 == s2);\nSystem.out.println(s1.equals(s2));\n```",
      options: [
        "A) true, true",
        "B) false, true",
        "C) true, false",
        "D) false, false"
      ],
      correctOption: "B",
      explanation: "`s1` is created in String Constant Pool (SCP), while `s2` is created in normal heap memory. `==` checks reference addresses (different -> false), while `.equals()` checks content ('Java' == 'Java' -> true).",
      topic: "Placement Technical MCQ & Pseudo-Code",
      difficulty: "Easy",
      companyTag: "TCS / Tech Mahindra",
      pyqFrequency: "Top Java MCQ Question",
      expectedKeyPoints: ["String Constant Pool vs Heap", "Reference equality vs content equality"]
    },
    {
      question: "In SQL, which clause is used to filter groups created by the `GROUP BY` clause?",
      options: [
        "A) WHERE",
        "B) HAVING",
        "C) ORDER BY",
        "D) FILTER"
      ],
      correctOption: "B",
      explanation: "`WHERE` filters individual rows before grouping. `HAVING` filters aggregated group results after `GROUP BY` is executed.",
      topic: "Placement Technical MCQ & Pseudo-Code",
      difficulty: "Easy",
      companyTag: "Cognizant / Accenture",
      pyqFrequency: "Standard SQL MCQ",
      expectedKeyPoints: ["WHERE vs HAVING clause difference", "Filtering after aggregation"]
    }
  ],
  "C Programming": [
    {
      question: "What is the difference between malloc() and calloc() in C, and why is typecasting needed?",
      topic: "C Programming",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Wipro",
      pyqFrequency: "Asked in 85% Technical Rounds",
      expectedKeyPoints: [
        "malloc() allocates single uninitialized block (garbage values); calloc() allocates multiple zero-initialized blocks",
        "Syntax: malloc(size) vs calloc(num, element_size)",
        "Both return void pointer (void*) and NULL on failure"
      ]
    },
    {
      question: "Explain the difference between Pass by Value and Pass by Reference using pointers in C.",
      topic: "C Programming",
      difficulty: "Easy",
      companyTag: "Accenture / Cognizant",
      pyqFrequency: "Top Technical Viva PYQ",
      expectedKeyPoints: [
        "Pass by value copies data; modifications don't reflect in caller",
        "Pass by reference passes memory address via pointers (&x); caller data is modified",
        "Swap function example using pointers"
      ]
    },
    {
      question: "What is a Dangling Pointer, Null Pointer, and Wild Pointer in C? How do you prevent memory leaks?",
      topic: "C Programming",
      difficulty: "Easy",
      companyTag: "Capgemini / Tech Mahindra",
      pyqFrequency: "Frequent Memory PYQ",
      expectedKeyPoints: [
        "Dangling: Points to freed memory location",
        "Null: Points to NULL (0x0)",
        "Wild: Uninitialized pointer pointing anywhere in memory",
        "Prevention: Free allocated memory and set pointer to NULL"
      ]
    },
    {
      question: "Explain the 4 Storage Classes in C (auto, static, extern, register) and their scope & lifetime.",
      topic: "C Programming",
      difficulty: "Easy",
      companyTag: "TCS / Wipro / Infosys",
      pyqFrequency: "Core C Placement PYQ",
      expectedKeyPoints: [
        "auto: Local scope, stack memory, destroyed on function exit",
        "static: Retains value across function calls throughout program lifetime",
        "extern: Global scope across multiple source files",
        "register: Request CPU register storage for fast access"
      ]
    }
  ],
  "Java (Core & OOPs)": [
    {
      question: "Why is the `main` method declared as `public static void main(String[] args)` in Java?",
      topic: "Java (Core & OOPs)",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Cognizant",
      pyqFrequency: "Top 1 Essential Placement Question",
      expectedKeyPoints: [
        "public: Globally accessible by JVM",
        "static: Allows JVM to call main without instantiating class",
        "void: No return value expected",
        "String[] args: Accepts command-line parameters"
      ]
    },
    {
      question: "What is the difference between `==` operator and `.equals()` method in Java, and why is String immutable?",
      topic: "Java (Core & OOPs)",
      difficulty: "Easy",
      companyTag: "Accenture / Wipro / Amazon",
      pyqFrequency: "Asked in 90% Java Rounds",
      expectedKeyPoints: [
        "== compares object references/memory addresses",
        ".equals() compares actual character content",
        "String immutability provides security, thread-safety, and String Constant Pool caching"
      ]
    },
    {
      question: "Explain the difference between Method Overloading and Method Overriding in Java.",
      topic: "Java (Core & OOPs)",
      difficulty: "Easy",
      companyTag: "Infosys / Capgemini",
      pyqFrequency: "Core Java Placement PYQ",
      expectedKeyPoints: [
        "Overloading: Same class, same name, different parameters (Compile-time)",
        "Overriding: Subclass overrides parent method with exact signature (Runtime)",
        "Rules: Return type must be covariant, access modifier cannot be more restrictive"
      ]
    },
    {
      question: "What is the difference between `final`, `finally`, and `finalize()` in Java?",
      topic: "Java (Core & OOPs)",
      difficulty: "Easy",
      companyTag: "TCS / Tech Mahindra",
      pyqFrequency: "Frequent Campus PYQ",
      expectedKeyPoints: [
        "final: Constant variable, non-overridable method, non-inheritable class",
        "finally: Block in try-catch that executes unconditionally for resource cleanup",
        "finalize(): Method called by Garbage Collector before destroying object (deprecated)"
      ]
    }
  ],
  "C++ (OOPs & STL)": [
    {
      question: "What is a Virtual Function in C++ and how does Runtime Polymorphism work using vtable and vptr?",
      topic: "C++ (OOPs & STL)",
      difficulty: "Easy",
      companyTag: "Amazon / Microsoft / Zoho",
      pyqFrequency: "Top C++ Interview Question",
      expectedKeyPoints: [
        "Virtual function enables dynamic method dispatch when calling overridden methods via base pointer",
        "vtable: Array of function pointers created for each class",
        "vptr: Hidden pointer inside each object pointing to class vtable"
      ]
    },
    {
      question: "What is the difference between `struct` and `class` in C++?",
      topic: "C++ (OOPs & STL)",
      difficulty: "Easy",
      companyTag: "TCS / Infosys",
      pyqFrequency: "Classic C++ Viva PYQ",
      expectedKeyPoints: [
        "Members and inheritance are public by default in struct",
        "Members and inheritance are private by default in class",
        "Both support member functions, constructors, and inheritance"
      ]
    },
    {
      question: "What is the difference between `vector` and `list` in C++ Standard Template Library (STL)?",
      topic: "C++ (OOPs & STL)",
      difficulty: "Easy",
      companyTag: "Accenture / Cognizant",
      pyqFrequency: "High Frequency STL Question",
      expectedKeyPoints: [
        "vector: Dynamic contiguous array, fast random access O(1), costly middle insertion O(n)",
        "list: Doubly linked list, non-contiguous, fast insertion/deletion O(1), no random access O(n)"
      ]
    }
  ],
  "Python (Core & Scripting)": [
    {
      question: "What is the difference between List and Tuple in Python, and when should you choose one over the other?",
      topic: "Python (Core & Scripting)",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Accenture",
      pyqFrequency: "Asked in 95% Python Interviews",
      expectedKeyPoints: [
        "List is mutable `[]`; Tuple is immutable `()`",
        "Tuples use less memory, are faster, and can be used as dictionary keys",
        "Lists are used for dynamic collections requiring modifications"
      ]
    },
    {
      question: "Explain the difference between `is` and `==` in Python, and how shallow copy differs from deep copy.",
      topic: "Python (Core & Scripting)",
      difficulty: "Easy",
      companyTag: "Wipro / Cognizant / Amazon",
      pyqFrequency: "Top Python PYQ",
      expectedKeyPoints: [
        "== checks value equality; is checks memory identity/reference (`id()`)",
        "Shallow copy duplicates container only; deep copy duplicates all nested objects recursively"
      ]
    },
    {
      question: "What are Python Decorators and Generators (with `yield` keyword) explained simply?",
      topic: "Python (Core & Scripting)",
      difficulty: "Easy",
      companyTag: "Capgemini / Microsoft",
      pyqFrequency: "Frequent Python Viva PYQ",
      expectedKeyPoints: [
        "Decorator: Function modifying/extending behavior of another function without altering code (`@decorator`)",
        "Generator: Function producing stream of values lazily with `yield`, saving RAM"
      ]
    }
  ],
  "DBMS & SQL": [
    {
      question: "What are ACID properties in DBMS explained with a simple bank fund transfer example?",
      topic: "DBMS & SQL",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Wipro",
      pyqFrequency: "Universal Placement PYQ",
      expectedKeyPoints: [
        "Atomicity: All-or-nothing transfer",
        "Consistency: Total balance invariant maintained",
        "Isolation: Concurrent transactions execute without dirty reads",
        "Durability: Committed records persist"
      ]
    },
    {
      question: "What is the difference between Primary Key, Unique Key, and Foreign Key in SQL?",
      topic: "DBMS & SQL",
      difficulty: "Easy",
      companyTag: "Accenture / Cognizant",
      pyqFrequency: "Top SQL Viva PYQ",
      expectedKeyPoints: [
        "Primary Key: Uniquely identifies row, no NULL (1 per table)",
        "Unique Key: Unique values, accepts 1 NULL (multiple per table)",
        "Foreign Key: Refers to Primary Key in another table, enforces referential integrity"
      ]
    }
  ],
  "Operating Systems": [
    {
      question: "What is the difference between Process and Thread, and what is Context Switching overhead?",
      topic: "Operating Systems",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Amazon",
      pyqFrequency: "Fundamental OS Viva Question",
      expectedKeyPoints: [
        "Process: Program in execution with isolated memory space",
        "Thread: Lightweight unit sharing process memory",
        "Context Switching saves and restores CPU state (registers/PC)"
      ]
    },
    {
      question: "What is a Deadlock and what are the 4 essential Coffman conditions?",
      topic: "Operating Systems",
      difficulty: "Easy",
      companyTag: "Wipro / Cognizant / Microsoft",
      pyqFrequency: "Top OS Placement PYQ",
      expectedKeyPoints: [
        "Deadlock is permanent blocking of processes waiting for mutual resources",
        "4 Conditions: Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait"
      ]
    }
  ],
  "Computer Networks": [
    {
      question: "Explain the TCP 3-Way Handshake connection establishment and difference between TCP and UDP.",
      topic: "Computer Networks",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Cisco",
      pyqFrequency: "Universal Network Viva PYQ",
      expectedKeyPoints: [
        "SYN -> SYN-ACK -> ACK sequence",
        "TCP: Reliable, connection-oriented, ordered; UDP: Unreliable, connectionless, high speed"
      ]
    }
  ],
  "Data Structures & Algorithms": [
    {
      question: "What is the difference between Array and Linked List in terms of memory, insertion, and access time?",
      topic: "Data Structures & Algorithms",
      difficulty: "Easy",
      companyTag: "TCS / Infosys / Cognizant",
      pyqFrequency: "Core DSA Viva PYQ",
      expectedKeyPoints: [
        "Array: Contiguous memory, O(1) random access, fixed size, O(n) middle insertion",
        "Linked List: Non-contiguous, O(n) sequential access, dynamic size, O(1) head insertion"
      ]
    }
  ],
  "React & Full Stack (MERN)": [
    {
      question: "What is the Virtual DOM in React and how does reconciliation work?",
      topic: "React & Full Stack (MERN)",
      difficulty: "Easy",
      companyTag: "TCS Digital / Infosys / Startups",
      pyqFrequency: "Top React Placement PYQ",
      expectedKeyPoints: [
        "Virtual DOM is lightweight in-memory representation of real DOM",
        "Diffing algorithm calculates minimal batch updates to real DOM"
      ]
    }
  ]
};

// Fallback evaluator when quota or connection is unavailable
function fallbackEvaluation(question, userAnswer, topic, difficulty) {
  const ans = (userAnswer || "").trim();
  const wordCount = ans.split(/\s+/).filter(Boolean).length;
  
  if (wordCount < 5) {
    return {
      score: 4,
      verdict: "Needs Improvement",
      feedback: "Your answer is too brief for a campus recruitment interview. State the core definition, provide syntax or example, and discuss advantages.",
      missedPoints: [
        "State formal definition and primary purpose",
        "Explain internal mechanism or real-world example",
        "Mention advantages and performance characteristics"
      ],
      idealAnswer: `For placement viva in **${topic}**: Structure your response as: (1) Core definition, (2) Syntax / working steps, (3) Practical use case or trade-offs.`
    };
  }

  const score = Math.min(10, Math.max(6, Math.round(6 + Math.min(4, wordCount / 15))));
  const verdict = score >= 8 ? "Strong Answer" : "Good Attempt";

  return {
    score: score,
    verdict: verdict,
    feedback: `Good technical explanation for this **${topic}** question! You demonstrated sound conceptual understanding. To score 10/10 in technical rounds, state formal keywords and code syntax nuances.`,
    missedPoints: [
      "Include specific language syntax or execution steps",
      "Mention memory management or complexity if applicable"
    ],
    idealAnswer: `For **${topic}** placement PYQs: Begin with a direct definition, follow with the internal memory/runtime behavior, contrast with common alternatives, and conclude with best practices.`
  };
}

// Universal Router (Mounted on both /api and / so it works seamlessly in all environments)
const router = express.Router();

// 1. Health Check
router.get("/health", (req, res) => {
  const customHeaderKey = req.headers["x-gemini-api-key"] || "";
  const keys = getAvailableApiKeys(customHeaderKey);
  res.json({
    status: "ok",
    server: "Aiva High-Speed PYQ Placement Engine",
    activeKeysCount: keys.length,
    models: CANDIDATE_MODELS,
    hasApiKey: keys.length > 0,
    time: new Date().toISOString(),
  });
});

// 2. Chat Route (Streaming with automatic key rotation and offline smart response engine)
router.post("/chat", async (req, res) => {
  const { prompt, history } = req.body || {};
  const customHeaderKey = req.headers["x-gemini-api-key"] || "";

  if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
    return res.status(400).json({ error: "Valid text prompt is required" });
  }

  res.setHeader("Content-Type", "text/plain; charset=utf-8");

  let contents = [];
  if (Array.isArray(history) && history.length > 0) {
    const recentHistory = history.slice(-8);
    contents = recentHistory
      .filter((msg) => msg && msg.text && msg.sender)
      .map((msg) => ({
        role: msg.sender === "user" ? "user" : "model",
        parts: [{ text: msg.text }],
      }));
  }

  // Ensure first message starts with role user if history exists
  if (contents.length > 0 && contents[0].role === "model") {
    contents.shift();
  }

  contents.push({
    role: "user",
    parts: [{ text: prompt.trim() }],
  });

  let streamSuccess = false;
  let streamOpen = true;
  let sentText = false;

  try {
    await Promise.race([callGeminiWithKeyAndModelRotation(customHeaderKey, async (aiInstance, modelName) => {
      const stream = await aiInstance.models.generateContentStream({
        model: modelName,
        contents: contents,
        config: {
          maxOutputTokens: 1024,
          systemInstruction:
            "You are Aiva, an intelligent, helpful, and ultra-fast AI assistant & placement mentor. Provide concise, clear, and visually well-formatted responses using Markdown, code snippets, and structured bullet points when helpful.",
        },
      });

      try {
        for await (const chunk of stream) {
          if (!streamOpen) break;
          if (chunk.text) { res.write(chunk.text); sentText = true; }
        }
      } catch (error) {
        if (sentText) error.partialResponse = true;
        throw error;
      }
      streamSuccess = true;
    }), new Promise((_, reject) => setTimeout(() => reject(new Error("Chat generation timed out")), 10000))]);
  } catch (error) {
    console.warn("Live chat stream fallback triggered:", error.message);
  }

  streamOpen = false;
  if (!streamSuccess && !sentText) {
    res.write("[Offline reference response — the live mentor is temporarily unavailable.]\n\n" + getLocalSmartResponse(prompt));
  } else if (!streamSuccess) {
    res.write("\n\n[The response was interrupted. Please try again.]");
  }

  res.end();
});

// 3. Viva: Generate Placement PYQ Question (MCQ & Theoretical Support)
router.post("/viva/question", async (req, res) => {
  const {
    topic = "C Programming",
    difficulty = "Easy",
    company = "All Top Companies",
    recentQuestions = []
  } = req.body || {};

  const customHeaderKey = req.headers["x-gemini-api-key"] || "";
  const isMcq = topic.includes("MCQ") || (req.body.subTopic && req.body.subTopic.includes("MCQ"));

  try {
    const recentListStr = Array.isArray(recentQuestions) && recentQuestions.length > 0
      ? recentQuestions.slice(-10).map((q, i) => `${i + 1}. "${q}"`).join("\n")
      : "None";

    let prompt = "";

    if (isMcq) {
      prompt = `You are an expert technical assessment creator for campus placement tests at companies like TCS NQT, Infosys, Accenture, Cognizant, Wipro, Amazon.
Generate 1 high-yield, realistic technical MCQ / output-finding / pseudo-code question at ${difficulty} level for: ${req.body.subTopic || topic}.
Company Focus: ${company}

CRITICAL CODE FORMATTING RULE:
Whenever the question includes a code snippet, function, or pseudo-code, YOU MUST FORMAT IT AS A PROPER MULTI-LINE MARKDOWN CODE BLOCK (\`\`\`c, \`\`\`java, \`\`\`python, or \`\`\`cpp).
- EACH statement MUST be on its own separate line (\\n).
- Format braces '{' and '}' on new lines with 4-space indentation.
- NEVER write multiple semicolons or code statements on a single line.

Example format:
"What will be the output of the following C code snippet?\\n\`\`\`c\\n#include <stdio.h>\\n\\nint main() {\\n    int a = 10, b = 20;\\n    if (a = 5) {\\n        b = 30;\\n    }\\n    printf(\\"%d %d\\", a, b);\\n    return 0;\\n}\\n\`\`\`"

CRITICAL ANTI-REPEAT INSTRUCTION:
DO NOT generate any of the following recently asked questions:
${recentListStr}

Return ONLY valid JSON matching this schema:
{
  "type": "mcq",
  "question": "Question explanation text followed by \\n\\n\`\`\`language\\n// properly indented code here\\n\`\`\`",
  "options": [
    "A) Option A text",
    "B) Option B text",
    "C) Option C text",
    "D) Option D text"
  ],
  "correctOption": "A" | "B" | "C" | "D",
  "explanation": "2-3 sentences explaining why the correct option is right and the step-by-step code execution",
  "topic": "${topic}",
  "difficulty": "${difficulty}",
  "companyTag": "${company === "All Top Companies" ? "TCS NQT / Infosys / Accenture" : company}",
  "pyqFrequency": "Asked in 85%+ Online Assessments",
  "expectedKeyPoints": ["Core concept tested", "Execution logic"]
}`;
    } else {
      prompt = `You are a campus placement technical interviewer for companies like TCS, Infosys, Wipro, Accenture, Cognizant, Amazon, Microsoft.
Generate 1 frequent, high-yield placement viva question at ${difficulty} level for topic: ${topic}.
Company Focus: ${company}

CRITICAL ANTI-REPEAT INSTRUCTION:
DO NOT generate any of the following recently asked questions:
${recentListStr}

Pick a completely fresh, distinct sub-concept in ${topic}.

Return ONLY valid JSON matching this schema:
{
  "type": "viva",
  "question": "Clear, direct viva question frequently asked in placement drives",
  "topic": "${topic}",
  "difficulty": "${difficulty}",
  "companyTag": "${company === "All Top Companies" ? "TCS / Infosys / Wipro / Accenture" : company}",
  "pyqFrequency": "Frequently asked in 80%+ Technical Rounds",
  "expectedKeyPoints": ["Core Definition/Concept", "Internal Working / Mechanism", "Real-world example or trade-off"]
}`;
    }

    const signal = AbortSignal.timeout(5000);
    const data = await callGeminiWithKeyAndModelRotation(customHeaderKey, async (aiInstance, modelName) => {
      if (signal.aborted) throw new Error("Question generation timed out");
      const response = await aiInstance.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          maxOutputTokens: 550,
          abortSignal: signal,
        },
      });
      const parsed = cleanJson(response.text);
      if (!parsed || typeof parsed.question !== "string" || (isMcq && (!Array.isArray(parsed.options) || parsed.options.length !== 4 || parsed.options.some(option => typeof option !== "string" || !option.trim()) || !/^[A-D]$/.test(parsed.correctOption || "") || typeof parsed.explanation !== "string" || !parsed.explanation.trim()))) {
        throw new Error("Invalid JSON structure from Gemini");
      }
      return parsed;
    });

    res.json(data);
  } catch (error) {
    console.warn("Viva Question AI generation fallback:", error.message);
    
    if (isMcq) {
      return res.json({...selectPracticeQuestion(req.body.subTopic, recentQuestions), type: "mcq", topic: req.body.subTopic || topic, difficulty: "Practice", companyTag: "Curated practice", isCurated: true});
    }
    const poolKey = FALLBACK_QUESTIONS[topic] ? topic : "C Programming";
    const topicQuestions = FALLBACK_QUESTIONS[poolKey] || FALLBACK_QUESTIONS["Placement Technical MCQ & Pseudo-Code"];
    
    const askedSet = new Set((recentQuestions || []).map(q => (q || "").toLowerCase().trim()));
    const unaskedQuestions = topicQuestions.filter(q => !askedSet.has(q.question.toLowerCase().trim()));
    
    const candidatePool = unaskedQuestions.length > 0 ? unaskedQuestions : topicQuestions;
    const randomQuestion = candidatePool[Math.floor(Math.random() * candidatePool.length)];
    
    res.json({
      type: isMcq ? "mcq" : "viva",
      question: randomQuestion.question,
      options: randomQuestion.options || null,
      correctOption: randomQuestion.correctOption || null,
      explanation: randomQuestion.explanation || null,
      topic: topic,
      difficulty: difficulty,
      companyTag: randomQuestion.companyTag || (company !== "All Top Companies" ? company : "TCS / Infosys / Accenture"),
      pyqFrequency: randomQuestion.pyqFrequency || "Top Placement PYQ",
      expectedKeyPoints: randomQuestion.expectedKeyPoints,
      isCurated: true
    });
  }
});

// 4. Viva: Evaluate Candidate Answer (Handles both MCQ & Theoretical Viva)
router.post("/viva/evaluate", async (req, res) => {
  const {
    question,
    userAnswer,
    topic = "Computer Science",
    difficulty = "Easy",
    isMcq = false,
    correctOption = null,
    explanation = null,
    selectedOption = null
  } = req.body || {};

  const customHeaderKey = req.headers["x-gemini-api-key"] || "";

  if (!userAnswer || !userAnswer.trim()) {
    return res.status(400).json({ error: "User answer is required" });
  }

  // Instant precise evaluation for MCQs
  if (isMcq && correctOption) {
    const userClean = userAnswer.trim().toUpperCase();
    const correctClean = correctOption.trim().toUpperCase();
    
    const selectedClean = typeof selectedOption === "string" ? selectedOption.trim().toUpperCase() : "";
    const isCorrect = selectedClean ? selectedClean === correctClean : userClean === correctClean || userClean.startsWith(`${correctClean})`) || userClean.startsWith(`${correctClean}.`);

    return res.json({
      score: isCorrect ? 10 : 0,
      correctOption: correctClean,
      verdict: isCorrect ? "Correct Option! 🎉" : "Incorrect Option ❌",
      feedback: isCorrect
        ? `Spot on! Option ${correctClean} is the correct answer.`
        : `Option ${correctClean} is the correct answer. You selected: ${userAnswer}.`,
      missedPoints: isCorrect ? [] : ["Review the concept and execution mechanism below."],
      idealAnswer: explanation || `The correct option is **${correctClean}**.`
    });
  }

  try {
    const prompt = `Evaluate this placement interview answer for technical accuracy and clarity. Topic: ${topic} (${difficulty}).
Question: ${question}
Answer: ${userAnswer}
Return JSON only: {"score": number from 0 to 10, "verdict": "short verdict", "feedback": "1-2 constructive sentences", "missedPoints": ["up to 3 missing points"], "idealAnswer": "brief accurate model answer"}.`;
    const signal = AbortSignal.timeout(10000);
    const data = await callGeminiWithKeyAndModelRotation(customHeaderKey, async (aiInstance, modelName) => {
      const response = await aiInstance.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          maxOutputTokens: 600,
          thinkingConfig: { thinkingLevel: "MINIMAL" },
          abortSignal: signal,
        },
      });
      const parsed = cleanJson(response.text);
      if (!parsed || typeof parsed.score !== "number" || !Number.isFinite(parsed.score) || parsed.score < 0 || parsed.score > 10 || typeof parsed.feedback !== "string" || !parsed.feedback.trim()) {
        throw new Error("Invalid evaluation JSON from Gemini");
      }
      return parsed;
    }, {models: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"], signal});

    res.json(data);
  } catch (error) {
    console.warn("Viva Evaluation fallback:", error.message);
    res.status(503).json({ error: "Evaluation is temporarily unavailable. Please try again." });
  }
});

// Mount router on both /api and / for absolute reliability
app.use("/api", router);
app.use("/", router);

const PORT = process.env.PORT || 5000;
if (!process.env.VERCEL) {
  app.listen(PORT, () =>
    console.log(`Aiva high-availability PYQ backend running on http://localhost:${PORT}`)
  );
}

export default app;
