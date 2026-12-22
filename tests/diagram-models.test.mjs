import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../assets/diagram-models.js';

const { parse, findBlocks } = globalThis.DiagramModels;
const flow = body => parse(`flowchart LR\n${body}`);
const same = (text, expected = text) => { const model = parse(text); assert.ok(!model.unsupported, model.unsupported); assert.equal(model.serialize(), expected); return model; };

test('flowchart: every shape survives a round trip', () => {
  same(['flowchart LR', '  A[One]', '  B(One)', '  C([One])', '  D[[One]]', '  E[(One)]', '  F((One))', '  G(((One)))', '  H{One}', '  I{{One}}', '  J[/One/]', '  K[\\One\\]', '  L[/One\\]', '  M[\\One/]', '  N>One]'].join('\n'));
});

test('flowchart: every link style survives a round trip', () => {
  same(['flowchart TB', ...['-->', '---', '-.->', '-.-', '==>', '===', '--o', '--x', '<-->', 'o--o', 'x--x', '---->', '~~~'].map((arrow, i) => `  A ${arrow} N${i}`)].join('\n'));
});

test('flowchart: chains, fans and inline labels expand to single edges', () => {
  const model = flow('  A[Start] --> B{Ok?} -- yes --> C & D\n  B -. no .-> E; E == go ==> A');
  assert.deepEqual(model.edges().map(e => [e.from, e.arrow, e.to, e.label]), [['A', '-->', 'B', ''], ['B', '-->', 'C', 'yes'], ['B', '-->', 'D', 'yes'], ['B', '-.->', 'E', 'no'], ['E', '==>', 'A', 'go']]);
  assert.equal(parse(model.serialize()).edges().length, 5);
});

test('flowchart: special characters in labels are quoted and restored', () => {
  const model = flow('  A["Say #quot;hi#quot; (now)<br/>end"]');
  assert.equal(model.nodes.get('A').label, 'Say "hi" (now)\nend');
  assert.equal(parse(model.serialize()).nodes.get('A').label, 'Say "hi" (now)\nend');
});

test('flowchart: front matter, comments, classes and styles are kept', () => {
  same(['---', 'title: Hi', '---', '%%{init: {"theme":"forest"}}%%', 'flowchart LR', '  %% a note', '  A[One]:::hot --> B', '  classDef hot fill:#f00', '  class B hot', '  style A stroke:#333,stroke-width:4px', '  click B "https://example.com"'].join('\n'));
});

test('flowchart: unreadable lines switch to code-only rather than being dropped', () => {
  assert.ok(flow('  A@{ shape: cloud, label: "x" }').unsupported);
  assert.ok(flow('  A e1@--> B').unsupported);
  assert.ok(flow('  subgraph one\n  A --> B').unsupported);
});

test('flowchart: deleting a node keeps its neighbours and their labels', () => {
  const model = flow('  A[Start] --> B[Middle]\n  B --> C[Finish]\n  style B fill:#fff');
  model.removeNode('B');
  assert.equal(model.serialize(), 'flowchart LR\n  A[Start]\n  C[Finish]');
});

test('flowchart: dropping a shape on an edge splits it and keeps the label', () => {
  const model = flow('  A[One] -->|yes| B[Two]');
  const id = model.addNode({ shape:'diamond', label:'Check' }); model.splitEdge(model.edges()[0], id);
  assert.equal(model.serialize(), 'flowchart LR\n  A[One] -->|yes| C{Check}\n  C --> B[Two]');
});

test('flowchart: linkStyle numbers follow their edge', () => {
  const model = flow('  A --> B\n  B --> C\n  C --> D\n  linkStyle 1,2 stroke:red');
  model.removeEdge(model.edges()[0]); assert.match(model.serialize(), /linkStyle 0,1 stroke:red/);
  model.removeEdge(model.edges()[0]); assert.match(model.serialize(), /linkStyle 0 stroke:red/);
  model.removeEdge(model.edges()[0]); assert.doesNotMatch(model.serialize(), /linkStyle/);
});

