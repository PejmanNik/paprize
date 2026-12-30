---
'@paprize/core': patch
---

Use the swapped page size when printing `landscape` sections. The `@page` rule kept the portrait size, so landscape pages came out portrait in the PDF and could shrink the other pages.
