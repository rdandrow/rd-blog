# Roadmap: clean baseline, then features

Source: codebase audit, 2026-11-27. Decision: **keep and clean up, don't rebuild.**

At the audit, the core was a conventional Laravel 12 + Inertia 2 + Vue 3 starter kit with
working features (2FA, invitations, roles, comments, likes, follows, markdown editor, dashboard
metrics) and green CI. The problems are in guardrails and process rather than
structure. Tests were written after the code, so a passing suite proves less than it
looks like it does. Phase 1 deals with that.

Work each item on its own branch, test-first, with the `kit-dev:work-step` skill. Tick items
off in the PR that completes them.

Docs stay current in two ways. Each PR fixes the docs its diff makes wrong (search the
`.md` files for every name it changes). And no phase is done until its docs have been
audited against the code: the READMEs, CLAUDE.md, the project profile, and `docs/`.
Phase 0's audit is #103.

## Audit findings

Each finding lists the phase that fixes it.

### Guardrails

- [x] **CI lint could never fail.** `lint.yml` ran Pint, Prettier, and ESLint in
      write mode and discarded the result. About 110 PHP files and 4 Vue/TS files had
      drifted. → Phase 0
- [x] **No type-checking in CI.** `vue-tsc` had 5 errors: `User` lacked
      `role`/`bio`/`website`, and the 2FA modal's error-bag typing was wrong. → Phase 0
- [x] **No agent guidance.** There was no CLAUDE.md, no skills, and no permission
      allowlist, so every session started cold. → Phase 0
- [x] **Backend tests can't run locally.** `phpunit.xml` uses Postgres, and this
      machine had no Postgres. Now Postgres 16 runs session-only, and its lifecycle
      and cleanup are in the `postgres-local` skill. → Phase 0
- [x] **Frontend types still don't match the shared payload.** `HandleInertiaRequests`
      sends `auth.user` as `null` for guests and never sent `email_verified_at`,
      `created_at`, `updated_at`, or `avatar`, but `Auth`/`User` claimed all of them.
      Decided 2026-12-04, done in one PR:
      - **Avatars: removed.** There was no avatar column or upload, so the UI always
        showed initials. Real avatars would be a Phase 4 feature, if wanted.
      - **Email verification: on.** `User` implements `MustVerifyEmail`. Comments,
        likes, follows, admin pages, and settings need a verified email; reading and
        deleting your own comment don't. Open registration stays. A migration marks
        the admins and master admins that already exist as verified.
      - Changing your email clears verification for every role and emails a link to the
        new address. The profile page doesn't need a verified email, so a mistyped
        address can be corrected.
      - Accepting an invitation now really marks the email verified. It never did:
        `update()` dropped the field, which isn't fillable. Members who accepted before
        this fix verify by link like everyone else.
      - After verifying you go back to the page you were stopped on, or to the home page
        (it was the dashboard, a 403 for members).
      - Because registering and changing an email now send mail: the email is queued (so
        it needs the same worker as invitations, and `APP_URL` must be the site's real
        address), and registration is limited to 10 a minute per IP.
      - `Auth.user` is `User | null`, and the casts that hid that are gone.
      → done
- [x] **Dead `/dashboard` links.** The route is `/admin/dashboard`, but breadcrumbs
      in five `Admin/BlogPosts/*` pages point to `/dashboard` (404). Use the
      Wayfinder `dashboard()` route. (`SetupTwoFactor.vue`'s post-setup button was
      fixed with the 2FA setup PR: it now goes where the server says.) → done
- [x] **`tests/frontend` wasn't covered by Prettier** (62 files unformatted).
      `format:check` now covers `tests/frontend` and `tests/browser`, and the
      reformat is in `.git-blame-ignore-revs`. → done

### Bugs (fix test-first)

- [x] **2FA secret rotation on GET.** `GET /register/setup-two-factor`
      (`routes/web.php`, `RegisterController::setupTwoFactorAuthentication`) generates
      a new secret and recovery codes on every visit, even after 2FA is confirmed.
      `two_factor_confirmed_at` stays set, so the user's authenticator stops working
      and they're locked out. The route is a GET guarded only by `auth`, so a
      cross-site `<img>` can trigger it. **Highest priority.** → Phase 1
- [x] **The 2FA setup GET still created a secret when none was usable.** The rotation
      lockout is fixed, but a first visit still writes, against the "no
      state-changing GETs" rule. That leaves a cross-site request able to create a
      pending secret, and two tabs able to race to create one. Fix: render a "Begin
      setup" step that POSTs (through Fortify's `EnableTwoFactorAuthentication`), and
      make the GET read-only. → done: the page is read-only with `begin`, `scan`,
      and `recovery` steps, and `POST /register/setup-two-factor` creates the
      secret, never replacing a usable pending one, so a second tab can't
      invalidate a scanned QR code. Two POSTs that arrive at the same instant can
      still both write (no lock); the cost is a failed confirm and a refresh, so
      it isn't worth a lock. History entries with the secret or the codes are
      encrypted, and cleared after the recovery step.
- [x] **New users never saw their recovery codes.** `SetupTwoFactor.vue` has a
      "Save Recovery Codes" step that nothing ever reaches: confirming redirects on
      the server. Show the codes after confirmation (same PR as above). → done:
      confirming shows them once, then continues to the page the user was going
      to. Settings shows them again behind a password check.
