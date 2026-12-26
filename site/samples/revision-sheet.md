# Constant acceleration

Five quantities: $s$, $u$, $v$, $a$ and $t$. Know any three and you can find the rest.

## Which equation?

| Not in the question | Use |
| --- | --- |
| Distance $s$ | $v = u + at$ |
| Final speed $v$ | $s = ut + \tfrac{1}{2}at^2$ |
| Time $t$ | $v^2 = u^2 + 2as$ |
| Acceleration $a$ | $s = \tfrac{1}{2}(u + v)t$ |

~~~mermaid
flowchart LR
  A[List what you know] --> B{Which one is missing?}
  B --> C[Pick its equation]
  C --> D[Check the units]
~~~

## Example

A ball is dropped from $\pu{20 m}$. How fast does it land? Time is missing, so

$$
v = \sqrt{u^2 + 2as} = \sqrt{0 + 2 \times 9.8 \times 20} = \pu{19.8 m s-1}
$$