test('flowchart: lifting a node joins its neighbours', () => {
  const model = flow('  A --> B\n  B --> C\n  C --> D'); model.lift('B');
  assert.deepEqual(model.edges().map(e => e.from + e.to), ['AC', 'CD']); assert.ok(model.serialize().includes('\n  B'));
  assert.equal(flow('  A --> X\n  B --> X\n  X --> C\n  X --> D').canLift('X'), false);
});

test('flowchart: nodes move in and out of groups without dragging neighbours along', () => {
  const model = flow('  subgraph g[Team]\n    A[One] --> B[Two]\n  end\n  B --> C');
  assert.equal(model.membership().get('A'), 'g');
  model.moveToGroup('A', null); let again = parse(model.serialize());
  assert.equal(again.membership().get('A'), undefined); assert.equal(again.membership().get('B'), 'g'); assert.equal(again.nodes.get('A').label, 'One');
  again.moveToGroup('C', 'g'); again = parse(again.serialize());
  assert.equal(again.membership().get('C'), 'g'); assert.equal(again.edges().length, 2);
});

test('flowchart: removing an edge inside a group keeps both nodes in it', () => {
  const model = flow('  subgraph g\n    A --> B\n  end\n  A --> C\n  B --> C'); model.removeEdge(model.edges()[0]);
  const again = parse(model.serialize()); assert.equal(again.membership().get('A'), 'g'); assert.equal(again.membership().get('B'), 'g');
});

test('flowchart: ungrouping keeps the contents', () => {
  const model = flow('  subgraph g[Team]\n    direction TB\n    A --> B\n  end'); model.ungroup('g');
  assert.equal(model.serialize(), 'flowchart LR\n  A --> B');
});

test('flowchart: swapping two nodes exchanges their places', () => {
  const model = flow('  A[One] --> B[Two]\n  B --> C'); model.swapNodes('A', 'B');
  assert.deepEqual(model.edges().map(e => e.from + e.to), ['BA', 'AC']); assert.equal(model.nodes.get('A').label, 'One');
});

test('flowchart: direction is read from and written to the header', () => {
  const model = flow('  A --> B'); model.direction = 'TB'; assert.ok(model.serialize().startsWith('flowchart TB\n'));
  const bare = parse('graph\n  A'); bare.direction = 'RL'; assert.ok(bare.serialize().startsWith('graph RL\n'));
});

test('state: composites, notes, choices and start/end survive', () => {
  const model = same(['stateDiagram-v2', '  direction LR', '  [*] --> Draft', '  state "In review" as Review', '  state check <<choice>>', '  Draft --> Review : Submit', '  Review --> check', '  state Live {', '    [*] --> Warm', '    Warm --> [*]', '  }', '  note right of Draft : Hello', '  check --> [*]'].join('\n'));
  assert.equal(model.nodes.get('Review').label, 'In review'); assert.equal(model.edges().length, 6);
});

test('state: renaming adds a description and deletion clears notes', () => {
  const model = parse('stateDiagram-v2\n  [*] --> A\n  A --> B\n  note right of B : Bye'); model.rename('A', 'First step'); model.removeNode('B');
  assert.equal(model.serialize(), 'stateDiagram-v2\n  state "First step" as A\n  [*] --> A');
});

test('class: members, annotations, generics and relations survive', () => {
  const model = same(['classDiagram', '  class Repo~T~ {', '    <<interface>>', '    +find(id) T', '  }', '  class Sql', '  Repo <|.. Sql', '  Sql "1" *-- "many" Row : holds', '  note for Sql "Fast"'].join('\n'));
  assert.equal(model.edges()[1].toCount, 'many');
  model.rename('Sql', 'Postgres'); const text = model.serialize();
  assert.match(text, /Repo <\|\.\. Postgres/); assert.match(text, /note for Postgres/); assert.match(text, /class Postgres/);
  assert.throws(() => model.rename('Postgres', 'Repo'), /already exists/);
});

