# Examples from the BP board

Tickets that follow the standard. Match their shape and level of detail; the facts in them are from the time they were written, so check the code before reusing any.

## Contents

1. App story: BP-118 "Implement password change"
2. API story: BP-122 "Implement owner place summary endpoint" (lightly edited)
3. Task with endpoints: BP-103 "Integrate place owner endpoints"
4. Small task: BP-108 "Add profile place list empty state"
5. Bug: BP-100 "Fix place offer and location add title"

---

## 1. App story

**Summary:** Implement password change
**Type:** Story · **Epic:** BP-80 App · **Points:** 1

```markdown
**As** a signed-in user  
**I want** to change my password from my profile  
**So that** I can keep my account secure without signing out

## Context

A signed-in user has no way to change their password today. The only option is the forgot password flow (BP-113), which starts signed out. This story adds an "Alterar minha senha" button to the profile view (`profile-view`), between "Minha Conta" and "Sair da conta". It opens a new form screen in the profile stack (e.g. `profile/profile-password`), registered in the profile `_layout.tsx` like `profile-form`.

The form asks for the current password, then the new password and its confirmation. The new password fields reuse the shared `PasswordFields` component (`src/components/form/password-fields.tsx`). The submit button follows the same `getPasswordStrength(password).canSubmit` rule as sign-up and password reset.

The change goes to Cognito through Amplify `updatePassword({ oldPassword, newPassword })`, which calls Cognito `ChangePassword`. It goes in a new `AuthService.changePassword` method, since `auth.service` is the only module that imports `aws-amplify`. Cognito checks the current password itself: the request is signed with the user's access token, and a wrong current password fails with `NotAuthorizedException`. So someone holding an unlocked phone can't change the password without knowing it. After repeated wrong attempts, Cognito answers `LimitExceededException` and blocks further tries for a while. No email or code is involved, and the user stays signed in after the change.

Changing the password doesn't sign out the account's other devices: their sessions last until their refresh tokens expire. Signing out other devices is out of scope.

## Acceptance Criteria

- the profile view shows an "Alterar minha senha" button between "Minha Conta" and "Sair da conta", which opens the change password screen
- the screen asks for the current password, the new password and the password confirmation. The new password fields are the shared `PasswordFields` component, with the same confirmation check, strength bar, criteria list and rule for enabling the submit button
- the current password is required, and the new password must be different from it
- the app changes the password through Amplify `updatePassword`, so Cognito checks the current password before changing it
- the app handles change errors: wrong current password (`NotAuthorizedException`, clears that field), a new password that doesn't meet the pool's policy (`InvalidPasswordException`), too many attempts (`TOO_MANY_ATTEMPTS_ERRORS`), and general errors
- if Amplify no longer has a signed-in user (`UserUnAuthenticatedException`), the app runs the session expired flow (`expireSession`): a toast and the sign-in sheet
- after the change, the app shows a success toast and goes back to the profile view, with the user still signed in
- no password is stored on the device
```

What makes it good: the Context starts from today (no way to change it, only BP-113), names the exact button position, route, layout and component to reuse, states the architecture rule that decides where the code goes, explains the security reasoning, and closes with out of scope. Every criterion can be checked by using the app.

---

## 2. API story

**Summary:** Implement owner place summary endpoint
**Type:** Story · **Epic:** BP-68 API · **Points:** 1

````markdown
**As** a place owner  
**I want** to know right away how many places and offers I have  
**So that** I see the big picture of my business

## Context

Places and offers are already implemented, but an owner can only count them by opening each list. Add a profile summary endpoint that returns the counts of the owner's places and offers. An admin gets the counts of the whole catalog. The app shows them on the profile view's "Meus Locais" card (BP-123).

Out of scope: a locations summary, and counts per place.

## Endpoints

- **Profile summary**  
  `GET /profile/summary`, for the `owner` and `admin` roles (`403` for any other)

  ```json
  {
    "places": { "total": 3, "active": 2, "inactive": 1, "reviewing": 2 },
    "offers": { "total": 100, "active": 10, "inactive": 90 }
  }
  ```

## Notes

- Compute the summary on each request from the existing partition data. Don't keep a counter updated as places and offers change: it would be faster, but keeping it right under concurrent writes needs queues and more machinery than the load justifies. Revisit if the reads get heavy.

## Acceptance Criteria

- active places are the published ones, and inactive places the unpublished ones
- total places is active plus inactive
- reviewing counts the places under review, published or not. They are also counted as active or inactive, so it isn't a third group
- active offers are the ones customers can see: active status, started, not expired and not under a deleted location. Every other offer is inactive
- an offer has started once its start time has passed, and has expired once its end time has passed
- offers are counted across all the owner's places, not grouped by place
- a customer gets `403`
- no counter is stored
````

---

## 3. Task with endpoints

**Summary:** Integrate place owner endpoints
**Type:** Task · **Epic:** BP-80 App · **Points:** 1

```markdown
The place owner screen is a mock. Integrate it with the API's place owner endpoints.

- List place owners  
  `GET /places/:id/owners`  
  200: `{ data: [{ id, name, email }] }`
- Search place owner  
  `PATCH /places/:id/owners/find` with `{ email }`  
  404: no user with the owner role has that email  
  409: that owner is already on the place
- Grant place owner  
  `PATCH /places/:id/grant` with `{ owner: <owner id> }`
- Revoke place owner  
  `PATCH /places/:id/revoke` with `{ owner: <owner id> }`
```

---

## 4. Small task

**Summary:** Add profile place list empty state
**Type:** Task · **Epic:** BP-80 App · **Points:** 1

```markdown
The profile place list has no empty state. Add one inviting the owner to add a place, with a button that opens the new place form.
```

---

## 5. Bug

**Summary:** Fix place offer and location add title
**Type:** Bug · **Epic:** BP-80 App · **Points:** 1

```markdown
When adding a location or an offer, the screen title shows "Editar". It should show "Adicionar".
```
