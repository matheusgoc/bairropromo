---
name: jira-story
description: Write, rewrite and review Bairro Promo tickets on the BP Jira board (stories, tasks and bugs, for bp-app and bp-api) in the team's standard template, then file them with the right epic, story points and sprint. The template is an imperative summary, the As / I want / So that user story, a Context section that names real files, endpoints and related tickets, and checkable Acceptance Criteria. Use this whenever the user asks to create, draft, write, open, file, refine, split, fix or review a Jira ticket, story, task, bug or card, mentions the BP board or a key like BP-121, or wants to turn a feature idea, a conversation, a bug report or a diff into a ticket, even if they never say "template" or "standard".
---

# Jira story

The BP board (project `BP`, "bairropromo", site `matheusgoc.atlassian.net`) holds the work for both bp-app (this repo) and bp-api (`../bp-api`). A ticket on it is a spec. Whoever implements it, often Claude with nothing but the ticket and the code, should be able to build it and tell when it's done without asking anything. The template exists for that: the user story says why, Context says what exists and exactly what to build, and the Acceptance Criteria say how to tell it's finished.

## Workflow

1. **Understand the request.** What should change, for whom, and why. If who benefits or why isn't clear from what the user said, ask. Don't invent a benefit.
2. **Research before writing.** A good ticket names real things. Read the code the work touches (screens in `src/app/`, services, hooks, stores, components) and use their actual names and paths. For API work, read `../bp-api` (its README's `## Endpoints` section documents every endpoint and error). Search the board for related tickets (`searchJiraIssuesUsingJql`, e.g. `project = BP AND text ~ "password"`) so you can cite them by key and don't file a duplicate.
3. **Pick the issue type** (below).
4. **Draft** the summary, description and fields with the templates below.
5. **Check** the draft against the checklist at the end.
6. **Show the draft to the user** and file it only after they confirm. A ticket is visible to everyone on the board, so the user sees it first.
7. **File it** (see "Filing in Jira") and give back the key and link.

When a request spans the app and the API, write two tickets: one under the API epic for the endpoint, one under the App epic for the screen, with the app ticket citing the API one (as BP-123 cites BP-122).

## Issue type

- **Story**: a capability someone uses. A new screen or flow, integrating a mocked screen with the API or Cognito, a new endpoint. Most work is a story.
- **Task**: a technical or small change with no user story worth writing. An SDK upgrade, a refactor, wiring endpoints into an existing screen, a copy change, an empty state.
- **Bug**: something that already exists behaves wrong.

Between Story and Task, ask whether "As a … I want … so that …" would say something real. If it would, it's a Story.

## Summary

One imperative line in English, sentence case, no trailing period, no prefix, under about 70 characters. Start with the verb the board already uses:

| Verb                                                                | For                                                                            |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Implement                                                           | building something new: a screen, a flow, an endpoint                          |
| Integrate                                                           | connecting an existing or mocked screen to the API, Cognito or another service |
| Add                                                                 | a small addition to an existing screen (an empty state, a button)              |
| Fix                                                                 | a bug: it's wrong                                                              |
| Adjust                                                              | it works, but should look or behave differently                                |
| Remove, Change, Upgrade, Restrict, Protect, Enable, Notify, Convert | what they say                                                                  |

Good: `Implement password change`, `Integrate forget password screen`, `Fix place offer and location add title`.
Not: `Password change`, `[App] Password change screen.`, `User should be able to change password`.

## Story description

Use this structure (Markdown; the create tool converts it to Jira's format):

```markdown
**As** <a role>  
**I want** to <what they want to do>  
**So that** <the value they get>

## Context

<What exists today and what's missing. What to build and where. How it works.
Constraints. What testing needs.>

Out of scope: <what this ticket leaves out, with a ticket key if one exists>.

## Acceptance Criteria

- <one observable, checkable behavior>
- <...>
```

The first two lines end with two spaces. Those are line breaks: without them Jira runs the three lines into one.

### User story

- **Role**: `a customer`, `a place owner`, `an admin`, `a signed-in user`, `a user` (anyone), or something more specific when it matters (`a user who forgot my password`). For an API story the role is still the person who benefits, not "the app".
- **I want** is the user's goal in their own terms, not the implementation.
- **So that** is the value to them. It shouldn't repeat `I want` in other words.

Good:

```markdown
**As** a place owner  
**I want** to validate the code a customer shows at the counter  
**So that** I give the offer's discount once, and only to a subscribed customer
```

Weak: `**I want** a PATCH endpoint for codes` / `**So that** codes can be validated`.

### Context

Write it for a developer who knows the codebase but wasn't in this conversation. Prose paragraphs, in this order, skipping what doesn't apply:

1. **Today.** What already exists and what's missing. Cite earlier tickets by key: "the code sheet (BP-82)".
2. **What to build, and where.** Screens by route and file ("a new screen in the profile stack, e.g. `profile/profile-password`, registered in the profile `_layout.tsx`"), what opens them ("an \"Alterar minha senha\" button on `profile-view`, between \"Minha Conta\" and \"Sair da conta\""), and the services, hooks and components to add or reuse.
3. **How it works.** Endpoints with method, path, body and response. Library calls (Amplify `updatePassword`). The architecture rules that apply ("`auth.service` is the only module that imports `aws-amplify`"). When there are several error answers, list them in a table:

   | Answer                        | When                                                  |
   | ----------------------------- | ----------------------------------------------------- |
   | `404`                         | the code is unknown at the place, expired or replaced |
   | `400 CUSTOMER_NOT_SUBSCRIBED` | the customer's subscription isn't active              |

4. **Constraints.** Security, native modules (`bunx expo install`, config plugin in `app.json`, a new development build), anything that would surprise the implementer.
5. **Testing.** Data or state needed to try it ("the test customer's `subscriptionStatus` set to `success` by hand").
6. **Out of scope.** One line. It keeps the work from growing and tells the reviewer what not to look for.

A long topic of its own gets a `### Subheading` inside Context (e.g. `### QR code scanning`).

Optional sections, between Context and Acceptance Criteria, when they help:

- `## Endpoints`: for an API story. Each endpoint's method and path, its request body, and its response as a JSON block.
- `## Changes`: for an app story that touches several layers. One bullet per layer: `**Model**`, `**Service**`, `**Hook**`, `**Screen**`, `**Freshness**` (which queries to invalidate).
- `## Notes`: design decisions, each with its reason ("compute the summary on each request, not with a counter, because ...").

### Acceptance Criteria

Each bullet is one behavior someone can check in the app or with a request, stated as a fact about the finished result:

- Start lowercase, present tense: "the profile view shows …", "a wrong current password clears that field".
- Observable, never vague. Not "handle errors properly": name each error and what the user sees.
- Cover the main path, each error, loading and empty states, permissions (who is refused), and what must not happen ("a customer makes no request to `/profile/summary`").
- Include setup that is part of the work: "`expo-camera` is added with `bunx expo install` and a new development build is made".
- Use sub-bullets for the details of one criterion.

## Task description

No user story. One to three short paragraphs: what is there now, and what to change and where. Add a bullet list for endpoints or requirements, and an `## Acceptance Criteria` section when it's more than a one-line change.

```markdown
<What is there now.> <What to change, and where.>

- <requirement or endpoint>
```

Example: "The profile place list has no empty state. Add one inviting the owner to add a place, with a button that opens the new place form."

## Bug description

Where it happens, what happens now, and what should happen instead. Add steps only when the sentence doesn't make them obvious.

```markdown
<Where>: <what happens now>. It should <what should happen>.

**Steps to reproduce**

1. <...>
```

Example: "When adding a location or an offer, the screen title shows \"Editar\". It should show \"Adicionar\"."

## Language and style

- Summary and description in English. Text the user sees in the app stays in Portuguese, exactly as the app shows it, in quotes: "Validar Código".
- Code, files, routes, endpoints, fields, error codes and package names in backticks.
- Plain, short, declarative sentences. Say what to do: no "should probably", no "we might".
- Other tickets by key (BP-82). No code beyond endpoint shapes and small JSON samples.
- No filler: no "This story aims to …", no restating the summary.

## Fields

| Field                                      | Value                                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project                                    | `BP`                                                                                                                                                     |
| Parent (epic)                              | `BP-80` "App" for bp-app work, `BP-68` "API" for bp-api work. The older epics (Mock …, API Public, API Registration, API Onboard) don't take new tickets |
| Story point estimate (`customfield_10016`) | 1: small, one screen or endpoint. 2: several pieces, or a native module. 3: a large flow across screens, or real unknowns. Above 3, propose splitting it |
| Priority                                   | `Medium` unless the user says otherwise                                                                                                                  |
| Sprint                                     | the active sprint only when the user says it's for this sprint; otherwise the backlog                                                                    |
| Labels, assignee                           | empty unless the user asks                                                                                                                               |

Put the proposed epic, points and sprint in the draft you show, so the user can change them before filing.

## Filing in Jira

Use the Atlassian MCP tools with cloudId `matheusgoc.atlassian.net`.

- **Create**: `createJiraIssue` with `projectKey: "BP"`, `issueType`, `summary`, `description` (the Markdown above) with `contentFormat: "markdown"`, `parent`, `priority`, `additional_fields: { "customfield_10016": <points> }`, and `assignToSprint: "active"` when it goes in the current sprint.
- **Update**: `getJiraIssue` first (`view: "evidence"` returns the description and fields), then `editJiraIssue`. It replaces the description whole, so send the full text.
- Give back the key and `https://matheusgoc.atlassian.net/browse/BP-<n>`.

## Reviewing an existing ticket

When asked to review, fix or standardize a ticket (or several):

1. Read it with `getJiraIssue` (`view: "evidence"`).
2. List what departs from this standard: a missing user story, vague criteria, no file or endpoint names, no out of scope, typos, a wrong epic, no points.
3. Show the rewritten version. Keep the author's intent and every fact in it. Add only facts you checked in the code or on the board, and flag anything you had to assume.
4. Edit the ticket only after the user confirms.

A ticket with only a summary (like a backlog placeholder) is a request to write the description: research it as you would a new one.

## Checklist

Before showing a draft:

- [ ] Summary: imperative verb, sentence case, English, no period
- [ ] Type fits (Story / Task / Bug)
- [ ] Story: the three user story lines, bold keywords, two-space line breaks; `So that` gives real value
- [ ] Context: what exists today, what to build, where (real paths and names, checked in the code), and how
- [ ] Related tickets cited by key; out of scope stated
- [ ] Every acceptance criterion is observable; errors, permissions, loading and empty states covered
- [ ] Portuguese only for in-app text; identifiers in backticks
- [ ] Epic, story points and priority set; sprint only if asked

Full examples from the board, one per kind (app story, API story, task, bug): `references/examples.md`. Read it before writing your first ticket in a session.