test('er: attributes and cardinalities survive, names with spaces are quoted', () => {
  const model = same(['erDiagram', '  USER ||--o{ DOCUMENT : owns', '  USER {', '    string id PK "the key"', '  }', '  DOCUMENT }|..|| "Order Item" : "is part of"'].join('\n'));
  model.rename('USER', 'App user'); assert.match(model.serialize(), /"App user" \|\|--o\{ DOCUMENT/);
});

test('sequence: messages, notes and nested blocks survive', () => {
  const model = same(['sequenceDiagram', '  autonumber', '  participant U as User', '  actor S', '  U->>+S: Ask', '  loop Every minute', '    alt ok', '      S-->>-U: Yes', '    else not ok', '      S--xU: No: sorry', '    end', '  end', '  Note over U,S: Done'].join('\n'));
  assert.deepEqual(model.captions().map(c => c.text), ['ok', 'not ok', 'Every minute']);
});

test('sequence: reordering participants declares them all', () => {
  const model = parse('sequenceDiagram\n  A->>B: Hi\n  B->>C: Yo'); model.moveParticipant('C', 0);
  assert.deepEqual(parse(model.serialize()).participants().map(p => p.id), ['C', 'A', 'B']);
});

test('sequence: wrapping and unwrapping a message is reversible', () => {
  const text = 'sequenceDiagram\n  participant A\n  participant B\n  A->>B: Hi', model = parse(text);
  const block = model.wrap(model.messages()[0], 'alt', 'Ready'); assert.match(model.serialize(), /alt Ready\n {4}A->>B: Hi\n {2}else Otherwise\n {2}end/);
  model.unwrap(block); assert.equal(model.serialize(), text);
});

test('fences: finds mermaid blocks, including indented ones, and skips nested examples', () => {
  const markdown = 'Hi\n```mermaid\nflowchart LR\n  A\n```\n\n````md\n```mermaid\nnope\n```\n````\n- item\n  ```mermaid\n  graph TD\n    B\n  ```\n';
  const blocks = findBlocks(markdown); assert.deepEqual(blocks.map(b => b.source), ['flowchart LR\n  A', 'graph TD\n  B']);
  assert.equal(markdown.slice(blocks[0].bodyStart, blocks[0].bodyEnd), 'flowchart LR\n  A\n');
});

test('unknown diagram types are reported, not guessed at', () => {
  assert.equal(parse('gantt\n  title X').type, 'gantt'); assert.ok(parse('gantt\n  title X').unsupported); assert.ok(parse('').unsupported);
});

test('text with Mermaid punctuation round-trips in every diagram type', () => {
  const text = 'a; b: c # d #12; "R&D" <x>', plain = text.replace(/"/g, "'");
  const again = model => parse(model.serialize());
  let m = flow('  A[One] --> B'); m.rename('A', text); m.edges()[0].label = text; m = again(m); assert.equal(m.nodes.get('A').label, text); assert.equal(m.edges()[0].label, text);
  m = parse('stateDiagram-v2\n  A --> B'); m.rename('A', text); m.edges()[0].label = text; m = again(m); assert.equal(m.nodes.get('A').label, plain); assert.equal(m.edges()[0].label, text);
  assert.doesNotMatch(m.serialize(), /a;|c;/);
  m = parse('classDiagram\n  class A\n  A --> B'); m.rename('A', text); m.edges()[0].label = text; m = again(m); assert.equal(m.nodes.get('A').label, plain); assert.equal(m.edges()[0].label, text);
  m = parse('sequenceDiagram\n  participant A\n  A->>B: Hi\n  Note over A: Hi'); m.setParticipant('A', { label:text }); for (const item of m.items()) item.text = text; m = again(m);
  assert.equal(m.participants()[0].label, text); assert.deepEqual(m.items().map(i => i.text), [text, text]);
});
