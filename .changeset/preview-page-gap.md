---
'@paprize/core': patch
---

Restore the gap between pages in the screen preview. `--paprize-page-margin-bottom` is documented but no rule applied it, so pages inside a section sat flush. The rule is scoped to the preview so it cannot affect the pages the paginator measures.
