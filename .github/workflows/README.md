# Docs-Unlocked releases

## Pull requests

In **Feature Validation**, opening or updating a pull request against `main` starts source validation in a scratch org. The branch must belong to this repository. For human-triggered runs, the author and the person triggering the run need write access. For ready PRs outside the `ci/` branch prefix, Nimba also builds the feature package and tests its installation in a second scratch org. Both jobs run Apex tests and delete their scratch orgs.

When `fix: true` is set in `nimba.yml` and the PR changes only existing Apex implementation classes, the source job can correct a missing Apex identifier and retry the deployment in the same scratch org. If validation passes, the job commits the fix to the PR branch. The next run checks that commit with automatic fixes disabled. GitHub may ask a writer to approve the run.

Nimba updates one PR comment. **Nimba / Validated revision** reports the result after source validation and all enabled package jobs finish. Review the linked fix and check the latest commit before merging.

## Beta releases

A push to `main` starts a build in **Beta Validation** unless the commit skips CI. After the scratch installation, Apex tests and cleanup succeed, the workflow records the verified version and publishes a GitHub prerelease under `beta/<version>`. The run summary includes the installation link, beta run ID and package version ID.

## Reinstallation and promotion

Use **Nimba · Beta revalidation** to repeat the package test. Enter the beta run ID and the `04t` version ID from the same successful run.

To promote that version, run **Nimba · Stable validation and promotion** on `main` with those IDs. The workflow checks the original commit, repeats the installation and tests in **Beta Validation**, and requests promotion in **Promotion Validation**. Configure required reviewers on that environment to pause for approval. A newer commit on `main` requires a new beta.

After approval, Nimba promotes the package and publishes the GitHub release under `release/<version>`. GitHub deployment records track validation, beta builds and promotion. Installing a package in a customer org is a separate manual step.
