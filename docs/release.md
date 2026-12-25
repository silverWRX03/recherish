# How a version goes out

For whoever sends it. Plan: [`phase-release.md`](phases/phase-release.md), step 8. **Nothing on this page is done before the
owner has said "go" for that very version.** There are two such words: one for the families on the list, one for everybody.

## What only the owner does

1. **Open the account**, once: [storedeveloper.microsoft.com](https://storedeveloper.microsoft.com), "Individual developer".
   It is free, and asks for a photo ID and a picture of the face. **Look at "Publisher Display Name" while signing up**: that
   is the name people see. Stop there if it can't be one you want to be seen.
2. **Reserve the name** "Recherish" in it. The Store then shows three names under "Product identity". They go into
   [`identity.json`](../apps/desktop/store/identity.json), letter by letter.
3. **The letter** in "About" ([`letter.ts`](../apps/desktop/src/ui/letter.ts)), about 100 words.
4. **Say where people may write to.** It stands on the Store's page for everybody to see.
5. **Say "go"**, for each version.

## Before each version

```powershell
node scripts/release-ready.ts
```

It names what is still missing: the number, whose app it is, the letter, songs nobody has listened to, a box to remember the
version by, words the Store's form would turn away. What it can't know is done by hand:

- [ ] **"Getting your photos"** is gone through on the real websites, step by step, and its date is set to that day.
- [ ] **The words** ([`words.md`](../apps/desktop/store/listing/words.md)) are read once against the app. All of it has to be true.
- [ ] **The pictures** are made again, if anything in them looks different now, and looked at one by one:
      `npm run dev`, and beside it `node apps/desktop/store/pictures.ts <folder>`.
- [ ] **"Strange PCs"** and **"A whole evening, and nothing sent"** are started by hand under "Actions" on GitHub, and pass. Half an
      hour and about an hour.
- [ ] **A try-out of this very state** has been used by the owner for an evening.
- [ ] **What is new**, in two or three sentences, from the second version on.

**The number** stands in `Cargo.toml` and nowhere else. The first is 1.0.0. After that the last one goes up when something was
mended, and the middle one when there is something new. The Store takes no number twice, and none that is lower than before.

**The box to remember it by:** [`fixtures/boxes`](../fixtures/boxes/README.md) says how. Every later version has to open it.

All of this is merged into `main` like any other change.

## Sending it off

1. **The owner says "go"** for this number.
2. The tag, on `main`:

   ```powershell
   git tag v1.0.0 origin/main
   ```

   ```powershell
   git push origin v1.0.0
   ```

3. **GitHub does the rest** ([`store.yml`](../.github/workflows/store.yml)), in about an hour. It stops if anything is missing. It
   builds FFmpeg from its sources and the package once, runs all tests on that very file, and lays out two drafts under
   "Releases", which nobody but us can see:
   - **"Recherish 1.0.0, the source"**
   - **"Recherish 1.0.0 for the Store. Never publish this one"**, with the package in it.
4. **Publish the first draft.** The license wants the source to be there no later than the app. No program lies in it.
5. **A person sends the package in**, in the Store's "Partner Center": the `.msix` from the second draft, the words, the
   pictures, the age questions. `words.md` has a heading for each field. The package has no seal; the Store puts on its own.
6. **Delete the second draft.**
7. Microsoft looks at every version, for up to three working days.

**A few families first:** under "Audience", choose "Private audience" and put their addresses on the list. They need a personal
Microsoft account, and sign in to the Store with it. Going from the list to everybody is a new submission, and there is no way
back. Their addresses are written down in the Store and nowhere else.

**When it is there:** install it from the Store on a PC that has never had it, make a box, and read the page as a stranger would.
From then on "A whole evening, and nothing sent" runs once a week by itself: give `evening.yml` a time to start at, and have it
build FFmpeg when GitHub no longer keeps ours. The part of Windows that shows our window goes on changing on families' PCs, also
while we change nothing.

## When something is wrong with a version that is out

There is no way back to an older one: the Store only goes up. So the older state goes out again under a higher number.

1. In Partner Center, stop it from being offered. Whoever has it keeps it.
2. Mend it, or take the change back, on `main`. A box that a family made with the broken version must still open.
3. Send off the next number, as above, with its own "go".

## Trying all this without sending anything

"A version that goes out" can be started by hand under "Actions" on GitHub, on any branch. It does everything but the drafts,
and keeps nothing anybody could fetch.

## Where the rules are

Read on 2026-12-25; they change, so look again before the first version.

| What | Where |
|---|---|
| The page in the Store: which fields, how long | [Add and edit Store listing information](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/add-and-edit-store-listing-info) |
| What an app may be | [Microsoft Store Policies](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies) |
| Free software | App Developer Agreement 8.11, 4b, 4c and 4i: it is allowed, we answer for keeping to its license, and our own license stands in the listing instead of Microsoft's terms |
