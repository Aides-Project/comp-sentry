# Contributing

Read the [development checklist](AGENTS.md), run the [README checks](README.md#development)
and include a synthetic regression case with each change. Describe new
permissions, compatibility and the verified ZIP digest in the pull request.
Keep test accounts, generated archives and credentials out of Git.

## Creator checklist

1. Preserve the `sentry` ID, `comp-sentry` repository name, license and shared workflow pins. Never publish a local development build.
2. Suggested GitHub About text is “Review redacted Sentry issues, regressions and releases by project.” Keep an existing human description unless an edit is approved.
3. Check the [Sentry access checklist](CONNECTION.md). Limit all three service operations to the dedicated read profile. Verify project and environment restrictions in the host. Keep raw exception content, arbitrary addresses and credentials outside the component.
4. Update `test/fixtures/contracts.json` and test the exact callers and output projections, including denied and empty cases. Use the same CLI and SDK revision for each run. Test candidate service capabilities separately from the public workflow pin.
5. Update README, translations and changelogs. Verify the ZIP installs and can be removed in a disposable debug workspace.
6. Verify that the same reviewed public tools commit supplies the shared workflows in `check.yml`, `release.yml` and `showcase.yml`. Follow the [showcase checklist](#verify-official-release-records) only after approval.

### Create and verify a project with the shared CLI

Use the pinned tools and the local checks in [Development](README.md#development).
When the actual repository exists, use the GitHub CLI to read back its
public About and verify
the owner and repository numeric IDs against the intended repository.
Substitute the real owner and repository below. Retain the values with the
registration request. If Description is blank, fill it in GitHub and repeat
the check. With separate approval to edit repository metadata, the CLI can
fill a blank value with `--apply`. Never put that write permission in CI.

~~~sh
node "$AIDES_COMPONENT_CLI" publication about Aides-Project/comp-sentry
~~~

## Write for users

Maintain the English `README.md` with these level-two headings in order.
The marketplace reads the first six sections from the signed version's
source commit. The last three stay on GitHub.

| Heading | What to include |
| --- | --- |
| Overview | Audience, purpose and limits |
| Features | Actual actions and results |
| Getting started | Shortest path in Aides |
| Examples | A concrete request and what to expect |
| Requirements | Aides, devices, accounts and services, or none |
| Permissions | What needs access and why, or none |
| Development | How to build and test from source |
| Contributing | Review process and links |
| License | Applicable license and notices |

Optional translations such as `README.zh-Hans.md` use stable heading IDs,
for example `## 使用入门 {#getting-started}`. In table order these are
`overview`, `features`, `getting-started`, `examples`, `requirements`,
`permissions`, `development`, `contributing` and `license`. Use ordinary
Markdown and safe relative links. Avoid HTML, MDX, scripts and install links.
Keep each document within 256 KiB. Missing translations fall back to English.

## Prepare a release

Keep English notes in `CHANGELOG.md` and optional translated notes in
files such as `CHANGELOG.zh-Hans.md`. Use one heading per version, newest
first. Move changes from Unreleased to the manifest version before tagging.
Use the existing Sentry release notes as a formatting reference.

Use only relevant categories from Added, Improved, Fixed, Changed, Removed,
Security and Upgrade. Explain migrations, permission changes and any action
users must take. Omit dates, download links, install buttons and the minimum
Aides version supplied by the catalog. Run the ordinary publication check
during development and the version check before requesting a tag.

~~~sh
node "$AIDES_COMPONENT_CLI" publication check
version=$(node -p "require('./component/component.json').version")
node "$AIDES_COMPONENT_CLI" publication check --version "$version"
~~~

Use **Actions → Checks → Run workflow** to repeat validation without
publishing. Manual checks cannot replace the required push run.
Protect `main` from force pushes and deletion. Protect `v*` tags against
updates and deletion. Review bypass rights and confirm successful push CI
on the exact main commit. Create the matching `vX.Y.Z` tag only after release
approval. Never move a tag to refresh documentation.

- **Official repositories** run read-only tag validation. Discovery proposes
  candidates for review. A candidate, pending registration or tag cannot enable
  installation. After central approval and public verification of the signed
  catalog, the central workflow can create a GitHub Release for display
  and subscriptions. The existing tag supplies its commit and version notes.
  Upload no ZIP or checksum. Check the registry digest, marketplace entry,
  changelog and Release link independently. A display failure can be retried
  without reissuing the package.
- **Independent repositories** keep their own release workflow. With explicit
  approval it verifies the draft ZIP and checksum before publication. Check
  both assets and the source commit. Production Aides installs exclusively from
  the official signed catalog. Use local archives only for isolated development.

## Verify official release records

The **Component release showcase** workflow runs on protected `main` in
public, non-fork `Aides-Project/comp-<id>` repositories. The template itself
is excluded. Restrict the `component-showcase` environment to protected
`main`. The only job calls the reviewed central workflow with a short-lived
repository token. Give it no signing keys, publisher credentials or component
scripts. Keep pull requests and tag pushes out of this workflow.

The shared CLI sets the UTC minute for each ID. When copying the template
on GitHub, run this command and replace only the first field of the cron
expression in `.github/workflows/showcase.yml` with its output.

~~~sh
node -p "Buffer.from(require('./component/component.json').id).reduce((h,b) => (Math.imul(h,31)+b) >>> 0,0) % 60"
~~~

The job is scheduled to check eligible versions every twelve hours.
GitHub [disables scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
after 60 days of inactivity in a public repository. Check the workflow
status and re-enable it in Actions when resuming maintenance.

A registration alone cannot create a record. The central workflow verifies
the repository identity, published signed catalog evidence, package digest
and existing protected tag. It reads version notes from that commit.
When registration changes, review the central workflow revision and update
all four references together.

1. For a retry, select **Actions → Component release showcase → Run workflow**
   on `main`. Leave **apply** unchecked for a preview. Enter one stable
   **version** such as `1.2.0` without the leading `v`, or leave it blank
   to reconcile all verified versions.
2. Check the `showcase-report.json` artifact. Investigate missing evidence or
   conflicts. Preserve hand-written records and drafts. Never create a tag
   or Release manually to fix a failed check.
3. With authorization, repeat the same selection with **apply** checked.
   A run can change up to 100 records. Preview again to confirm no remaining
   changes. Verify Latest, the tag commit, empty asset list and marketplace
   history. A failed reconciliation can be retried independently of signing.
