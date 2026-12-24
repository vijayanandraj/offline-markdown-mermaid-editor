/* The document a new user sees first, and what new documents and diagrams start from. */
(function (root) {
  'use strict';
    const DEFAULT_MARKDOWN = String.raw`# Welcome to SciePad

An editor for scientific and technical writing. This is the finished page, and you write straight onto it. Everything stays on your device unless you choose to share it.

> **Try it:** click this text, or any formula, structure, table, or diagram below, and change it. The tools you need appear beside the page.

## Formulas

The solutions of $ax^2 + bx + c = 0$ are

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

## Chemistry

Methane burns in oxygen: $\ce{CH4 + 2O2 -> CO2 + 2H2O}$. This is aspirin:

$$
\chemfig{*6(-=-(-O-[::-60](=[::-60]O)-[::60])=(-(=[::60]O)-[::-60]OH)-=)}
$$

## Tables

| Trial | Volume / $\pu{cm3}$ | Time / $\pu{s}$ |
| :---: | ------------------: | --------------: |
|   1   |                24.8 |            62.1 |
|   2   |                25.1 |            61.7 |

## Diagrams

~~~mermaid
flowchart LR
  A[Question] --> B[Experiment]
  B --> C{Supported?}
  C -->|Yes| D[Write up]
  C -->|No| A
~~~

## Start your own

- **Documents** has templates for papers, lab reports, exams, and design documents.
- **Insert**, beside the page, adds formulas, molecules, tables, diagrams, and exam questions. Typing / on an empty line does the same.
- **Export** makes a PDF or Word file. Equations stay editable in Word.

Replace this page with your own work. It is saved as you type.`;
    const DOCUMENT_TEMPLATES = Object.freeze({
      paper: { name:'Research paper', markdown:String.raw`# [Title of the paper]

**[Author one]**, **[Author two]** · [Department, institution] · [Date]

## Abstract

[In 150 to 250 words: the question, what you did, what you found, and why it matters.]

**Keywords:** [three to six terms]

## 1. Introduction

[What is known, what is missing, and the question this paper answers.]

## 2. Methods

[Enough detail for someone else to repeat the work.]

The model used is

$$
y = \beta_0 + \beta_1 x + \varepsilon, \qquad \varepsilon \sim N(0, \sigma^2)
$$

where $y$ is [the response] and $x$ is [the predictor].

## 3. Results

**Table 1.** [What the table shows.]

| Group | $n$ | Mean | Standard deviation |
| ----- | --: | ---: | -----------------: |
| [A]   |  [ ] |  [ ] |                [ ] |
| [B]   |  [ ] |  [ ] |                [ ] |

[State the findings. Leave interpretation for the discussion.]

## 4. Discussion

[What the results mean, how they compare with earlier work, and their limits.]

## 5. Conclusion

[The answer to the question, in two or three sentences.]

## References

1. [Author, A. (Year). *Title*. Journal, volume(issue), pages. DOI]` },
      lab: { name:'Lab report', markdown:String.raw`# [Title of the experiment]

| | |
| --- | --- |
| **Name:** | **Class:** |
| **Date:** | **Partner:** |

## Aim

[What you set out to find or measure.]

## Hypothesis

[What you expect, and the scientific reason.]

## Theory

$$
[\text{the equation you will use}]
$$

## Apparatus

- [Item and size]
- [Item and size]

## Safety

| Hazard | Risk | Precaution |
| ------ | ---- | ---------- |
| [ ]    | [ ]  | [ ]        |

## Method

1. [First step]
2. [Second step]

~~~mermaid
flowchart LR
  A[Set up] --> B[Measure]
  B --> C{Three trials?}
  C -->|No| B
  C -->|Yes| D[Find the mean]
~~~

## Results

| Trial | [Quantity / unit] | [Quantity / unit] |
| :---: | ----------------: | ----------------: |
|   1   |                   |                   |
|   2   |                   |                   |
|   3   |                   |                   |

## Calculations

[One worked example, with units.]

## Conclusion

[Answer the aim, using your results.]

## Evaluation

- **Main source of error:** [ ]
- **How to improve it:** [ ]` },
      skill: { name:'Agent skill (SKILL.md)', markdown:[
        '# [Skill name]', '',
        '> A short description of the capability this skill adds.', '',
        '## Use this skill when', '',
        '- [Describe the user goal or situation.]',
        '- [List an important trigger or constraint.]', '',
        '## Inputs', '',
        '- **Required:** [What the skill needs to begin.]',
        '- **Optional:** [Useful context, files, or preferences.]', '',
        '## Workflow', '',
        '1. [Understand the request and inspect the relevant inputs.]',
        '2. [Perform the core work.]',
        '3. [Verify the result before delivering it.]', '',
        '## Output', '',
        '- [State the artifact or outcome the user receives.]', '',
        '## Guardrails', '',
        '- [Record a safety, privacy, or quality requirement.]'
      ].join('\n') },
      copilot: { name:'GitHub Copilot instructions', markdown:[
        '# Copilot instructions', '',
        '## Project overview', '',
        '[Explain what this project does, its main users, and its architecture.]', '',
        '## Working conventions', '',
        '- Keep changes focused and preserve existing behavior unless the task asks otherwise.',
        '- Prefer the project\'s existing patterns, names, and dependencies.',
        '- Explain user-visible changes clearly.', '',
        '## Code style', '',
        '- [Language-specific formatting and naming conventions.]',
        '- [Error-handling, accessibility, security, or performance expectations.]', '',
        '## Validation', '',
        'Run the relevant checks before finishing:', '',
        '```sh',
        '# Add the project\'s lint, test, and build commands here.',
        '```', '',
        '## Files to know', '',
        '- `[path]` — [why it matters.]'
      ].join('\n') },
      claude: { name:'Claude project instructions', markdown:[
        '# CLAUDE.md', '',
        '## Project', '',
        '[Briefly describe the product, architecture, and the important directories.]', '',
        '## Everyday commands', '',
        '```sh',
        '# Install dependencies',
        '# Run the app',
        '# Test and build',
        '```', '',
        '## How to work here', '',
        '- Make small, reviewable changes.',
        '- Read nearby code before introducing a new pattern.',
        '- Keep user data and credentials out of logs and commits.', '',
        '## Quality checks', '',
        '- [Add lint, type-check, test, and build requirements.]', '',
        '## Avoid', '',
        '- [Document project-specific unsafe or unwanted changes.]'
      ].join('\n') },
      exam: { name:'Maths exam paper', markdown:String.raw`# [School name]

## [Subject] — [Paper title]

| | |
| --- | --- |
| **Name:** | **Class:** |
| **Date:** | **Time allowed:** 1 hour |

**Total: 21 marks**

- Answer **all** questions and show your working.
- Calculators are not allowed in Section A.

---

## Section A

1. Simplify $\dfrac{3x^2 + 6x}{3x}$. [2 marks]

   \vspace{2cm}

2. Solve the simultaneous equations [4 marks]

   $$
   \begin{cases} 2x + y = 7 \\ x - y = 2 \end{cases}
   $$

   \vspace{3cm}

3. The function $f$ is given by $f(x) = x^2 - 4x + 3$.

   1. Factorise $f(x)$. [2 marks]
   2. Write down the roots of $f(x) = 0$. [1 mark]
   3. Find the coordinates of the turning point. [3 marks]

   \vspace{4cm}

\newpage

## Section B

4. Evaluate $\displaystyle\int_0^2 (3x^2 + 1)\,dx$. [4 marks]

   \vspace{4cm}

5. In triangle $ABC$, $AB = 7\text{ cm}$, $AC = 9\text{ cm}$ and $\angle BAC = 60^\circ$. Find the exact length of $BC$. [5 marks]

   \vspace{5cm}

\newpage

## Answers

1. $x + 2$
2. $x = 3,\ y = 1$
3. Turning point and roots
   1. $(x - 1)(x - 3)$
   2. $x = 1$ and $x = 3$
   3. $(2, -1)$
4. $\left[x^3 + x\right]_0^2 = 10$
5. $BC^2 = 7^2 + 9^2 - 2(7)(9)\cos 60^\circ = 67$, so $BC = \sqrt{67}\text{ cm}$` },
      chemistry: { name:'Chemistry exam paper', markdown:String.raw`# [School name]

## Chemistry — [Paper title]

| | |
| --- | --- |
| **Name:** | **Class:** |
| **Date:** | **Time allowed:** 45 minutes |

**Total: 15 marks**

- Answer **all** questions and show your working.
- Relative atomic masses: H = 1, C = 12, O = 16

---

## Section A

1. Balance this equation: $\ce{Fe2O3 + CO -> Fe + CO2}$ [2 marks]

   \vspace{1.5cm}

2. Silver nitrate solution is added to sodium chloride solution. Write an ionic equation, with state symbols, for the reaction. [2 marks]

   \vspace{2cm}

3. This is the structure of ethanoic acid.

   $$
   \chemfig{H-C(-[2]H)(-[6]H)-C(=[1]O)-[7]O-H}
   $$

   1. Name its functional group. [1 mark]
   2. Write its molecular formula. [1 mark]
   3. Calculate its relative molecular mass. [1 mark]

   \vspace{3cm}

\newpage

## Section B

4. Ammonia is made in this reversible reaction.

   $$
   \ce{N2(g) + 3H2(g) <=>[Fe][450 ^\circ C] 2NH3(g)} \qquad \Delta H = \pu{-92 kJ mol-1}
   $$

   Explain what happens to the yield of ammonia when the temperature is raised. [3 marks]

   \vspace{4cm}

5. $\pu{25.0 cm3}$ of sodium hydroxide solution is neutralised by $\pu{20.0 cm3}$ of $\pu{0.100 mol dm-3}$ hydrochloric acid. Calculate the concentration of the sodium hydroxide. [3 marks]

   \vspace{4cm}

6. Ethene reacts with hydrogen. Name the product and the type of reaction. [2 marks]

   $$
   \schemestart \chemfig{C(-[3]H)(-[5]H)=C(-[1]H)-[7]H} \+ \chemfig{H-H} \arrow{->[Ni]} \schemestop
   $$

   \vspace{2cm}

\newpage

## Answers

1. $\ce{Fe2O3 + 3CO -> 2Fe + 3CO2}$
2. $\ce{Ag+(aq) + Cl-(aq) -> AgCl(s)}$
3. Ethanoic acid
   1. Carboxyl group (it is a carboxylic acid)
   2. $\ce{C2H4O2}$
   3. $(2 \times 12) + (4 \times 1) + (2 \times 16) = 60$
4. The forward reaction is exothermic, so the equilibrium shifts to the left, in the endothermic direction. The yield falls.
5. $n(\ce{HCl}) = 0.0200 \times 0.100 = \pu{2.00E-3 mol}$, so $c(\ce{NaOH}) = \dfrac{2.00 \times 10^{-3}}{0.0250} = \pu{0.0800 mol dm-3}$
6. Ethane, by an addition reaction (hydrogenation)` },
      lld: { name:'Low-level design document', markdown:[
        '# [Feature name] — Low-level design', '',
        '## Goal', '',
        '[State the problem, success criteria, and non-goals.]', '',
        '## Context and constraints', '',
        '- **Users:** [Who this serves.]',
        '- **Dependencies:** [Services, libraries, or systems involved.]',
        '- **Constraints:** [Latency, privacy, compatibility, or rollout requirements.]', '',
        '## Component design', '',
        '```mermaid',
        'flowchart LR',
        '  Client[Client] --> API[Feature API]',
        '  API --> Service[Domain service]',
        '  Service --> Store[(Data store)]',
        '  Service --> Events[Event stream]',
        '```', '',
        '## Data model', '',
        '| Entity | Key fields | Notes |',
        '| --- | --- | --- |',
        '| [Entity] | `id`, `status` | [Purpose] |', '',
        '## Request flow', '',
        '1. [Describe the client request.]',
        '2. [Describe validation and core business logic.]',
        '3. [Describe persistence, side effects, and the response.]', '',
        '## Error handling and observability', '',
        '- **Failures:** [Expected errors and user-facing behavior.]',
        '- **Metrics:** [Important counters, timings, or events.]',
        '- **Logs:** [Safe diagnostic context to record.]', '',
        '## Test plan', '',
        '- [Unit tests]',
        '- [Integration tests]',
        '- [Edge cases and rollback plan]'
      ].join('\n') }
    });
    const MERMAID_TEMPLATES = Object.freeze({
      flowchart:['flowchart LR', '  A[Start] --> B{Decision}', '  B -->|Yes| C[Continue]', '  B -->|No| D[Stop]'].join('\n'),
      sequence:['sequenceDiagram', '  participant User', '  participant App', '  participant Service', '  User->>App: Submit request', '  App->>Service: Validate and process', '  Service-->>App: Return result', '  App-->>User: Show result'].join('\n'),
      class:['classDiagram', '  class Document {', '    +String content', '    +render()', '  }', '  class Preview {', '    +update(html)', '  }', '  Document --> Preview : renders into'].join('\n'),
      state:['stateDiagram-v2', '  [*] --> Draft', '  Draft --> Review: Submit', '  Review --> Draft: Request changes', '  Review --> Published: Approve', '  Published --> [*]'].join('\n'),
      er:['erDiagram', '  USER ||--o{ DOCUMENT : owns', '  USER {', '    string id', '    string name', '  }', '  DOCUMENT {', '    string id', '    string title', '    string owner_id', '  }'].join('\n'),
      gantt:['gantt', '  title Documentation plan', '  dateFormat  YYYY-MM-DD', '  section Draft', '  Outline     :done, 2026-01-01, 2d', '  Write       :active, 2026-01-03, 3d', '  section Review', '  Review      :2026-01-06, 2d'].join('\n')
    });
    root.Templates = Object.freeze({ WELCOME:DEFAULT_MARKDOWN, DOCUMENTS:DOCUMENT_TEMPLATES, DIAGRAMS:MERMAID_TEMPLATES });
})(globalThis);
