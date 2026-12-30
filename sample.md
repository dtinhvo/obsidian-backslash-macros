# Backslash macros sample

Inline LLM: \LLM[old text]{new text} and \LLM{added text}.

Inline TODO: \TODO{check this number}. Inline WIP: \WIP{an unfinished sentence}. Bare: \TODO / \WIP.
TBD: \TBD. Citation: \TOCITE{2011_Momotenko}.

\TODO[topic]
{
Body of a todo block, in red, indented in the paper.
}

\WIP[idea]
{
Body of a wip block, normal body text.
}

History: \LLM[first][{round 1}]{newest}.

Literal stays: `\TODO{not a macro}` and \\TODO{line break}.