- [x] **No test checked that GET routes don't write.** `tests/Feature/System/
      GetRoutesDoNotWriteTest.php` requests every GET route as a guest, a member
      before and during 2FA setup, a member, an admin, and a master admin (admins
      own the fixture post, so owner-only pages run). It fails on any 5xx, and on
      any database write outside a short allowlist tied to routes (view tracking on
      `blog.show`, `last_active_at`), naming the route and the SQL. It catches the
      2FA rotation bug if reintroduced, in either setup step.
      `UserFactory::withTwoFactor()` now stores encrypted values the way Fortify
      does; its plain-text ones made Fortify's 2FA endpoints 500 before doing
      anything. → done (with the 2FA setup PR)
- [x] **Unrelated routes share one rate-limit counter per user.** An unnamed
      `throttle:N,M` keys on the user ID alone, so the comment/like/follow group
      (`throttle:10,1`), the admin user routes (`throttle:20,1`), and the password
      update (`routes/settings.php`, `throttle:6,1`) all count against each other:
      six likes in a minute and the next password change gets a 429. Give each
      group its own prefix (`throttle:10,1,social`) or a named limiter, with a
      test that one group's use doesn't block another. The 2FA routes already
      have prefixes. → done: a prefix each for social actions, saving posts, image
      uploads, creating users, and the password, and a test that fails on any route
      that adds a numeric limit without one.
- [ ] **Before the first deploy: trusted hosts and proxies.** `bootstrap/app.php` sets
      neither. Password reset and invitation links are built from the request's Host
      header, so a server that accepts any host can be made to email links to another
      site. Behind a proxy or CDN, the per-IP limits (registration, invitations, login,
      two-factor codes at login, password reset) would count every visitor as one. Set `trustHosts()` and
      `trustProxies()` once the hosting is known. If the host turns IPv4 visitors into
      IPv6 addresses under a prefix of its own (NAT64 other than `64:ff9b::/96`), add
      that prefix to `network()` in `FortifyServiceProvider`, or they all count as one
      address for two-factor codes. → before deploying
- [x] **Someone with an account's password could keep its owner from logging in**,
      listed as a follow-up by the audit of #170. The limit on two-factor codes at login
      counted per account alone, so wrong codes from any address used up the owner's
      attempts too. → done: 5 a minute per account and IP address, and 10 a minute per
      account from all addresses together (about a 4% chance a day that nonstop guessing
      finds a code). An IPv6 /64 counts as one address. Several addresses or networks
      together can still use up the account's 10.
- [ ] **The other per-IP limits count each IPv6 address on its own**, found by the review
      of the fix above. A connection has a whole /64 to choose from, so changing address
      gets around the limits on login passwords (which have no per-account count),
      registration, invitation links, and password resets. The two-factor limit's
      `network()` in `FortifyServiceProvider` already groups a /64; share it with those
      keys (the `Login` listener clears the login key, so change both together). Wider
      allocations (a /56 or /48, or a dual-stack line's IPv4 address as well) still count
      as several addresses everywhere. → before deploying
- [x] **Changing the password didn't end a login that was waiting for its code.** Fortify
      looks that login up by the session's `login.id` alone, so the old password kept
      working there, and kept using up the account's attempts. → done: the session
      remembers which password started the login, and `EndStaleTwoFactorChallenge` sends
      it back to the login page, before the limit counts it, once the password differs.
- [x] **Limits missing from the login flows**, found by the audit of #134. Asking for a
      password reset link, trying a reset token, and confirming two-factor had no request
      limit. And a successful login counted towards the login and two-factor code limits
      without resetting them, so logging out and in again could be refused. → done
- [x] **Two Laravel 13 defaults an upgraded app doesn't get.** New Laravel 13 apps store
      sessions as JSON and limit which PHP objects the cache may read back, so a forged
      session or planted cache entry can't be used to run code (`config/session.php` and
      `config/cache.php` say when that holds). Taken before launch, because changing the
      session format logs everyone out. → done
- [x] **Cached posts carried their authors' password hash and 2FA secrets.** The cached
      queries loaded whole `User` rows, and `$hidden` doesn't apply to the cache. They now
      load the author's id and name. → done
- [ ] **Made-up tags grow the cache table without limit.** The home page caches two
      entries for each distinct `tag` or `author` in the address, whether or not it
      exists, with no request limit, and the database store deletes an expired row only
      when that same key is read again. Cache only tags and authors that exist, and
      query the rest directly. Found by `/code-review` of the Laravel 13 branch.
      → before deploying
- [ ] **Before the first deploy: `pg_stat_statements`.** Migration `2026_02_17_155710`
      throws outside `local` and `testing` when the database user can't
      `CREATE EXTENSION` and no superuser created it, so `migrate` can fail on a
      managed host. Nothing uses the extension any more. Have it created on the
      host, or decide how to get past the migration, once the hosting is known.
      Found in the Phase 2 docs audit. → before deploying
- [x] **Renaming or deleting a user leaves the blog cache stale.** Only `BlogPost`
      save and delete events invalidate it. Deleting a user removes their posts by
      a database cascade, which fires no model events, so their posts and old name
      can show for up to an hour. Found in the Phase 2 docs audit. → done:
      `User::booted()` clears it on a name change or a delete.
- [x] **Role-based home redirect is copied in three places** (`LoginResponse`,
      `RegisterResponse`, `RegisterController::homeFor`). Extract it once. → done:
      `User::homeUrl()`.
- [x] **`DashboardSeeder` writes plain-text 2FA secrets** (`Str::random(32)`), which
      don't decrypt, with `two_factor_confirmed_at` set, on about 45% of users chosen
      at random, including possibly the named login accounts. Such an account gets
      a 2FA challenge no code can pass: only the setup page replaces unusable
      secrets, and login never reaches it. Seeded data should match real data, and
      the named accounts should never be locked out. → done: it
      stores Fortify-encrypted values and never picks the README's login accounts
      (`DatabaseSeeder::LOGIN_ACCOUNTS`).
- [x] **`BlogPostPolicy::create` returned true for every user.** Only the route's
      `admin` middleware keeps members out. `BlogPostPolicyTest` asserts this
      behavior ("allows all authenticated users to create posts"), so the test
      protects the bug. Decided 2026-12-04: only admins and master admins can
      create posts. Rewrite the test to that first. → done: the policy now guards the
      create form, store, and image upload too, not only the middleware.
- [x] **Admin `BlogPostController::show` had no authorization.** Any admin could view
      any other admin's drafts. Decided 2026-12-04: only master admins can view or
      edit another admin's drafts. A regular admin sees their own drafts and
      published posts, in `show` and in the admin dashboard's lists. Encode it in
      `BlogPostPolicy` and scope the admin listings to match. → done, with these
      details decided 2026-12-09:
      - Admins publish without approval, so master admins can edit any post,
        published ones included (unpublishing is how they take one down). Deleting
        stays author-only.
      - Drafts lists every author's drafts for master admins, and your own otherwise.
        The published list stays your own posts for everyone.
      - A scheduled post counts as a draft until its publish time
        (`BlogPost::isLive()`).
      - Two people can now edit one post, so the edit form sends the version it
        loaded and a stale save is rejected instead of overwriting the newer one.
- [x] **Scheduled posts were in neither admin list.** The published list uses
      `published()` (publish time reached) and Drafts uses `is_published = false`, so
      a post with a future `published_at` can only be opened by URL until it goes
      live. Decide which list shows it, and label it "Scheduled" (the pages say
      "Published" now). Its admin page also shows "View Live Post", which 404s until
      then; show that only when `isLive()`. → done: Drafts lists everything that isn't
      live (`notLive()`, the opposite of `published()`), with a "Scheduled" badge and
      the date.
- [x] **The publish date was saved in the wrong time zone.** `Create.vue` and `Edit.vue`
      sent the `datetime-local` value as typed, with no zone, and the server reads it
      as UTC. An author in New York who picks 3:00 PM goes live at 3:00 PM UTC (10 or
      11 AM there). `Edit.vue` fills the box with UTC time, which hides it. Convert to
      and from local time in the forms. → done: `resources/js/lib/publishDate.ts`.
- [x] **A scheduled post could be up to an hour late on the home page.** The home page
      lists, tags, and authors are cached for an hour, and only a save or delete clears
      them, so nothing does when a publish time arrives. `/blog` and the post itself
      are on time. Cap the cache time at the next scheduled `published_at`. → done
- [x] **Master admins had no link to other authors' live posts.** They can edit or
      unpublish any post, but the published list is own-only and the public page has
      no Edit link, so they need the `/admin/blog-posts/{id}/edit` URL. Decide where
      the link goes (for example, an Edit link on the public post page for whoever can
      update it). The edit page should also name the author when it isn't you.
      → done: "Edit post" on the public post page, for whoever the policy lets edit.
- [x] **Comments and likes worked on posts that aren't live.** `CommentController::store`
      and `BlogPostLikeController::toggle` look posts up by slug alone, so a member can
      comment on or like a draft or unpublished post. Use `published()`.
      `BlogPostLikeTest` asserts likes on drafts ("allows users to like both published
      and draft posts"). → done: both return 404, and that test is reversed.
- [x] **A post could claim another post's uploaded image, then delete it.**
      `featured_image` accepts any string, and `BlogImageService::delete` removes
      whatever `/storage/...` path the post holds. Accept only http(s) URLs or the
      post's current path. → done, with a 255-character limit (the column's length; a
      longer URL was a 500).
- [x] **Saving a post without `is_published` was a 500.** The rule is `boolean`, not
      `required`, but `store` and `update` read the key directly. On update, the old
      image may already be deleted by then. The app's forms always send it. → done: it's
      required.
- [x] **A rejected new post lost its auto-saved draft.** `Create.vue` clears the draft
      right after sending the form, before the server answers (Inertia's `post` returns
      no promise, so the `await` doesn't wait). Clear it in `onSuccess`, as `Edit.vue`
      now does. → done
- [x] **Retitling a live post breaks its links.** `BlogPost`'s `updating` hook
      regenerates the slug on every title change, with no redirect from the old one.
      Decide: keep the slug once published, or redirect. → done: decided 2026-12-10 to
      keep it. The link follows the title until the post goes live, then never changes,
      even if the post is unpublished and retitled (`blog_posts.slug_locked`).
- [x] **`/blog` is unpaginated.** `BlogPostService::getAllPublishedPosts` loaded every
      published post, with its content, on each request. Decided 2026-12-04: 10 per
      page by default, with a per-page choice of 10, 25, or 50. The server accepts
      only those values (anything else falls back to 10), the choice stays in the
      URL (`?per_page=25`) and in the pagination links, and the list query stops
      selecting each post's full content. → done. Decided 2026-12-10: the newest four
      featured posts lead page 1 only, and any others go in the list by date (a fifth
      featured post used to appear nowhere).
- [x] **The 2FA setup route is a closure that calls `new RegisterController()`.**
      Make it a normal controller route; it's fixed along with the rotation bug.
      → Phase 1
- [x] **Dead code:** `BlogPostController::showBySlug` (no route used it). → done: removed
- [x] **Profile website edge cases** (`ProfileUpdateRequest::prepareForValidation`):
      - `example.com@evil.com` becomes `https://example.com@evil.com`, which passes
        the `url` rule. `AuthorProfile.vue` shows "example.com@evil.com" as the link
        text while the link goes to evil.com.
      - `ftp://example.com` becomes `https://ftp://example.com` and fails with a
        confusing "must be a valid URL".

      Reject URLs with user info, and only allow http(s). Both cases behaved the
      same before the field became `type="text"` (found by the review of #93's
      replacement branch). → done. An "@" after the site name (`medium.com/@me`) still works.
