---
name: northwind-pr
description: Write a Northwind Payments pull request description in the team's required format (ticket-ID title, what changed, how it was verified, acceptance criteria, deliberately not done). Use when the user asks to write, draft or update a PR description for the current branch, or invokes /northwind-pr.
---

# /northwind-pr

Write the pull request description for the work on the current branch, in the team's required format.

Every claim in it must come from something you read or ran in this session. A reviewer reads it before the diff and trusts it to match the diff.

## Steps

### 1. Gather the facts before writing anything

Read all of these first, and do not draft a single line until you have:

- **The diff.** `git diff main...HEAD --stat`, then `git diff main...HEAD`. Also look at `git status --short`: uncommitted changes are not part of the PR, so say so if any exist rather than describing them as shipped.
- **The log.** `git log main..HEAD --oneline`, to see how the work was sequenced and to find the ticket ID.
- **The ticket.** `docs/tickets/<TICKET-ID>.md`. Take the ticket ID from the branch name or the commit subjects (for example `NWP-101-export-options` → `NWP-101`). Copy its acceptance criteria verbatim.

If the ticket ID cannot be found, or no matching file exists in `docs/tickets/`, stop and ask the user for it. Do not invent one and do not write criteria from memory.

### 2. Check each acceptance criterion against the diff

Go one criterion at a time. For each, find the code (and test, if any) that satisfies it, or establish that nothing does. Classify it as:

- **Met**: point at where.
- **Partial**: say which part is done and which is not.
- **Not met**: say so plainly.

Intending to meet a criterion is not meeting it.

### 3. Collect verification evidence

List only what was actually run, in this session or with output the user has shown you:

- Commands with their result, e.g. ``npm test`: 35 passed``, ``npx tsc --noEmit`: no errors``, ``npm run lint`: no warnings or errors``.
- Manual checks with what was clicked and what appeared.

If nothing was run, the section says that. Do not run new commands just to fill the section without telling the user; if you do run something now, report its real output, failures included.

### 4. Write the description

Use exactly this shape:

```markdown
**Title:** <TICKET-ID>: <what it does, in plain words>

## What changed

<One plain-language paragraph. What can someone do now that they could not before, or what was wrong and is now right. Not a file list.>

## How I verified it

- `<command>`: <what it output>
- <manual check: what was clicked, what appeared>

## Acceptance criteria

- [x] <criterion, verbatim from the ticket>
- [ ] <criterion>: partial. <what is done, what is not>
- [ ] <criterion>: not done. <why>

## Deliberately not done

- <out-of-scope item or follow-up, and why it was left>
```

Print it to the user. If they want a file, write it to the scratchpad (not the repo).

### 5. Offer to open the PR, do not open it

Suggest:

```bash
gh pr create --title "<TICKET-ID>: <what it does>" --body-file <file>
```

Opening a pull request is the user's decision. Run it only after they say yes.

## Rules

- **Never claim a verification step that was not run.** No "tests pass" without having seen them pass. No "checked in the browser" without having checked. This rule overrides every other one, including filling the template.
- **No guessed facts.** The ticket ID, the criteria and the changes all come from files and git output you read in step 1.
- **Tick honestly.** A partial or unmet criterion is reported as such, with a note.
- **Name what was left out.** Out-of-scope work, known rough edges and planned follow-ups go in "Deliberately not done". If there is nothing, write "Nothing."
- **Plain language, short paragraphs, real bullets.** No file-by-file changelog in "What changed".