- [x] **Image uploads could overwrite each other.** `BlogImageService::upload` names files
      `<millisecond timestamp>_<slug>.<ext>`, so two uploads with the same name in the
      same millisecond get the same path, and the second replaces the first. It shows
      up as an intermittent failure of `BlogPostImageUploadTest > generates unique
      filenames` in sequential runs (seen while verifying #88; develop has it too). Use
      a random component (`Str::ulid()`, or `$file->hashName()`). → done: a ULID. The
      extension now comes from the file's content, because the browser's was kept, so an
      image named `page.html` would have been served as a web page.
- [x] **Three editor shortcuts never worked.** Ctrl/Cmd+Shift+8, +7, and +. (lists
      and quote) compared the key with "8", "7", and ".", but with Shift held the
      browser reports the shifted character ("*" for Shift+8). Ctrl/Cmd+Shift+E also
      matched the inline-code shortcut as well as the full-screen toggle. Found while
      splitting `MarkdownEditor.vue`. → done: digits and the period come from the
      physical key (`code`), and inline code needs no Shift.
- [x] **Markdown editor quirks found in review** (`/code-review` of the editor split;
      all older than it). Ctrl/Cmd+Tab, the advertised way to reach the toolbar, is
      taken by the browser (Ctrl+Tab) or macOS (Cmd+Tab), and the handler checks only
      Ctrl; pick a free combination such as Alt+F10 and fix the help text. Enter over
      a selection inside a list item adds a marker without replacing the selection
      (`continueList` ignores the selection's end). A numbered list made from lines
      with blank lines between them skips numbers (`1. a`, blank, `3. b`). An image still uploading when the
      full-screen or split view is toggled is stored but never inserted, with no
      message (that toggle replaces the editor). "Draft saved ..." only updates when
      the page redraws, so it can say "just now" while the author is idle. → done, but
      for the upload: Alt+F10 reaches the toolbar and the help says so, Enter over a
      selection is left to the browser (which replaces it, and can undo that),
      numbering skips blank lines, and the "saved" time redraws on a clock.
- [ ] **Undo doesn't work after an editor edit.** A toolbar button, a shortcut, or
      Enter in a list writes the textarea's whole value, which empties the browser's
      undo history: Ctrl/Cmd+Z after Bold leaves `**hello**` (checked in Chromium).
      Older than the editor split. Making each edit with
      `document.execCommand('insertText')` would keep the history. Found by
      `/code-review` of the editor fixes. → Phase 4
- [x] **An image still uploading when the view is toggled is lost.** From the item
      above: the full-screen or split toggle replaces the editor, so the upload is
      stored but never inserted, with no message. Decided (2026-12-14): insert a
      `![Uploading <name>…]()` marker at paste or drop time, replace it when the upload
      finishes, and remove it on an error shown above the editor. → done as decided. The
      wrapper that outlives the views owns the uploads, a second file of the same name
      gets a numbered mark, the caret stays where the author is typing when the image
      arrives, selected text stays until the image takes its place, an image whose
      mark was changed is reported, and deleting the mark calls the image off. Answers are
      remembered, so a mark cut and pasted, or brought back by an undo, still gets its
      image; an upload gives up after two minutes.
- [x] **A post can be saved with an upload's mark still in it.** The mark is in the
      post's own text, and neither Create or Edit's submit nor the 30-second auto-save
      knows an upload is pending: a post saved mid-upload keeps
      `![Uploading name…]()`, and so does a draft restored later. Decide: block saving
      while an image uploads, or take marks out of what is saved. Found by
      `/code-review` of the upload mark. → done: decided to block. While an image
      uploads, Create and Edit disable their save button with a note, refuse a submit
      by Enter, and the auto-save waits. Deleting the mark ends the wait.
- [x] **An image that arrives during IME composition leaves its mark behind.** Vue's
      `v-model` doesn't update a textarea while the author is composing (CJK input,
      macOS accent keys), and writes the old text back when composition ends, so the
      mark returns and the status still says the image was uploaded. Found by
      `/code-review` of the upload mark. → done: a mark that comes back after its answer is
      replaced again. Checked in Chromium with a composition too.
- [x] **Editor edits land in the wrong place in a post stored with `\r\n`.** A post saved
      with an image file goes as multipart, which stores `\r\n`, but a textarea counts a
      line end as one character: before any typing, Bold on a word in the third line made
      `b**\r\nwo**rd`. Older than the upload mark; found while fixing its caret. → done:
      the editor works on `\n` only.
- [ ] **The caret can move when an image arrives in a copied mark's place.**
      `shiftSelection` works out one changed region from the two texts, so with a mark
      copied to two places a caret between them goes to the end of the last one. So does a
      caret between a refused mark and an image right after it, by two characters. And an
      image pasted over part of a selection that another upload's mark already follows can
      leave that selection's text or image beside it: too much is kept, never lost. Found by
      `/code-review` of the upload mark. → Phase 4
- [x] **Dashboard details found in review** (`/code-review` of the dashboard split;
      all older than it). "Updated:" shows when the page was requested, not when the
      numbers were computed: `DashboardController` sends `now()` while the metrics
      come from a 10-minute cache. The peak-day count is the one number printed
      without separators ("(1200)" beside "2,405"). An invitation sent exactly 48
      hours ago is expired to the model and the cleanup command, but Pending in the
      dashboard funnel: `DashboardMetricsService` counts `invitation_sent_at >=`
      the 48-hour cutoff as Pending, where the cleanup command takes `<=` the cutoff
      as expired and the model `>= 48` hours. And
      if Global is selected when the global numbers are absent, the page shows
      personal numbers under platform labels; the server never sends that today.
      A post title with an emoji at the 22-character cut loses half of it on the
      Top Posts chart ("Twenty characters ab😀 tail" becomes
      "Twenty characters ab�…"): `shortenLabel` cuts UTF-16 code units, not
      characters. Found by the audit of #131.
      → done: "Updated" is when the numbers were computed (the oldest, when both scopes are
      sent); the peak-day count has separators; an invitation expires at exactly 48
      hours everywhere; Global without global numbers shows as Personal; chart labels
      are cut between characters.
- [x] **A post card whose image fails to load shows a blank box.** In `PostCard.vue`
      (on `/blog` and the home page), the `<img>`'s `@error` handler hides the image, but the
      placeholder is `v-if="!post.featured_image"`, so it only shows when the post
      has no image at all. The seeded Unsplash image that no longer loads shows
      this on `/blog` today. Show the placeholder when the image errors too. Found
      by the code review of the prune-leftovers PR. → done: the placeholder shows, and
      a post given a new image tries again.
- [x] **The home page and `/blog` show the same post card two ways.** Found when the
      two copies became one `PostCard`, which keeps both as props (`plainLink`,
      `darkBadge`) so the split changed nothing. `/blog` links each card with a
      plain `<a>`, a full page load, where the home page uses an Inertia link. And
      the home page's "Featured" badge has no dark-mode colors. Pick one of each and
      delete the props. → done: an Inertia link and a dark-mode badge on both; the
      props are gone.
- [x] **Deleting a comment is authorized in the controller, not a policy.**
      `CommentController::destroy` compares the user to the comment's author and
      checks `isAdmin()` inline, against the rule that authorization belongs in
      policies; there is no `CommentPolicy`. The post page repeats the rule to decide
      where to show Delete (`resources/js/lib/comments.ts`). Add the policy, and send
      a `can.delete` flag per comment instead of deciding in the browser. Found while
      splitting `BlogPost.vue`. → done: `CommentPolicy`, and a `can.delete` flag on each comment and reply.
- [x] **Post page details found in review** (`/code-review` of the public-page split;
      all older than it). A comment or reply the server rejects fails silently:
      nothing renders the form's errors, so a reply to a comment deleted meanwhile
      just doesn't appear. A double-click on the like button likes and then unlikes
      (no guard while the first request is in flight). And "Comments (N)" counts
      top-level comments only, while the dashboard counts replies too: decide which
      the heading should show. A comment avatar shows `user.name.charAt(0)`, so a
      name that starts with an emoji ("😀 Emoji Fan") shows half of it, as the
      dashboard's chart labels do (found by the audit of #132). → done: the
      server's reason shows under the comment or reply box, or above the list when the
      comment replied to is gone; the like button takes no second click until its request
      is answered (and keeps keyboard focus); the heading counts replies too (decided); initials are whole
      characters everywhere an avatar shows one.
- [x] **Bare links in posts take in closing punctuation** (`/code-review` of the
      `markdown-it` 15 upgrade; the same on version 14). A URL with a path that ends at a
      curly quote, `…`, or `。` includes that character, so “https://example.com/a” links to
      a wrong address. Trim it in `lib/markdownLinks.ts`. Also there: thousands of URLs with
      an unclosed bracket and no spaces take about a second to render. Only someone who can
      write posts could cause that. → done for the punctuation: sentence marks
      (`…`, `:`, the CJK ones, and an ASCII one before a closing quote) are left out of the
      link, inside bold and italic text too, and so is a closing quote or bracket that closes nothing in the address. An
      address that really ends in such a mark has to be written in angle brackets.
- [ ] **A post of bare links with an unclosed bracket renders slowly.** From the item
      above. About 2,000 copies of `https://example.com/[a,` (the 50,000-character limit)
      take 1.4 s in `markdown-it`, 0.4 s of it in `linkify-it` 5's own matching, and grow
      with the square of the count. Only someone who can write posts could cause it.
      Fixing it means changing or replacing the library's pattern: decide whether it is
      worth it. → Phase 4
- [ ] **A link to a page that fails opens Inertia's error dialog, not an error page.**
      The app handles no Inertia error: `withExceptions` in `bootstrap/app.php` is empty
      and nothing listens for `httpException`, so a 404, 500, or 503 answer to an
      Inertia visit shows Laravel's HTML in a dialog over the page the reader was on.
      A post card clicked after its post was unpublished does this, on `/blog` too now
      that its cards are Inertia links. Decide what an error should look like (an
      Inertia error page, or a full page load), then build it. Found by `/code-review`
      of the post card changes. → Phase 4
- [ ] **A post opened from a list scrolls up into place.** `app.css` sets
      `scroll-behavior: smooth` on `html`, and Inertia's scroll to the top of a new page
      follows it: a post opened from far down the list shows its middle first, then
      scrolls up for up to a second (seen in Chromium). The home page did this before; `/blog` does since
      its cards are Inertia links. Decide whether to drop smooth scrolling or keep it for
      links within a page. Found by the audit of #175. → Phase 4
- [x] **Post cards can show stale text.** The cards on `Blog.vue` and `Welcome.vue`
      have `v-memo="[post.id, post.title, post.featured_image]"`, so a card doesn't
      re-render when only its excerpt, tags, date, or reading time change while the
      page stays mounted (a partial reload, for example). Drop the `v-memo` (a page
      has a few dozen cards at most), or list every field the card shows. Found by
      `/code-review` of the public-page split. → done: the `v-memo` is dropped.
- [x] **The invitation cleanup reports negative hours.** `CleanupExpiredInvitations` calls
      `$now->diffInHours($sentAt)`, which is signed in Carbon 3, so its dry run prints a
      time like "Expired -48.0h ago" and its log's `expired_hours_ago` is negative. Swap
      the two dates and round. No test reads either value. Found by the audit of
      #142. → done: whole hours since the invitation expired (48 hours after it was sent), which
      is what "Expired Nh ago" says.
- [x] **No test covers a chosen image's preview.** With `imagePreview.value = preview`
      removed from `useImageValidation`, every Vitest test still passes, though the post
      form would no longer show the picked image. Found by the same audit. → done: a test reads a
      file and expects its data URL as the preview.

### Over-engineering for a blog (prune)

- [x] `app/Database/Concerns/HasBatchOperations.php` (533 lines): included by
      `BlogPost` and `Comment`, but no app code calls its methods. Removing it empties
      `phpstan-baseline.neon`, so delete that too. `BlogPost::withoutCacheInvalidation()`
      goes with it, or must also clear the dashboard cache when it ends. → done: the
      trait, the baseline, and `withoutCacheInvalidation()` are gone.
- [x] `ExplainQuery` (637 lines) and `AnalyzeQueryPerformance` console commands, the
      `pg_stat_statements` migration, and `ResetQueryMonitoring` middleware. → done.
      The shipped migration stays (it can't be edited), and nothing drops the
      extension: where it exists, a host or DBA may rely on it, and it's harmless.
- [x] Postgres covering and partial-tag index migrations: keep only those that real
      queries use (check with `EXPLAIN`). Removing one needs a new down-migration;
      never edit a migration that has already run. → done: 21 dropped, none of which
      any query chose (method in `docs/architecture.md`), and the index test pins the
      exact set.
- [x] 18 Postgres/performance docs in `docs/`: collapse into one short
      `docs/architecture.md`. In the same pass:
      - Cut `README.md` to about a page: what the app is, setup, and links to the
        sources of truth (CLAUDE.md for commands, the workflow files,
        `dependabot.yml`, this roadmap, `docs/architecture.md`) instead of
        restating them. Its PgBouncer, `ExplainQuery`, index, and batch-operation
        sections go with the code they describe.
      - Replace the per-file test catalog in `tests/docs/README.md` (about 1,150
        lines, last updated March 2026) with a short guide; test names already
        say what each test covers.
      - No test counts, durations, or versions copied from config: CI and each
        PR's test plan record those.
      → done. Each claim kept in `docs/architecture.md` was checked against the
      code, and about ten that were false were dropped (for example, that Laravel
      doesn't use prepared statements, which matters under PgBouncer).
- [x] **The other long files in `tests/docs/`** (`FRONTEND_TESTING.md`,
      `PEST_BEST_PRACTICES.md`, `PHPUNIT_BEST_PRACTICES.md`, `VITEST_PLAN.md`, about
      3,500 lines). One describes PHPUnit, while the suite is Pest. Keep what the
      profile and kit skills don't already say, and delete the rest. Update what
      links to them: `tests/frontend/README.md` and the docblocks of
      `MarkdownTableStructureTest` and `MarkdownCounterTest`. → done: all four
      are gone. The one repo fact they held that nothing else said (Pest groups)
      is now in `tests/docs/README.md`, and `tests/frontend/README.md` is a short
      guide to what `setup.ts` mocks.
- [x] Infection (`infection.json5`) is configured for PHPUnit, but the suite is Pest.
      Keep it only if it adds something over `pest --mutate`. The 0.35 bump is
      unverified: it couldn't run without a coverage driver, and PCOV is installed
      locally now (see the profile's **Mutation testing**). → done: removed, decided
      2026-12-13. `pest --mutate` already ran Phase 1's audit, and Infection was the
      only reason `colinodell/json5` (a `composer audit` advisory) was installed.
- [x] **Leftover references:** `MiddlewareTest` named a CSRF class that doesn't exist, so
      its "rejects POST requests without CSRF token" test checked nothing; it now gets
      a real 419. The `LoginResponse` and `RegisterResponse` docblocks no longer
      contradict their return types. → done
- [x] **Tests that depended on order.** `settings/Profile.test.ts`,
      `settings/TwoFactor.test.ts`, and `useAppearance.test.ts` kept state from the
      test before. The whole frontend suite passes with `--sequence.shuffle`. → done
- [x] Tests that exist only for the pruned code (`ExplainQueryCommandTest`,
      `PostgreSQLBatchOperationsTest`, and others) go with it. → done. Those two are
      gone, with the check on the `pg_stat_statements` migration's text. The index
      tests stayed: they cover indexes the app keeps, and now pin the exact set.

### Frontend size and duplication

- [x] `MarkdownEditor.vue` (1,690 lines): split into toolbar, editor, and preview
      parts. → done: the text edits, markdown lint, shortcut map, and image upload
      are modules in `resources/js/lib` with their own tests, and the template is
      split into `components/markdown-editor`. `ExpandableMarkdownEditor.vue` (425 → 282)
      shares one split view between its inline and full-screen modes.
- [x] `Admin/BlogPosts/Create.vue` (734) and `Edit.vue` (969): likely duplicates;
      extract one shared form component. → done: the fields are components in
      `components/blog-post-form`, and draft recovery is `usePostDraft`. The pages
      keep only how they send.
- [x] `Dashboard.vue` (960 lines): split into widgets. → done: the payload's types,
      sums, and formatting are `resources/js/lib/dashboardMetrics.ts`, the theme
      observer is `useChartTheme`, and each section is a component in
      `components/dashboard` built from one `StatCard`. The page keeps the scope
      switch.
- [x] **Other pages over about 400 lines**, which Phase 2's "done when" covers:
      `BlogPost.vue` (667), `Welcome.vue` (442), `Blog.vue` (421), and
      `SearchSidebar.vue` (424). Split each, or write down why it stays. → done: the
      post page's likes and comments, the listings' shared header and post card, and
      the search panel's drop-downs are components in `components/blog` and
      `components/search`. No Vue file outside `components/ui` is over 400 lines.
- [x] **Dead page and layout:** `pages/Blog.vue` and `layouts/BlogLayout.vue`. No
      controller renders `Blog` (`/blog` renders `BlogSimple`), and only
      `tests/frontend/pages/Blog.test.ts` imports it. Delete all three, and check
      whether `BlogSimple` should take the name. → done: deleted, with the four
      components only they used (`BlogHero`, `BlogFeatured`, `BlogGrid`,
      `BlogCard`), and `BlogSimple` is now `Blog`.
- [x] **Starter-kit leftovers in the admin UI** (found with `browser-check`):
      `AppLogo.vue` says "Laravel Starter Kit", and the sidebar footer links go to
      the laravel/vue-starter-kit repo and its docs (`AppSidebar.vue`
      `footerNavItems`). `Welcome.vue` hardcodes "© 2025". → done: the logo shows `APP_NAME`
      (still "Laravel" in `.env.example`: set it), the two footer links and `NavFooter`
      are removed, and the year is the current one. The kit's other layout, which nothing
      used and which had the same links, is deleted (`AppHeaderLayout`, `AppHeader`, and
      `ui/navigation-menu`).
- [x] **The guest header is cramped at phone width** (390 px): "All Posts" and
      "Log in" wrap onto two lines (`browser-check` phone screenshots of `/`). → done:
      smaller gaps and padding below `sm`, no label wraps, and an admin's buttons take a
      second row when they don't fit (measured at 390, 375, 360, and 320 px).
- [x] **The CSS build depends on local cache.** `resources/css/app.css` has
      `@source '../../storage/framework/views/*.php'`, so Tailwind scans whatever
      compiled Blade views happen to exist, including Laravel's exception pages
      after a test run. On 2026-11-27, two builds of the same commit differed by
      about 12 KB and 180 selectors. Drop that line (the app's markup is Vue, and
      the pagination views are already a direct `@source`), then confirm with a
      clean build that no used class goes missing. → done: a clean build without
      the line is byte-identical to a clean build with it.

### Dependencies

- [x] **Known vulnerabilities.** Once alerts were on, GitHub listed 146 open (2
      critical, 59 high), including a critical laravel/framework TokenGuard bypass.
      Fixed 2026-11-27 ahead of Phase 3, because security updates take priority:
      - Dependabot security PRs #39–#45 were merged after CI and local checks. #45 is
        the one out-of-order major (happy-dom 20 → 21, test-only; its only breaking
        change turns off CSS and iframe loading, which no test uses).
      - #46 (Vitest) was closed: Dependabot couldn't rebase it after the
        `dependabot.yml` change, and the refresh below covers it.
      - `chore/security-lockfile-refresh`: a targeted `composer update` (Laravel
        12.74, Pest 4.7, PHPUnit 12.5) plus `npm audit fix`, both within existing
        constraints. `composer audit` is clean. → done
- [x] **Known PHP vulnerabilities, December 2026.** `composer audit` listed 27 in 6
      packages, none of them among GitHub's alerts. A targeted `composer update` within
      existing constraints cleared them (Laravel 12.77, Guzzle, Carbon, and the passkey
      libraries). → done
- [x] **More PHP vulnerabilities, 2026-12-22.** `composer audit` listed 35 in 10
      packages, 12 days after the list above was cleared, and the audit job hid them by
      staying green. A targeted update within existing constraints cleared them (Symfony,
      Guzzle, CommonMark, Fortify). Fortify's own fix also needed our `login` limiter to
      count by account, and its new password-confirmation limit needed a prefix. → done
- [x] **Three Carbon advisories, 2026-12-26** (`nesbot/carbon` below 3.17.0). Two are slow
      parsing of long dates and intervals; they failed the required `audit` check on every
      PR the day they were published. `composer audit` didn't list the third
      (GHSA-wmq3-qcp5-6wrg): a crafted serialized `CarbonPeriod` could call any function.
      The app doesn't use `CarbonPeriod`. Updated on its own, 3.15.2 to 3.17.0. → done
- [x] **Four more PHP advisories, 2026-12-28**, in `egulias/email-validator` (two high),
      `league/commonmark`, and `nette/utils`. A targeted update cleared them (#165). → done
- [x] **Three moderate npm findings**, all build or test tooling: `postcss-selector-parser`
      (exact pin in `@tailwindcss/typography`) and `minimatch` and `glob` (via
      `@vue/test-utils` → `js-beautify`; ESLint also brought its own `minimatch`). `npm audit`
      had stopped listing `glob`; two npm `overrides` and a lockfile update cleared the
      other two (#166). The profile's **Held packages** says when each override can go. → done
- [x] 5 stale Dependabot PRs (#21, #22, #23, #34, #36): closed 2026-11-27, because
      every version in them had been superseded. → done
- [x] **Dependabot was effectively off.** Alerts and security updates were disabled,
      and version updates had stopped after June 15 (npm was at its 5-open-PR cap and
      likely auto-paused). Alerts and security updates are now on. Version updates
      run monthly, majors grouped but not ignored (ignore rules can also suppress
      security updates), and `@types/node` is held at Node 22. Process: the
      `dependency-upgrades` skill. → done
- [x] **Laravel 13** (with Tinker 3; `inertia-laravel` stays on 2). → done
- [x] **Inertia 3** (server and client). axios is gone from the tree: Inertia was its only
      user. Inertia's new DevTools are off, because in local development they save every
      page's props to disk, the 2FA setup page's secret and recovery codes included
      (see `config/inertia.php`). → done
- [x] **Pest 5** (with PHPUnit 13). It also moved `symfony/process` to 8, which Artisan's
      `serve` and `queue:listen` use. PHP 8.6 now works locally. → done
- [x] **Vitest 5.** No test needed a change. → done
- [x] **Vite 8 and laravel-vite-plugin 3**, together because the plugin requires it. Rolldown
      replaces Rollup and esbuild, so the Rollup binding pins are gone. → done
- [x] **More npm majors, found 2026-12-26.** Decided that day, one PR each:
      - [x] `markdown-it` 15. Its new link detection changed links in posts, so
        `lib/markdownLinks.ts` keeps `linkify-it` 5 for that part.
      - [x] `@vueuse/core` 15. `reka-ui` still needs 14, so both ship. The total JavaScript didn't grow.
      - [x] `concurrently` 10.
      - [x] `@lucide/vue` in place of `lucide-vue-next`, which is deprecated.
      - [x] TypeScript 6. **TypeScript 7 is on hold** until `typescript-eslint` supports it.
      → done
- [x] **The Dependabot backlog** (#153, #154, #155, #161, #164), each audited before merging.
      #154 also moved Symfony's remaining components to 8, Guzzle to 8, and `brick/math`
      to 1.0, which its title doesn't say: Laravel accepts both majors, and Dependabot
      updates everything beneath a package. → done

### CI enhancements

- [x] **No branch protection on `develop` or `main`**, so every check is advisory
      and a red PR can still be merged. Add a ruleset that requires the `quality`
      and `ci` checks and blocks direct pushes. This is a repo setting change, so
      confirm with the owner first. → done for both branches:
      - `develop`: ruleset "develop: require CI" (PR, all three checks, up to date, no
        force-push or deletion, no bypass).
      - `main`: ruleset "main: release via PR" (PR with merge commits, both checks,
        no force-push or deletion, no bypass). The release branch had been a
        dormant `master` with no commits `develop` lacked; it was renamed to
        `main` and fast-forwarded to `develop`, so the workflows' `main` filter now
        matches a real branch.
- [x] **CI ran only on PRs into `develop` or `main`.** Stacked PRs got no checks
      (#38 sat with none). → done: the `branches:` filter under `pull_request:` is
      gone from `lint.yml` and `tests.yml`; pushes still run only on `develop` and
      `main`. Retargeting a PR still starts no new run (a base change is an
      `edited` event, which also fires on title edits), but the head commit already
      has its checks. If they're stale after merging the new base in, push.
- [x] **Coverage was collected but never used.** `tests.yml` sets `coverage: xdebug`,
      which slows every run, but nothing reads the result. Measure today's number,
      then add `pest --coverage --min=<that number>` as a floor, or set
      `coverage: none`. → done: `coverage: none`. A floor would be a new gate with
      no stated need, and the Phase 2 mutation check picks its own driver.
- [x] **The local coverage commands failed on thresholds nothing met.**
      `vite.config.ts` set Vitest thresholds of 85% (80% for branches), but the
      suite covers about 52% of lines, so `npm run test:coverage` always exited 1.
      `composer test:coverage` had the same kind of floor (`--min=80`, not
      measured). CI runs neither. Found in the audit of the prune-leftovers PR.
      → done: both floors are gone, for the same reason as the item above. The
      commands still print their reports.
- [x] **No PHP static analysis.** Larastan runs at level 5 in the `quality` check, as
      `composer analyse`. 74 errors at the start, 60 fixed, mostly by giving models
      their types. The other 14 were `HasBatchOperations`, and Phase 2 deleted them
      with the baseline. Level 5 doesn't flag a call on a value that can be null (the 2FA confirm
      500): that needs level 8, one level per PR. → done
- [x] **No dependency audit in CI.** The `audit` job runs `composer audit` and `npm
      audit --audit-level=high`, dev dependencies included, and fails on any PHP
      finding or a high npm one.
      Decided 2026-12-22: it's a required check on `develop`, so a new advisory holds
      every PR until it's fixed. → done
- [x] **Migrations are never rolled back in CI.** Add `migrate`, then
      `migrate:rollback`, then `migrate` again, on the CI Postgres, before Phase 2
      removes index migrations. → done
- [x] **Mutation testing is manual.** Add a PR check that mutates only the classes a
      PR touches. Decide between Infection and `pest --mutate` first. → done: the
      `mutation` job in `tests.yml` runs `pest --mutate` on the `app/` PHP files a PR
      adds or changes and puts the score in the job summary. Decided 2026-12-13: it
      reports only (no minimum score, not a required check) until a few PRs' results
      show what a fair minimum would be.
- [ ] **The mutation check has no minimum score.** After about 5 PRs whose
      `mutation` job ran on real changes, list their scores and TIMEOUT counts, then
      decide: a `--min` (and `--ignore-min-score-on-zero-mutations`), whether to make
      `mutation` a required check, and, if timeouts were common, a longer limit or
      no `--parallel`. Constants and property defaults always count as UNCOVERED
      (see the profile's **Mutation testing**), so a model's score is low however
      good its tests are; a minimum has to allow for that, or the job has to stop
      counting them. → after 5 real runs
- [x] **`User::hasPendingInvitation()` had no callers and no tests**, and
      `User::hasInvitationExpired()` had two untested mutants (the missing
      `invitation_sent_at` case and the exact 48-hour boundary). Found by the
      `mutation` job's first real run. Delete the first or use it; add the two
      tests. → done: deleted, and both cases are tested.
- [ ] **No browser tests in CI.** Add a few Playwright smoke tests for register, 2FA
      setup, and login. Both deferred 2FA issues only show up in a real browser.
      Groundwork is in place: `playwright.config.ts`, `tests/browser/` (including a
      2FA login helper), and the `browser-check` skill for local checks. CI still needs
      a seeded database and a `webServer` entry. → Phase 4

- [ ] **Auto-merge for Dependabot minor/patch PRs** (`dependabot/fetch-metadata`
      plus GitHub auto-merge). Only once CI can be trusted unattended: required
      checks, Larastan, and the browser smoke tests in place. → Phase 4, optional

Not planned: running Pest both parallel and sequential in CI (doubles backend time
for a rare bug class), and a CI secret scanner. GitHub's built-in secret scanning and
push protection are already enabled on this public repo.

## Phases

### Phase 0: guardrails

Done when CI fails on any style, lint, or type error, and an agent can run the whole
suite locally.

- [x] Check-only CI: `pint --test`, `format:check`, `lint:check`, `types`
- [x] Fix the existing type errors and formatting drift (formatting commit is in
      `.git-blame-ignore-revs`)
- [x] `CLAUDE.md`, `.claude/settings.json`, and the skills `work-step`,
      `review-tests`, `run-locally`
- [x] Local Postgres 16 and a green `composer test` (975 passed, parallel and
      sequential), plus dev migrate and seed
- [x] Extend Prettier to `tests/frontend`, in its own formatting commit
- [x] CI follow-ups (see "CI enhancements"): require checks with a ruleset, run CI on
      all PRs, drop coverage

### Phase 1: make the tests trustworthy, then fix bugs

Done when every bug above has a failing-then-passing test, and the auth, policy, and
middleware tests survive mutation testing.

1. Run mutation testing (`pest --mutate --class=...`) on `App\Policies`,
   `App\Http\Middleware`, and `App\Http\Controllers\Auth` to find tests that pass
   even when the code is broken. Use the `review-tests` skill. A high score only
   means the tests pin current behavior: `BlogPostPolicy` scored 100% while its test
   asserts the `create` bug, so check the assertions against the decisions above
   too.
   Done 2026-12-10: policies score 100%. What's left elsewhere changes nothing a user
   could see, or is a constant that coverage can't track (checked by hand). New tests
   request every route behind `ensure.2fa`, `admin`, and `master.admin`, and check that
   every `admin` and `settings` address has the middleware it needs. The audit also removed 13 of the 14 paths excepted from the
   2FA check, which no route could reach, and a listener registered twice.
2. Rewrite tests that assert current behavior instead of intended behavior. Start
   with `BlogPostPolicyTest`.
3. Fix each bug test-first, starting with the 2FA rotation.
4. CI: add Larastan with a baseline, and a non-blocking dependency audit.

### Phase 2: prune and split

Done when the pruned code and its tests are gone, the suite is still green, and no
Vue file is over about 400 lines without a written reason. CI checks migration
rollbacks before any index migration is removed, and mutation testing runs on
changed classes.

Done 2026-12-15: the last oversized Vue files are split, and the docs were audited
against the code (seven stale claims fixed, most of them in the dashboard spec's
"current implementation" notes).

### Phase 3: upgrades

One major version per PR, with CI green after each, following the
`dependency-upgrades` skill: merge the pending grouped minor/patch PRs (the security
fixes already landed; see Dependencies) → Laravel 13 → Inertia 3 (server and client together) → Pest 5 and
Vitest 5 → Vite 8 and laravel-vite-plugin 3. The
dependency audit is already a required check.

Done 2026-12-28: every planned major is merged, both audits are clean, no Dependabot PR is
open, and the docs were audited against the code. What's still held back, and when to
recheck each one, is in the project profile's **Held packages**.

### Phase 4: features

Resume feature work, test-first, through the `work-step` skill. Add Playwright smoke
tests for the auth flows first.
